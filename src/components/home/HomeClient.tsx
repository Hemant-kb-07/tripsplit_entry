"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Compass,
  KeyRound,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ensureAnonymousAuth, getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase";
import {
  getLocalTrips,
  removeLocalTrip,
  upsertLocalTrip,
} from "@/lib/storage";
import {
  createRajasthanDemoTrip,
  createTrip,
  findTripByCodeOrId,
  joinTrip,
} from "@/lib/trip-service";
import {
  formatDateRange,
  parseInviteInput,
  todayISODate,
} from "@/lib/utils";
import type { LocalTripSummary, Trip } from "@/types/trip";

const CURRENCIES = [
  { code: "INR", label: "INR (₹) — Indian Rupee" },
  { code: "USD", label: "USD ($) — US Dollar" },
  { code: "EUR", label: "EUR (€) — Euro" },
  { code: "GBP", label: "GBP (£) — British Pound" },
  { code: "AED", label: "AED — UAE Dirham" },
  { code: "SGD", label: "SGD — Singapore Dollar" },
  { code: "THB", label: "THB (฿) — Thai Baht" },
  { code: "JPY", label: "JPY (¥) — Japanese Yen" },
];

export function HomeClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCode = searchParams.get("code")?.trim().toUpperCase() || "";

  const [mobileSection, setMobileSection] = React.useState<"create" | "join">(
    () => (initialCode ? "join" : "create")
  );

  // Create Trip Form State
  const [tripName, setTripName] = React.useState("");
  const [origin, setOrigin] = React.useState("");
  const [destination, setDestination] = React.useState("");
  const [startDate, setStartDate] = React.useState(() => todayISODate());
  const [endDate, setEndDate] = React.useState(() => todayISODate());
  const [currency, setCurrency] = React.useState("INR");
  const [creatorName, setCreatorName] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  // Join Trip Form State
  const [inviteInput, setInviteInput] = React.useState(initialCode);
  const [joinName, setJoinName] = React.useState("");
  const [joining, setJoining] = React.useState(false);
  const [joinError, setJoinError] = React.useState<string | null>(null);

  // My Trips State
  const [myTrips, setMyTrips] = React.useState<LocalTripSummary[]>([]);
  const [liveTripStatuses, setLiveTripStatuses] = React.useState<
    Record<string, Trip["status"]>
  >({});
  const [creatingDemo, setCreatingDemo] = React.useState(false);
  const [demoError, setDemoError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = getLocalTrips();
      if (!cancelled) {
        setMyTrips(stored);
      }

      if (stored.length === 0 || !isFirebaseConfigured()) return;
      try {
        await ensureAnonymousAuth();
        const db = getFirebaseDb();
        const statuses: Record<string, Trip["status"]> = {};
        await Promise.all(
          stored.map(async (item) => {
            try {
              const snap = await getDoc(doc(db, "trips", item.tripId));
              if (snap.exists() && !cancelled) {
                const data = snap.data() as Omit<Trip, "id">;
                statuses[item.tripId] = data.status;
                if (
                  data.name !== item.name ||
                  data.origin !== item.origin ||
                  data.destination !== item.destination ||
                  data.startDate !== item.startDate ||
                  data.endDate !== item.endDate
                ) {
                  upsertLocalTrip({
                    ...item,
                    name: data.name,
                    origin: data.origin,
                    destination: data.destination,
                    startDate: data.startDate,
                    endDate: data.endDate,
                    currency: data.currency,
                  });
                }
              }
            } catch {
              // Ignore individual fetch errors
            }
          })
        );
        if (!cancelled) {
          setLiveTripStatuses(statuses);
          setMyTrips(getLocalTrips());
        }
      } catch {
        // Ignore auth/fetch error on initial load
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);

    if (!tripName.trim() || !origin.trim() || !destination.trim() || !creatorName.trim()) {
      setCreateError("Please fill in trip name, origin, destination, and your name.");
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      setCreateError("End date cannot be earlier than start date.");
      return;
    }

    setCreating(true);
    try {
      const { tripId } = await createTrip({
        name: tripName,
        origin,
        destination,
        startDate,
        endDate,
        currency,
        displayName: creatorName,
      });
      router.push(`/trip/${tripId}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to create trip. Please try again.";
      setCreateError(message);
      setCreating(false);
    }
  }

  async function handleJoinTrip(e: React.FormEvent) {
    e.preventDefault();
    setJoinError(null);

    const parsed = parseInviteInput(inviteInput);
    if (!parsed.inviteCode && !parsed.tripId) {
      setJoinError("Enter a 6-character invite code or paste an invite link.");
      return;
    }
    if (!joinName.trim()) {
      setJoinError("Please enter your display name.");
      return;
    }

    setJoining(true);
    try {
      const trip = await findTripByCodeOrId(parsed);
      if (!trip) {
        setJoinError("No trip found for that invite code or link.");
        setJoining(false);
        return;
      }

      if (
        parsed.inviteCode &&
        trip.inviteCode.toUpperCase() !== parsed.inviteCode.toUpperCase()
      ) {
        setJoinError("Invite code does not match this trip.");
        setJoining(false);
        return;
      }

      await joinTrip({ trip, displayName: joinName });
      router.push(`/trip/${trip.id}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not join trip. Please try again.";
      setJoinError(message);
      setJoining(false);
    }
  }

  async function handleDemoTrip() {
    setDemoError(null);
    setCreatingDemo(true);
    try {
      const { tripId } = await createRajasthanDemoTrip();
      router.push(`/trip/${tripId}`);
    } catch (err) {
      setDemoError(
        err instanceof Error
          ? err.message
          : "Could not create demo trip. Check Firebase configuration."
      );
      setCreatingDemo(false);
    }
  }

  function handleRemoveLocalTrip(e: React.MouseEvent, tripId: string) {
    e.preventDefault();
    e.stopPropagation();
    removeLocalTrip(tripId);
    setMyTrips(getLocalTrips());
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950 shadow-xs">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
                TripSplit
              </span>
              <p className="hidden text-[11px] text-slate-500 dark:text-slate-400 sm:block">
                Collaborative route planning &amp; smart settlements
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Badge variant="emerald" className="hidden xl:inline-flex">
              <Sparkles className="h-3 w-3" />
              Live Sync
            </Badge>
            <Badge variant="outline" className="hidden xl:inline-flex">
              No password needed
            </Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10 space-y-8">
        {/* Hero Banner */}
        <section className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 shadow-xs">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-200 dark:ring-emerald-800/70">
                <Users className="h-3.5 w-3.5" />
                Group Trips Made Effortless
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
                Plan your route together. Split every rupee fairly.
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 sm:text-base">
                Create a trip in seconds, share a 6-character code with friends,
                map stops with live travel modes, and settle balances in the
                fewest possible transfers.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="emerald"
                  onClick={handleDemoTrip}
                  disabled={creatingDemo}
                >
                  <Sparkles className="h-4 w-4" />
                  {creatingDemo
                    ? "Setting up Rajasthan Demo..."
                    : "Try Pre-Filled Rajasthan Demo Trip"}
                </Button>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Logs in as Admin <strong className="text-slate-700 dark:text-slate-200">Aman</strong> with 4 members, 5
                  stops &amp; 3 expenses
                </span>
              </div>
              {demoError && (
                <p className="rounded-xl bg-rose-50 dark:bg-rose-950/60 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-200 dark:ring-rose-800/70">
                  {demoError}
                </p>
              )}
            </div>
            <div className="flex gap-2 md:hidden">
              <Button
                variant={mobileSection === "create" ? "default" : "outline"}
                className="flex-1"
                onClick={() => setMobileSection("create")}
              >
                <Plus className="h-4 w-4" />
                Create Trip
              </Button>
              <Button
                variant={mobileSection === "join" ? "default" : "outline"}
                className="flex-1"
                onClick={() => setMobileSection("join")}
              >
                <KeyRound className="h-4 w-4" />
                Join Trip
              </Button>
            </div>
          </div>
        </section>

        {/* Create + Join Grid */}
        <section className="grid gap-6 md:grid-cols-12">
          {/* Create Trip Card */}
          <Card
            className={`md:col-span-7 ${
              mobileSection === "create" ? "block" : "hidden md:block"
            }`}
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Plus className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                Create a New Trip
              </CardTitle>
              <CardDescription>
                You&apos;ll be the trip Admin. Origin and Destination stops are
                added to your route automatically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateTrip} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="trip-name">Trip Name</Label>
                  <Input
                    id="trip-name"
                    placeholder="e.g. Coorg Road Trip"
                    value={tripName}
                    onChange={(e) => setTripName(e.target.value)}
                    required
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="trip-origin">Origin</Label>
                    <Input
                      id="trip-origin"
                      placeholder="e.g. Bengaluru"
                      value={origin}
                      onChange={(e) => setOrigin(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="trip-destination">Destination</Label>
                    <Input
                      id="trip-destination"
                      placeholder="e.g. Madikeri, Coorg"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="trip-start">Start Date</Label>
                    <Input
                      id="trip-start"
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStartDate(val);
                        if (endDate && val > endDate) {
                          setEndDate(val);
                        }
                      }}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="trip-end">End Date</Label>
                    <Input
                      id="trip-end"
                      type="date"
                      value={endDate}
                      min={startDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="trip-currency">Currency</Label>
                    <Select
                      id="trip-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="creator-name">Your Display Name</Label>
                  <Input
                    id="creator-name"
                    placeholder="e.g. Aarav"
                    value={creatorName}
                    onChange={(e) => setCreatorName(e.target.value)}
                    required
                  />
                </div>

                {createError && (
                  <p className="rounded-xl bg-rose-50 dark:bg-rose-950/60 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-200 dark:ring-rose-800/70">
                    {createError}
                  </p>
                )}

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={creating}
                >
                  {creating ? "Creating Trip..." : "Create Trip & Start Planning"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Join Trip Card */}
          <Card
            className={`md:col-span-5 ${
              mobileSection === "join" ? "block" : "hidden md:block"
            }`}
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <KeyRound className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                Join via Invite Code / Link
              </CardTitle>
              <CardDescription>
                No account or password required. Just enter the invite code and
                your name.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleJoinTrip} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="invite-code">Invite Code or Link</Label>
                  <Input
                    id="invite-code"
                    placeholder="e.g. K7M9P2 or paste invite URL"
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    className="font-mono tracking-wider"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="join-name">Your Display Name</Label>
                  <Input
                    id="join-name"
                    placeholder="e.g. Priya"
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    required
                  />
                </div>

                {joinError && (
                  <p className="rounded-xl bg-rose-50 dark:bg-rose-950/60 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-200 dark:ring-rose-800/70">
                    {joinError}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="emerald"
                  className="w-full"
                  size="lg"
                  disabled={joining}
                >
                  {joining ? "Joining Trip..." : "Join Trip"}
                  <ArrowRight className="h-4 w-4" />
                </Button>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-slate-800">
                  Tip: Already have a direct invite link? Opening it in your
                  browser takes you straight to the trip join screen.
                </div>
              </form>
            </CardContent>
          </Card>
        </section>

        {/* My Trips List */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">My Trips</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Trips joined or created from this browser
              </p>
            </div>
            {myTrips.length > 0 && (
              <Badge variant="secondary">{myTrips.length} saved</Badge>
            )}
          </div>

          {myTrips.length === 0 ? (
            <Card className="border-dashed bg-white/70 dark:bg-slate-900/60">
              <CardContent className="flex flex-col items-center justify-center py-10 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <MapPin className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  No trips yet on this device
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  Create a trip above or join an existing group using a
                  6-character invite code.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {myTrips.map((item) => {
                const liveStatus = liveTripStatuses[item.tripId];
                return (
                  <Link
                    key={item.tripId}
                    href={`/trip/${item.tripId}`}
                    className="group block"
                  >
                    <Card className="h-full transition-all hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md">
                      <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant={
                                  item.role === "admin" ? "default" : "secondary"
                                }
                              >
                                {item.role === "admin" && (
                                  <ShieldCheck className="h-3 w-3" />
                                )}
                                {item.role === "admin" ? "Admin" : "Member"}
                              </Badge>
                              {liveStatus === "closed" ? (
                                <Badge variant="amber">Closed</Badge>
                              ) : (
                                <Badge variant="emerald">Active</Badge>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => handleRemoveLocalTrip(e, item.tripId)}
                              title="Remove from My Trips"
                              aria-label="Remove from My Trips"
                              className="rounded-lg p-1 text-slate-400 opacity-70 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 dark:hover:text-rose-400 hover:opacity-100 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div>
                            <h3 className="font-semibold text-slate-900 dark:text-slate-50 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors line-clamp-1">
                              {item.name}
                            </h3>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                              <span className="truncate">
                                {item.origin} → {item.destination}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-500 dark:text-slate-400">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                              {formatDateRange(item.startDate, item.endDate)}
                            </span>
                            <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                              {item.currency}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>
                              Joined as{" "}
                              <strong className="font-medium text-slate-700 dark:text-slate-200">
                                {item.displayName}
                              </strong>
                            </span>
                            <span className="font-mono text-[11px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-slate-600 dark:text-slate-300">
                              {item.inviteCode}
                            </span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
