"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Compass,
  HandCoins,
  Lock,
  MapPin,
  Receipt,
  Route as RouteIcon,
  ShieldCheck,
  Users,
} from "lucide-react";
import { collection, doc, onSnapshot } from "firebase/firestore";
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
import { ExpensesTab } from "@/components/trip/ExpensesTab";
import { MembersTab } from "@/components/trip/MembersTab";
import { RouteTab } from "@/components/trip/RouteTab";
import { SettleTab } from "@/components/trip/SettleTab";
import { ensureAnonymousAuth, getFirebaseDb } from "@/lib/firebase";
import {
  getMemberIdForTrip,
  setMemberIdForTrip,
  upsertLocalTrip,
} from "@/lib/storage";
import { joinTrip } from "@/lib/trip-service";
import { formatDateRange } from "@/lib/utils";
import type {
  Trip,
  TripExpense,
  TripMember,
  TripSettlement,
  TripStop,
} from "@/types/trip";

type TripTabKey = "route" | "expenses" | "settle" | "members";

interface TripWorkspaceProps {
  tripId: string;
}

export function TripWorkspace({ tripId }: TripWorkspaceProps) {
  const searchParams = useSearchParams();
  const codeFromUrl = searchParams.get("code")?.trim().toUpperCase() || "";

  const [activeTab, setActiveTab] = React.useState<TripTabKey>("route");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [authUid, setAuthUid] = React.useState<string | null>(null);

  const [trip, setTrip] = React.useState<Trip | null>(null);
  const [members, setMembers] = React.useState<TripMember[]>([]);
  const [stops, setStops] = React.useState<TripStop[]>([]);
  const [expenses, setExpenses] = React.useState<TripExpense[]>([]);
  const [settlements, setSettlements] = React.useState<TripSettlement[]>([]);

  const [currentMemberId, setCurrentMemberId] = React.useState<string | null>(
    null
  );

  // Join prompt state (when arriving via invite link without local memberId)
  const [joinName, setJoinName] = React.useState("");
  const [joinCodeInput, setJoinCodeInput] = React.useState(codeFromUrl);
  const [joining, setJoining] = React.useState(false);
  const [joinError, setJoinError] = React.useState<string | null>(null);

  // Subscribe to trip + subcollections in real time via onSnapshot
  React.useEffect(() => {
    let unsubTrip: (() => void) | undefined;
    let unsubMembers: (() => void) | undefined;
    let unsubStops: (() => void) | undefined;
    let unsubExpenses: (() => void) | undefined;
    let unsubSettlements: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      try {
        const storedMemberId = getMemberIdForTrip(tripId);
        if (storedMemberId && !cancelled) {
          setCurrentMemberId(storedMemberId);
        }

        const user = await ensureAnonymousAuth();
        if (cancelled) return;
        setAuthUid(user.uid);

        const db = getFirebaseDb();

        unsubTrip = onSnapshot(
          doc(db, "trips", tripId),
          (snap) => {
            if (!snap.exists()) {
              setTrip(null);
              setError("Trip not found. Check the invite link or code.");
            } else {
              setTrip({ id: snap.id, ...(snap.data() as Omit<Trip, "id">) });
              setError(null);
            }
            setLoading(false);
          },
          (err) => {
            setError(err.message || "Unable to load trip.");
            setLoading(false);
          }
        );

        unsubMembers = onSnapshot(
          collection(db, "trips", tripId, "members"),
          (snap) => {
            const list: TripMember[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TripMember, "id">),
            }));
            setMembers(list);
          }
        );

        unsubStops = onSnapshot(
          collection(db, "trips", tripId, "stops"),
          (snap) => {
            const list: TripStop[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TripStop, "id">),
            }));
            setStops(list);
          }
        );

        unsubExpenses = onSnapshot(
          collection(db, "trips", tripId, "expenses"),
          (snap) => {
            const list: TripExpense[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TripExpense, "id">),
            }));
            setExpenses(list);
          }
        );

        unsubSettlements = onSnapshot(
          collection(db, "trips", tripId, "settlements"),
          (snap) => {
            const list: TripSettlement[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TripSettlement, "id">),
            }));
            setSettlements(list);
          }
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to initialize trip."
          );
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      unsubTrip?.();
      unsubMembers?.();
      unsubStops?.();
      unsubExpenses?.();
      unsubSettlements?.();
    };
  }, [tripId]);

  // Match currentMember against live members list (by stored memberId or auth uid)
  const currentMember = React.useMemo(() => {
    if (currentMemberId) {
      const byId = members.find((m) => m.id === currentMemberId);
      if (byId) return byId;
    }
    if (authUid) {
      const byUid = members.find((m) => m.uid === authUid);
      if (byUid) return byUid;
    }
    return null;
  }, [members, currentMemberId, authUid]);

  React.useEffect(() => {
    if (currentMember && trip) {
      setMemberIdForTrip(trip.id, currentMember.id);
      upsertLocalTrip({
        tripId: trip.id,
        memberId: currentMember.id,
        name: trip.name,
        origin: trip.origin,
        destination: trip.destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
        currency: trip.currency,
        inviteCode: trip.inviteCode,
        role: currentMember.role,
        displayName: currentMember.displayName,
        joinedAt: currentMember.createdAt || Date.now(),
      });
    }
  }, [currentMember, trip]);

  async function handleJoinViaLink(e: React.FormEvent) {
    e.preventDefault();
    if (!trip) return;
    setJoinError(null);

    if (!joinName.trim()) {
      setJoinError("Please enter your display name.");
      return;
    }

    if (
      joinCodeInput.trim() &&
      joinCodeInput.trim().toUpperCase() !== trip.inviteCode.toUpperCase()
    ) {
      setJoinError("Invite code does not match this trip.");
      return;
    }

    setJoining(true);
    try {
      const { memberId } = await joinTrip({
        trip,
        displayName: joinName,
      });
      setCurrentMemberId(memberId);
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Could not join trip."
      );
    } finally {
      setJoining(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 p-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950 animate-pulse">
          <Compass className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Syncing trip workspace...
        </p>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Trip Unavailable</CardTitle>
            <CardDescription>
              {error || "This trip could not be loaded."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/">
              <Button className="w-full">
                <ArrowLeft className="h-4 w-4" />
                Back to Home
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Easy Join screen if user hasn't joined this trip on this browser yet
  if (!currentMember) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
        <header className="border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/" className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <Compass className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              TripSplit
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <div className="flex items-center justify-between gap-2 mb-1">
                <Badge variant="emerald">Invited to Trip</Badge>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {trip.currency}
                </span>
              </div>
              <CardTitle className="text-xl">{trip.name}</CardTitle>
              <CardDescription className="space-y-1 pt-1">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                  {trip.origin} → {trip.destination}
                </span>
                <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <Calendar className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                  {formatDateRange(trip.startDate, trip.endDate)}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleJoinViaLink} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="quick-join-name">Your Display Name</Label>
                  <Input
                    id="quick-join-name"
                    placeholder="e.g. Rohan"
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    autoFocus
                    required
                  />
                </div>

                {!codeFromUrl && (
                  <div className="space-y-1.5">
                    <Label htmlFor="quick-join-code">
                      6-Character Invite Code
                    </Label>
                    <Input
                      id="quick-join-code"
                      placeholder="e.g. K7M9P2"
                      value={joinCodeInput}
                      onChange={(e) =>
                        setJoinCodeInput(e.target.value.toUpperCase())
                      }
                      className="font-mono tracking-wider"
                      required
                    />
                  </div>
                )}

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
                  {joining ? "Joining..." : "Join Trip"}
                </Button>

                <Link href="/" className="block text-center">
                  <span className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200">
                    ← Back to TripSplit Home
                  </span>
                </Link>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const isAdmin = currentMember.role === "admin";
  const isClosed = trip.status === "closed";

  const tabs: {
    key: TripTabKey;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      key: "route",
      label: "Route",
      shortLabel: "Route",
      icon: <RouteIcon className="h-4 w-4" />,
      badge: stops.length,
    },
    {
      key: "expenses",
      label: "Expenses",
      shortLabel: "Expenses",
      icon: <Receipt className="h-4 w-4" />,
      badge: expenses.length,
    },
    {
      key: "settle",
      label: "Balances & Settle",
      shortLabel: "Settle",
      icon: <HandCoins className="h-4 w-4" />,
    },
    {
      key: "members",
      label: "Members",
      shortLabel: "Members",
      icon: <Users className="h-4 w-4" />,
      badge: members.length,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-24 md:pb-12 transition-colors">
      {/* Sticky Trip Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 py-3 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Link
                href="/"
                aria-label="Back to Home"
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
                    {trip.name}
                  </h1>
                  {isClosed ? (
                    <Badge variant="amber">
                      <Lock className="h-3 w-3" />
                      Closed
                    </Badge>
                  ) : (
                    <Badge variant="emerald">Active</Badge>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                    {trip.origin} → {trip.destination}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                    {formatDateRange(trip.startDate, trip.endDate)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <Badge
                variant={isAdmin ? "default" : "secondary"}
                className="hidden sm:inline-flex"
              >
                {isAdmin && <ShieldCheck className="h-3 w-3" />}
                {currentMember.displayName} ({isAdmin ? "Admin" : "Member"})
              </Badge>
              <ThemeToggle />
            </div>
          </div>

          {/* Desktop/Tablet Tab Navigation */}
          <nav
            aria-label="Trip sections"
            className="hidden md:flex items-center gap-1.5 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {typeof tab.badge === "number" && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        active
                          ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-900"
                          : "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Closed Banner */}
      {isClosed && (
        <div className="mx-auto max-w-4xl px-4 pt-4 sm:px-6">
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-medium">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              This trip is closed. Routes and expenses are locked for viewing.
            </span>
            {activeTab !== "settle" && (
              <button
                type="button"
                onClick={() => setActiveTab("settle")}
                className="font-semibold text-amber-900 dark:text-amber-300 underline underline-offset-2 hover:text-amber-700 dark:hover:text-amber-200 cursor-pointer"
              >
                View Final Settlement →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Active Tab Content */}
      <main className="mx-auto max-w-4xl px-4 py-5 sm:px-6">
        {activeTab === "route" && (
          <RouteTab tripId={trip.id} stops={stops} isClosed={isClosed} />
        )}
        {activeTab === "expenses" && (
          <ExpensesTab
            trip={trip}
            members={members}
            expenses={expenses}
            currentMemberId={currentMember.id}
            isAdmin={isAdmin}
          />
        )}
        {activeTab === "settle" && (
          <SettleTab
            trip={trip}
            members={members}
            expenses={expenses}
            settlements={settlements}
            currentMemberId={currentMember.id}
            isAdmin={isAdmin}
          />
        )}
        {activeTab === "members" && (
          <MembersTab
            trip={trip}
            members={members}
            currentMemberId={currentMember.id}
            isAdmin={isAdmin}
            onViewFinalSettlement={() => setActiveTab("settle")}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile trip navigation"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {tab.icon}
                <span className="truncate max-w-full px-1">
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
