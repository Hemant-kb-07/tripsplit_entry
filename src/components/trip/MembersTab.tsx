"use client";

import * as React from "react";
import {
  Calendar,
  Check,
  Copy,
  Link2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Unlock,
  UserCheck,
  UserMinus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  markMemberLeft,
  reactivateMember,
  setTripStatus,
  updateMemberDates,
} from "@/lib/trip-service";
import { formatShortDate, getInitials } from "@/lib/utils";
import type { Trip, TripMember } from "@/types/trip";

interface MembersTabProps {
  trip: Trip;
  members: TripMember[];
  currentMemberId: string | null;
  isAdmin: boolean;
  onViewFinalSettlement?: () => void;
}

export function MembersTab({
  trip,
  members,
  currentMemberId,
  isAdmin,
  onViewFinalSettlement,
}: MembersTabProps) {
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);

  const origin = React.useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ""
  );
  const inviteLink = origin
    ? `${origin}/trip/${trip.id}?code=${trip.inviteCode}`
    : "";

  // Edit Dates Modal (Admin)
  const [editingMember, setEditingMember] = React.useState<TripMember | null>(
    null
  );
  const [joinedAtInput, setJoinedAtInput] = React.useState("");
  const [leftAtInput, setLeftAtInput] = React.useState("");
  const [savingDates, setSavingDates] = React.useState(false);

  const [busyMemberId, setBusyMemberId] = React.useState<string | null>(null);
  const [togglingTrip, setTogglingTrip] = React.useState(false);

  const sortedMembers = React.useMemo(() => {
    return [...members].sort((a, b) => {
      if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
      if (a.status !== b.status) return a.status === "active" ? -1 : 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  }, [members]);

  async function copyText(text: string, type: "code" | "link") {
    try {
      await navigator.clipboard.writeText(text);
      if (type === "code") {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {
      // Clipboard fallback ignored
    }
  }

  function openDatesModal(member: TripMember) {
    setEditingMember(member);
    setJoinedAtInput(member.joinedAt || "");
    setLeftAtInput(member.leftAt || "");
  }

  async function handleSaveDates(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember || !joinedAtInput) return;
    setSavingDates(true);
    try {
      await updateMemberDates(
        trip.id,
        editingMember.id,
        joinedAtInput,
        leftAtInput.trim() ? leftAtInput.trim() : null
      );
      setEditingMember(null);
    } finally {
      setSavingDates(false);
    }
  }

  async function handleMarkLeft(member: TripMember) {
    setBusyMemberId(member.id);
    try {
      await markMemberLeft(trip.id, member.id);
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleReactivate(member: TripMember) {
    setBusyMemberId(member.id);
    try {
      await reactivateMember(trip.id, member.id);
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleToggleTripStatus() {
    setTogglingTrip(true);
    const nextStatus = trip.status === "closed" ? "active" : "closed";
    try {
      await setTripStatus(trip.id, nextStatus);
      if (nextStatus === "closed" && onViewFinalSettlement) {
        onViewFinalSettlement();
      }
    } finally {
      setTogglingTrip(false);
    }
  }

  const activeCount = members.filter((m) => m.status === "active").length;

  return (
    <div className="space-y-5">
      {/* Invite Code & Link Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Invite Friends to {trip.name}
          </CardTitle>
          <CardDescription>
            Anyone with this 6-character code or link can join with just their
            display name.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            {/* 6-Char Code */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 sm:min-w-[210px]">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Join Code
                </p>
                <p className="font-mono text-lg font-bold tracking-widest text-slate-900 dark:text-slate-50">
                  {trip.inviteCode}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyText(trip.inviteCode, "code")}
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </Button>
            </div>

            {/* Direct Link */}
            <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 min-w-0">
              <div className="min-w-0">
                <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Invite Link
                </p>
                <p className="truncate text-xs font-mono text-slate-700 dark:text-slate-300">
                  {inviteLink || `/trip/${trip.id}?code=${trip.inviteCode}`}
                </p>
              </div>
              <Button
                type="button"
                variant="default"
                size="sm"
                className="shrink-0"
                onClick={() =>
                  copyText(
                    inviteLink ||
                      `${window.location.origin}/trip/${trip.id}?code=${trip.inviteCode}`,
                    "link"
                  )
                }
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Members List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-600 dark:text-slate-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Trip Members
            </h2>
          </div>
          <Badge variant="secondary">
            {activeCount} active / {members.length} total
          </Badge>
        </div>

        <div className="space-y-2.5">
          {sortedMembers.map((member) => {
            const isYou = member.id === currentMemberId;
            const isLeft = member.status === "left";

            return (
              <Card
                key={member.id}
                className={isLeft ? "bg-slate-50/80 dark:bg-slate-900/60 opacity-85" : ""}
              >
                <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        member.role === "admin"
                          ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                          : isLeft
                          ? "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                      }`}
                    >
                      {getInitials(member.displayName)}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {member.displayName}
                        </span>
                        {isYou && <Badge variant="outline">You</Badge>}
                        <Badge
                          variant={
                            member.role === "admin" ? "default" : "secondary"
                          }
                        >
                          {member.role === "admin" && (
                            <ShieldCheck className="h-3 w-3" />
                          )}
                          {member.role === "admin" ? "Admin" : "Member"}
                        </Badge>
                        {isLeft ? (
                          <Badge variant="rose">Left Trip</Badge>
                        ) : (
                          <Badge variant="emerald">Active</Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                          Joined: {formatShortDate(member.joinedAt)}
                        </span>
                        {member.leftAt && (
                          <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                            <Calendar className="h-3 w-3" />
                            Left: {formatShortDate(member.leftAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Admin Controls */}
                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 sm:border-t-0 sm:pt-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openDatesModal(member)}
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        Edit Dates
                      </Button>

                      {member.status === "active" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyMemberId === member.id}
                          onClick={() => handleMarkLeft(member)}
                          className="text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/70 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-300"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                          Mark Left Trip
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyMemberId === member.id}
                          onClick={() => handleReactivate(member)}
                          className="text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/60"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Reactivate
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Admin Trip Lifecycle Controls */}
      {isAdmin && (
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardContent className="p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                Admin Trip Controls
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {trip.status === "closed"
                  ? "This trip is closed. Members can view routes and balances, but edits are locked."
                  : "Close this trip once everyone has wrapped up and settled."}
              </p>
            </div>
            <Button
              type="button"
              variant={trip.status === "closed" ? "outline" : "destructive"}
              size="sm"
              disabled={togglingTrip}
              onClick={handleToggleTripStatus}
            >
              {trip.status === "closed" ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Reopen Trip
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Close Trip &amp; View Final Settlement
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Edit Join / Leave Dates Modal */}
      <Dialog
        open={Boolean(editingMember)}
        onOpenChange={(open) => !open && setEditingMember(null)}
      >
        <DialogHeader>
          <DialogTitle>
            Edit Join &amp; Leave Dates — {editingMember?.displayName}
          </DialogTitle>
          <DialogDescription>
            Adjust join/leave dates to test or reflect when this member was on
            the trip. Setting a leave date marks them as Left Trip.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSaveDates} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="member-joined-at">Joined Date</Label>
            <Input
              id="member-joined-at"
              type="date"
              value={joinedAtInput}
              onChange={(e) => setJoinedAtInput(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="member-left-at">Left Date (optional)</Label>
              {leftAtInput && (
                <button
                  type="button"
                  onClick={() => setLeftAtInput("")}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Clear leave date
                </button>
              )}
            </div>
            <Input
              id="member-left-at"
              type="date"
              value={leftAtInput}
              min={joinedAtInput || undefined}
              onChange={(e) => setLeftAtInput(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingMember(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingDates}>
              {savingDates ? "Saving..." : "Save Dates"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
