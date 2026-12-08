"use client";

import * as React from "react";
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  HandCoins,
  Lock,
  MessageSquareShare,
  Plus,
  Trash2,
  Unlock,
  Wallet,
} from "lucide-react";
import { TripAnalyticsCharts } from "@/components/trip/TripAnalyticsCharts";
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
import { Select } from "@/components/ui/select";
import {
  computeBalancesAndSettlements,
  getSettlementAmountPaise,
} from "@/lib/settlement";
import {
  deleteSettlement,
  recordSettlement,
  setTripStatus,
} from "@/lib/trip-service";
import {
  formatDateRange,
  formatPaise,
  formatShortDate,
  getInitials,
  todayISODate,
  toPaise,
} from "@/lib/utils";
import type {
  Trip,
  TripExpense,
  TripMember,
  TripSettlement,
} from "@/types/trip";

interface SettleTabProps {
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  settlements: TripSettlement[];
  currentMemberId: string | null;
  isAdmin: boolean;
}

export function SettleTab({
  trip,
  members,
  expenses,
  settlements,
  currentMemberId,
  isAdmin,
}: SettleTabProps) {
  const isClosed = trip.status === "closed";

  const memberMap = React.useMemo(() => {
    const map: Record<string, TripMember> = {};
    for (const m of members) map[m.id] = m;
    return map;
  }, [members]);

  const {
    totalSpendPaise,
    perPersonSpendPaise,
    balances,
    balanceMap,
    expenseMinimizedTransfers,
    suggestedTransfers,
    categoryBreakdown,
    dayWiseBreakdown,
  } = React.useMemo(
    () => computeBalancesAndSettlements(members, expenses, settlements),
    [members, expenses, settlements]
  );

  const myBalance = currentMemberId ? balanceMap[currentMemberId] : null;
  const myExpenseNetPaise = myBalance?.expenseNetPaise ?? 0;
  const myRemainingNetPaise = myBalance?.netBalancePaise ?? 0;

  const [settlingKey, setSettlingKey] = React.useState<string | null>(null);
  const [togglingTrip, setTogglingTrip] = React.useState(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = React.useState(false);

  // Custom Settlement Modal
  const [customOpen, setCustomOpen] = React.useState(false);
  const [fromId, setFromId] = React.useState("");
  const [toId, setToId] = React.useState("");
  const [amountInput, setAmountInput] = React.useState("");
  const [note, setNote] = React.useState("");
  const [savingCustom, setSavingCustom] = React.useState(false);
  const [customError, setCustomError] = React.useState<string | null>(null);

  function openCustomModal() {
    setFromId(currentMemberId || members[0]?.id || "");
    setToId(
      members.find((m) => m.id !== (currentMemberId || members[0]?.id))?.id ||
        ""
    );
    setAmountInput("");
    setNote("");
    setCustomError(null);
    setCustomOpen(true);
  }

  async function handleToggleTripStatus() {
    setTogglingTrip(true);
    try {
      await setTripStatus(trip.id, isClosed ? "active" : "closed");
    } finally {
      setTogglingTrip(false);
    }
  }

  async function handleQuickSettle(
    fromMemberId: string,
    toMemberId: string,
    amountPaise: number
  ) {
    const key = `${fromMemberId}_${toMemberId}`;
    setSettlingKey(key);
    try {
      await recordSettlement(trip.id, {
        fromMemberId,
        toMemberId,
        amountPaise,
        date: todayISODate(),
        note: "Settled via TripSplit",
        createdByMemberId: currentMemberId || fromMemberId,
      });
    } finally {
      setSettlingKey(null);
    }
  }

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCustomError(null);

    const parsedAmount = Number(amountInput);
    if (!fromId || !toId || fromId === toId) {
      setCustomError("Select two different members.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setCustomError("Amount must be greater than 0.");
      return;
    }

    const amountPaise = toPaise(parsedAmount);
    if (amountPaise <= 0) {
      setCustomError("Amount must be at least 1 paisa.");
      return;
    }

    setSavingCustom(true);
    try {
      await recordSettlement(trip.id, {
        fromMemberId: fromId,
        toMemberId: toId,
        amountPaise,
        date: todayISODate(),
        note,
        createdByMemberId: currentMemberId || fromId,
      });
      setCustomOpen(false);
    } catch (err) {
      setCustomError(
        err instanceof Error ? err.message : "Could not record payment."
      );
    } finally {
      setSavingCustom(false);
    }
  }

  async function handleCopyWhatsApp() {
    const transfersToShare =
      suggestedTransfers.length > 0
        ? suggestedTransfers
        : expenseMinimizedTransfers;

    const lines: string[] = [
      `*${trip.name} — Final Settlement*`,
      `${trip.origin} → ${trip.destination} (${formatDateRange(trip.startDate, trip.endDate)})`,
      "",
      `Total Trip Cost: ${formatPaise(totalSpendPaise, trip.currency)}`,
      `Avg Per Person (${members.length}): ${formatPaise(perPersonSpendPaise, trip.currency)}`,
      "",
      "*Paid vs. Consumed:*",
      ...balances.map((b) => {
        const sign = b.expenseNetPaise > 0 ? "+" : b.expenseNetPaise < 0 ? "-" : "";
        return `• ${b.displayName}: Paid ${formatPaise(b.paidPaise, trip.currency)} | Consumed ${formatPaise(b.consumedPaise, trip.currency)} | Net ${sign}${formatPaise(Math.abs(b.expenseNetPaise), trip.currency)}`;
      }),
      "",
      "*Minimized Settlement Plan:*",
    ];

    if (transfersToShare.length === 0) {
      lines.push("All settled up! No pending transfers.");
    } else {
      for (const t of transfersToShare) {
        const fromName = memberMap[t.fromMemberId]?.displayName || "Member";
        const toName = memberMap[t.toMemberId]?.displayName || "Member";
        lines.push(
          `• ${fromName} → ${toName}: *${formatPaise(t.amountPaise, trip.currency)}*`
        );
      }
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedWhatsApp(true);
      setTimeout(() => setCopiedWhatsApp(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  }

  const sortedSettlements = React.useMemo(
    () =>
      [...settlements].sort(
        (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
      ),
    [settlements]
  );

  return (
    <div className="space-y-5">
      {/* Admin Close / Reopen Trip Bar */}
      {isAdmin && (
        <Card
          className={
            isClosed
              ? "border-amber-200 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/40"
              : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }
        >
          <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                {isClosed ? (
                  <>
                    <BarChart3 className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                    End-of-Trip Analysis &amp; Final Settlement
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                    Ready to wrap up the trip?
                  </>
                )}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {isClosed
                  ? "Trip is closed. All expenses are locked and the final report is ready below."
                  : "Close the trip to lock expenses and view category charts, day-wise spend, and final settlement."}
              </p>
            </div>
            <Button
              type="button"
              variant={isClosed ? "outline" : "default"}
              size="sm"
              disabled={togglingTrip}
              onClick={handleToggleTripStatus}
              className="shrink-0"
            >
              {isClosed ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  {togglingTrip ? "Reopening..." : "Reopen Trip"}
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  {togglingTrip
                    ? "Closing..."
                    : "Close Trip & View Final Settlement"}
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Personal Net Balance Hero */}
      {currentMemberId && (
        <Card
          className={
            myRemainingNetPaise > 0
              ? "border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40"
              : myRemainingNetPaise < 0
              ? "border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/40"
              : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }
        >
          <CardContent className="p-5 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Your Net Balance (Paid − Consumed)
              </p>
              {myRemainingNetPaise > 0 ? (
                <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                  +{formatPaise(myRemainingNetPaise, trip.currency)}
                </p>
              ) : myRemainingNetPaise < 0 ? (
                <p className="text-2xl font-bold text-rose-700 dark:text-rose-400">
                  -{formatPaise(Math.abs(myRemainingNetPaise), trip.currency)}
                </p>
              ) : (
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                  {formatPaise(0, trip.currency)}
                </p>
              )}
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {myRemainingNetPaise > 0
                  ? "Money owed to you by the group"
                  : myRemainingNetPaise < 0
                  ? "Money you owe to the group"
                  : "You are all settled up!"}
                {settlements.length > 0 &&
                  myExpenseNetPaise !== myRemainingNetPaise && (
                    <span className="ml-1.5 text-slate-500 dark:text-slate-400">
                      (Before settlements:{" "}
                      {myExpenseNetPaise >= 0 ? "+" : "-"}
                      {formatPaise(Math.abs(myExpenseNetPaise), trip.currency)})
                    </span>
                  )}
              </p>
            </div>
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                myRemainingNetPaise > 0
                  ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                  : myRemainingNetPaise < 0
                  ? "bg-rose-600 text-white dark:bg-rose-500 dark:text-slate-950"
                  : "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
              }`}
            >
              <Wallet className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      )}

      {/* End-of-Trip Summary & Recharts Analysis (shown when trip is closed) */}
      {isClosed && (
        <div className="space-y-5">
          {/* Total Cost & Per-Person Spend */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Total Trip Cost
                </p>
                <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                  {formatPaise(totalSpendPaise, trip.currency)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Per-Person Avg
                </p>
                <p className="mt-1 text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-400">
                  {formatPaise(perPersonSpendPaise, trip.currency)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Total Expenses
                </p>
                <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                  {expenses.length}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Transfers Needed
                </p>
                <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                  {suggestedTransfers.length}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Recharts Category Breakdown & Day-Wise Spending */}
          <TripAnalyticsCharts
            currency={trip.currency}
            categoryBreakdown={categoryBreakdown}
            dayWiseBreakdown={dayWiseBreakdown}
          />
        </div>
      )}

      {/* Minimized Settlement Plan */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <HandCoins className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Minimized Settlement Plan
            </CardTitle>
            <CardDescription>
              Greedy debt simplification matches largest debtor and creditor to
              eliminate circular debts.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCopyWhatsApp}
            >
              {copiedWhatsApp ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied for WhatsApp
                </>
              ) : (
                <>
                  <MessageSquareShare className="h-3.5 w-3.5 text-emerald-600" />
                  Copy Settlement for WhatsApp
                </>
              )}
            </Button>
            {!isClosed && members.length >= 2 && (
              <Button size="sm" variant="outline" onClick={openCustomModal}>
                <Plus className="h-3.5 w-3.5" />
                Record Payment
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {suggestedTransfers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400 mb-2" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Everyone is settled up
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                No pending transfers needed right now.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {suggestedTransfers.map((t) => {
                const fromName =
                  memberMap[t.fromMemberId]?.displayName || "Member";
                const toName =
                  memberMap[t.toMemberId]?.displayName || "Member";
                const isFromYou = t.fromMemberId === currentMemberId;
                const isToYou = t.toMemberId === currentMemberId;
                const key = `${t.fromMemberId}_${t.toMemberId}`;

                return (
                  <div
                    key={key}
                    className={`flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                      isToYou
                        ? "border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/30"
                        : isFromYou
                        ? "border-rose-200 dark:border-rose-800/70 bg-rose-50/40 dark:bg-rose-950/30"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/50"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm flex-wrap">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {isFromYou ? "You" : fromName}
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {isToYou ? "You" : toName}
                      </span>
                      <span
                        className={`ml-1 font-bold font-mono ${
                          isToYou
                            ? "text-emerald-700 dark:text-emerald-400"
                            : isFromYou
                            ? "text-rose-700 dark:text-rose-400"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {formatPaise(t.amountPaise, trip.currency)}
                      </span>
                    </div>

                    {!isClosed && (
                      <Button
                        size="sm"
                        variant={isToYou || isFromYou ? "emerald" : "outline"}
                        disabled={settlingKey === key}
                        onClick={() =>
                          handleQuickSettle(
                            t.fromMemberId,
                            t.toMemberId,
                            t.amountPaise
                          )
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {settlingKey === key ? "Settling..." : "Mark Settled"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Paid vs. Consumed Table & Live Balances */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">
              Paid vs. Consumed Table
            </CardTitle>
            <CardDescription>
              Exact Net Balance = Paid − Consumed (emerald = owed to them, rose
              = they owe).
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopyWhatsApp}
            className="hidden sm:inline-flex"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Summary
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3">Member</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Consumed</th>
                  <th className="py-2.5 pl-3 text-right">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {balances.map((b) => {
                  const isPositive = b.expenseNetPaise > 0;
                  const isNegative = b.expenseNetPaise < 0;
                  const isYou = b.memberId === currentMemberId;

                  return (
                    <tr key={b.memberId}>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            {getInitials(b.displayName)}
                          </div>
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {b.displayName}
                          </span>
                          {isYou && <Badge variant="outline">You</Badge>}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                        {formatPaise(b.paidPaise, trip.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                        {formatPaise(b.consumedPaise, trip.currency)}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono font-bold">
                        {isPositive ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            +{formatPaise(b.expenseNetPaise, trip.currency)}
                          </span>
                        ) : isNegative ? (
                          <span className="text-rose-600 dark:text-rose-400">
                            -{formatPaise(Math.abs(b.expenseNetPaise), trip.currency)}
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400 font-medium">
                            {formatPaise(0, trip.currency)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Settlement History */}
      {sortedSettlements.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recorded Settlements</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {sortedSettlements.map((s) => {
              const fromName =
                memberMap[s.fromMemberId]?.displayName || "Member";
              const toName = memberMap[s.toMemberId]?.displayName || "Member";
              const amtPaise = getSettlementAmountPaise(s);
              const canDelete =
                !isClosed &&
                (isAdmin || s.createdByMemberId === currentMemberId);

              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800 px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {fromName} paid {toName}{" "}
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold font-mono">
                        {formatPaise(amtPaise, trip.currency)}
                      </span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {formatShortDate(s.date)}
                      {s.note ? ` · ${s.note}` : ""}
                    </p>
                  </div>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 dark:hover:text-rose-400"
                      onClick={() => deleteSettlement(trip.id, s.id)}
                      aria-label="Remove settlement"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Record Custom Payment Dialog */}
      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogHeader>
          <DialogTitle>Record Settlement Payment</DialogTitle>
          <DialogDescription>
            Log a cash or UPI transfer between two members.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCustomSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="settle-from">From (Payer)</Label>
              <Select
                id="settle-from"
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="settle-to">To (Recipient)</Label>
              <Select
                id="settle-to"
                value={toId}
                onChange={(e) => setToId(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="settle-amount">Amount ({trip.currency})</Label>
            <Input
              id="settle-amount"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="settle-note">Note (optional)</Label>
            <Input
              id="settle-note"
              placeholder="e.g. UPI transfer"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {customError && (
            <p className="rounded-xl bg-rose-50 dark:bg-rose-950/60 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-200 dark:ring-rose-800/70">
              {customError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCustomOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="emerald" disabled={savingCustom}>
              {savingCustom ? "Recording..." : "Record Payment"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
