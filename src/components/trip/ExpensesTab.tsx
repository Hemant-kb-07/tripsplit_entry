"use client";

import * as React from "react";
import {
  BedDouble,
  Car,
  Compass,
  Lock,
  Pencil,
  Pin,
  Plus,
  Receipt,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  Utensils,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  computeExpenseSharesPaise,
  getExpenseAmountPaise,
  isMemberEligibleOnDate,
} from "@/lib/settlement";
import { addExpense, deleteExpense, updateExpense } from "@/lib/trip-service";
import {
  CATEGORY_LABELS,
  formatDateTimeShort,
  formatPaise,
  formatShortDate,
  normalizeCategory,
  nowDateTimeLocal,
  toPaise,
} from "@/lib/utils";
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type Trip,
  type TripExpense,
  type TripMember,
} from "@/types/trip";

interface ExpensesTabProps {
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  currentMemberId: string | null;
  isAdmin: boolean;
}

function getCategoryIcon(categoryRaw: string) {
  const category = normalizeCategory(categoryRaw);
  switch (category) {
    case "food":
      return <Utensils className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    case "stay":
      return <BedDouble className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />;
    case "transport":
      return <Car className="h-4 w-4 text-sky-600 dark:text-sky-400" />;
    case "activities":
      return <Compass className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    case "shopping":
      return <ShoppingBag className="h-4 w-4 text-pink-600 dark:text-pink-400" />;
    default:
      return <Receipt className="h-4 w-4 text-slate-600 dark:text-slate-400" />;
  }
}

export function ExpensesTab({
  trip,
  members,
  expenses,
  currentMemberId,
  isAdmin,
}: ExpensesTabProps) {
  const isClosed = trip.status === "closed";

  const memberMap = React.useMemo(() => {
    const map: Record<string, TripMember> = {};
    for (const m of members) map[m.id] = m;
    return map;
  }, [members]);

  const sortedExpenses = React.useMemo(
    () =>
      [...expenses].sort((a, b) => {
        const dtA = a.dateTime || a.date || "";
        const dtB = b.dateTime || b.date || "";
        if (dtB !== dtA) return dtB.localeCompare(dtA);
        return (b.createdAt || 0) - (a.createdAt || 0);
      }),
    [expenses]
  );

  // Totals summary in exact integer paise
  const summary = React.useMemo(() => {
    let totalPaise = 0;
    let yourPaidPaise = 0;
    let yourConsumedPaise = 0;
    for (const exp of expenses) {
      const expPaise = getExpenseAmountPaise(exp);
      totalPaise += expPaise;
      if (currentMemberId && exp.paidByMemberId === currentMemberId) {
        yourPaidPaise += expPaise;
      }
      if (currentMemberId) {
        const shares = computeExpenseSharesPaise(exp);
        yourConsumedPaise += shares[currentMemberId] ?? 0;
      }
    }
    return { totalPaise, yourPaidPaise, yourConsumedPaise };
  }, [expenses, currentMemberId]);

  // Modal Form State
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingExpense, setEditingExpense] =
    React.useState<TripExpense | null>(null);
  const [title, setTitle] = React.useState("");
  const [amountInput, setAmountInput] = React.useState("");
  const [paidByMemberId, setPaidByMemberId] = React.useState("");
  const [dateTime, setDateTime] = React.useState(() => nowDateTimeLocal());
  const [category, setCategory] = React.useState<ExpenseCategory>("food");
  const [isFixedCost, setIsFixedCost] = React.useState(false);
  const [splitMode, setSplitMode] = React.useState<"equal" | "exact">("equal");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [exactSharesInput, setExactSharesInput] = React.useState<
    Record<string, string>
  >({});
  const [adminOverride, setAdminOverride] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const amountPaisePreview = React.useMemo(() => {
    const parsed = Number(amountInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return toPaise(parsed);
  }, [amountInput]);

  // Live deterministic equal split preview in integer paise
  const equalPreviewSharesPaise = React.useMemo(() => {
    const map: Record<string, number> = {};
    if (splitMode !== "equal" || amountPaisePreview <= 0 || selectedIds.length === 0) {
      return map;
    }
    const sorted = [...selectedIds].sort((a, b) => a.localeCompare(b));
    const base = Math.floor(amountPaisePreview / sorted.length);
    const rem = amountPaisePreview % sorted.length;
    sorted.forEach((id, idx) => {
      map[id] = base + (idx < rem ? 1 : 0);
    });
    return map;
  }, [splitMode, amountPaisePreview, selectedIds]);

  const exactSumPaise = React.useMemo(() => {
    if (splitMode !== "exact") return 0;
    return selectedIds.reduce((acc, id) => {
      const val = Number(exactSharesInput[id] ?? 0);
      return acc + (Number.isFinite(val) && val > 0 ? toPaise(val) : 0);
    }, 0);
  }, [splitMode, selectedIds, exactSharesInput]);

  function openAddModal() {
    const defaultDateTime = nowDateTimeLocal();
    const eligibleIds = members
      .filter((m) => isMemberEligibleOnDate(m, defaultDateTime))
      .map((m) => m.id);

    setEditingExpense(null);
    setTitle("");
    setAmountInput("");
    setPaidByMemberId(currentMemberId || members[0]?.id || "");
    setDateTime(defaultDateTime);
    setCategory("food");
    setIsFixedCost(false);
    setSplitMode("equal");
    setSelectedIds(eligibleIds);
    setExactSharesInput({});
    setAdminOverride(false);
    setNotes("");
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(exp: TripExpense) {
    const expPaise = getExpenseAmountPaise(exp);
    const dt = exp.dateTime || `${exp.date}T12:00`;
    setEditingExpense(exp);
    setTitle(exp.title);
    setAmountInput((expPaise / 100).toFixed(expPaise % 100 === 0 ? 0 : 2));
    setPaidByMemberId(exp.paidByMemberId);
    setDateTime(dt);
    setCategory(normalizeCategory(exp.category));
    setIsFixedCost(Boolean(exp.isFixedCost));
    setSplitMode(exp.splitMode === "equal" ? "equal" : "exact");
    setSelectedIds(exp.splitBetweenIds || []);

    const shareInputs: Record<string, string> = {};
    if (exp.exactSharesPaise) {
      for (const [k, p] of Object.entries(exp.exactSharesPaise)) {
        shareInputs[k] = (p / 100).toFixed(p % 100 === 0 ? 0 : 2);
      }
    } else if (exp.customShares) {
      for (const [k, v] of Object.entries(exp.customShares)) {
        shareInputs[k] = String(v);
      }
    }
    setExactSharesInput(shareInputs);
    setAdminOverride(Boolean(exp.overriddenByAdmin));
    setNotes(exp.notes || "");
    setFormError(null);
    setModalOpen(true);
  }

  function handleDateTimeChange(newDateTime: string) {
    setDateTime(newDateTime);
    // Automatically update checked members according to late-joiner/left rule unless Admin override is active
    if (!adminOverride) {
      const eligible = members
        .filter((m) => isMemberEligibleOnDate(m, newDateTime))
        .map((m) => m.id);
      setSelectedIds(eligible);
    }
  }

  function handleAdminOverrideToggle(next: boolean) {
    setAdminOverride(next);
    if (!next) {
      // Snap back to only members eligible on the expenseDate
      const eligible = members
        .filter((m) => isMemberEligibleOnDate(m, dateTime))
        .map((m) => m.id);
      setSelectedIds(eligible);
    }
  }

  function toggleMemberInSplit(memberId: string, checked: boolean) {
    const member = memberMap[memberId];
    const eligible = member ? isMemberEligibleOnDate(member, dateTime) : true;
    // Regular members cannot check inactive members
    if (!eligible && !(isAdmin && adminOverride)) {
      return;
    }
    setSelectedIds((prev) =>
      checked
        ? Array.from(new Set([...prev, memberId]))
        : prev.filter((id) => id !== memberId)
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = Number(amountInput);
    if (!title.trim()) {
      setFormError("Please enter an expense title.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError("Amount must be greater than 0.");
      return;
    }

    const totalPaise = toPaise(parsedAmount);
    if (totalPaise <= 0) {
      setFormError("Amount must be at least 1 paisa.");
      return;
    }
    if (!paidByMemberId) {
      setFormError("Please select who paid.");
      return;
    }
    if (selectedIds.length === 0) {
      setFormError("Select at least one member to split with.");
      return;
    }

    // Enforce late-joiner rule for non-admins before saving
    const effectiveSelectedIds = isAdmin && adminOverride
      ? selectedIds
      : selectedIds.filter((id) => {
          const m = memberMap[id];
          return m ? isMemberEligibleOnDate(m, dateTime) : false;
        });

    if (effectiveSelectedIds.length === 0) {
      setFormError("No eligible active members selected for this date.");
      return;
    }

    let exactSharesPaise: Record<string, number> | undefined;
    if (splitMode === "exact") {
      exactSharesPaise = {};
      let sumPaise = 0;
      for (const id of effectiveSelectedIds) {
        const val = Number(exactSharesInput[id] ?? 0);
        if (!Number.isFinite(val) || val < 0) {
          setFormError("Exact share amounts must be 0 or greater.");
          return;
        }
        const p = toPaise(val);
        exactSharesPaise[id] = p;
        sumPaise += p;
      }
      if (sumPaise !== totalPaise) {
        setFormError(
          `Exact amounts (${formatPaise(sumPaise, trip.currency)}) must equal the total (${formatPaise(totalPaise, trip.currency)}).`
        );
        return;
      }
    }

    const usedOverride =
      isAdmin &&
      (adminOverride ||
        effectiveSelectedIds.some((id) => {
          const m = memberMap[id];
          return m ? !isMemberEligibleOnDate(m, dateTime) : false;
        }));

    setSaving(true);
    try {
      if (editingExpense) {
        await updateExpense(trip.id, editingExpense.id, {
          title: title.trim(),
          amountPaise: totalPaise,
          paidByMemberId,
          dateTime,
          category,
          isFixedCost,
          splitBetweenIds: effectiveSelectedIds,
          splitMode,
          ...(splitMode === "exact" && exactSharesPaise
            ? { exactSharesPaise }
            : {}),
          overriddenByAdmin: usedOverride,
          notes: notes.trim(),
        });
      } else {
        await addExpense(trip.id, {
          title: title.trim(),
          amountPaise: totalPaise,
          paidByMemberId,
          dateTime,
          category,
          isFixedCost,
          splitBetweenIds: effectiveSelectedIds,
          splitMode,
          exactSharesPaise,
          overriddenByAdmin: usedOverride,
          notes: notes.trim(),
          createdByMemberId: currentMemberId || paidByMemberId,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save expense."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(expenseId: string) {
    await deleteExpense(trip.id, expenseId);
  }

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <Card>
          <CardContent className="p-3.5 sm:p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Total Spend
            </p>
            <p className="mt-1 text-base sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {formatPaise(summary.totalPaise, trip.currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 sm:p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              You Paid
            </p>
            <p className="mt-1 text-base sm:text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatPaise(summary.yourPaidPaise, trip.currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 sm:p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Your Consumed
            </p>
            <p className="mt-1 text-base sm:text-xl font-bold text-rose-600 dark:text-rose-400">
              {formatPaise(summary.yourConsumedPaise, trip.currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Header + Add button */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Expenses</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Exact paise accounting. Active members on the expense date are
            checked automatically.
          </p>
        </div>
        {!isClosed && (
          <Button size="sm" variant="emerald" onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Add Expense
          </Button>
        )}
      </div>

      {/* Expenses List */}
      {sortedExpenses.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center space-y-3">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No expenses logged yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Add stay, food, transport, or activity costs to calculate live
                splits.
              </p>
            </div>
            {!isClosed && (
              <Button size="sm" variant="emerald" onClick={openAddModal}>
                <Plus className="h-4 w-4" />
                Add First Expense
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {sortedExpenses.map((exp) => {
            const expPaise = getExpenseAmountPaise(exp);
            const payerName =
              memberMap[exp.paidByMemberId]?.displayName || "Unknown";
            const sharesPaise = computeExpenseSharesPaise(exp);
            const mySharePaise = currentMemberId
              ? sharesPaise[currentMemberId] ?? 0
              : 0;
            const iPaid =
              Boolean(currentMemberId) &&
              exp.paidByMemberId === currentMemberId;
            const netOnThisPaise = (iPaid ? expPaise : 0) - mySharePaise;
            const cat = normalizeCategory(exp.category);
            const canEdit =
              !isClosed &&
              (isAdmin ||
                exp.createdByMemberId === currentMemberId ||
                exp.paidByMemberId === currentMemberId);

            return (
              <Card key={exp.id}>
                <CardContent className="p-4 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                      {getCategoryIcon(cat)}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-semibold text-slate-900 dark:text-slate-50 truncate">
                          {exp.title}
                        </h3>
                        <Badge variant="secondary">
                          {CATEGORY_LABELS[cat]}
                        </Badge>
                        {exp.isFixedCost && (
                          <Badge variant="outline">
                            <Pin className="h-3 w-3" />
                            Fixed Cost
                          </Badge>
                        )}
                        {exp.overriddenByAdmin && (
                          <Badge variant="amber">Admin Override</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Paid by{" "}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {iPaid ? "You" : payerName}
                        </strong>{" "}
                        · {formatDateTimeShort(exp.dateTime, exp.date)} ·{" "}
                        {exp.splitMode === "equal" ? "Equal" : "Exact"} split (
                        {exp.splitBetweenIds.length})
                      </p>
                      {exp.notes && (
                        <p className="text-xs text-slate-400 dark:text-slate-500 line-clamp-1">
                          {exp.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="font-bold text-slate-900 dark:text-slate-50 text-sm sm:text-base">
                      {formatPaise(expPaise, trip.currency)}
                    </span>

                    {currentMemberId && (
                      <>
                        {netOnThisPaise > 0 ? (
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 dark:ring-1 dark:ring-emerald-800/70 px-2 py-0.5 rounded-full">
                            Lent{" "}
                            {formatPaise(netOnThisPaise, trip.currency)}
                          </span>
                        ) : netOnThisPaise < 0 ? (
                          <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/70 dark:ring-1 dark:ring-rose-800/70 px-2 py-0.5 rounded-full">
                            You owe{" "}
                            {formatPaise(
                              Math.abs(netOnThisPaise),
                              trip.currency
                            )}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">
                            Even
                          </span>
                        )}
                      </>
                    )}

                    {canEdit && (
                      <div className="flex items-center gap-1 pt-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => openEditModal(exp)}
                          aria-label="Edit expense"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 dark:hover:text-rose-400"
                          onClick={() => handleDelete(exp.id)}
                          aria-label="Delete expense"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Expense Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogHeader>
          <DialogTitle>
            {editingExpense ? "Edit Expense" : "Add Expense"}
          </DialogTitle>
          <DialogDescription>
            Stored in exact integer paise. Late joiners and left members are
            filtered automatically by expense date.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="exp-title">Title</Label>
            <Input
              id="exp-title"
              placeholder="e.g. Heritage Villa Stay"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exp-amount">Amount ({trip.currency})</Label>
              <Input
                id="exp-amount"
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
              <Label htmlFor="exp-datetime">Date &amp; Time</Label>
              <Input
                id="exp-datetime"
                type="datetime-local"
                value={dateTime}
                onChange={(e) => handleDateTimeChange(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exp-payer">Paid By</Label>
              <Select
                id="exp-payer"
                value={paidByMemberId}
                onChange={(e) => setPaidByMemberId(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                    {m.status === "left" ? " (Left)" : ""}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-category">Category</Label>
              <Select
                id="exp-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ExpenseCategory)
                }
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {/* Fixed Cost Toggle */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 px-3.5 py-2.5">
            <div className="space-y-0.5 pr-3">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Pin className="h-3.5 w-3.5 text-slate-600 dark:text-slate-400" />
                Fixed Cost
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Mark pre-booked or fixed group costs (e.g., hotel, cab package).
              </p>
            </div>
            <Checkbox
              checked={isFixedCost}
              onCheckedChange={setIsFixedCost}
            />
          </div>

          {/* Split Type & Member Checkboxes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Split Type &amp; Participants</Label>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSplitMode("equal")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    splitMode === "equal"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Equal
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode("exact")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    splitMode === "exact"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  Exact Amounts
                </button>
              </div>
            </div>

            {isAdmin && (
              <div className="flex items-center justify-between rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/50 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <span className="flex items-center gap-1.5 font-medium">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  Admin Override: allow checking late joiners / left members
                </span>
                <Checkbox
                  checked={adminOverride}
                  onCheckedChange={handleAdminOverrideToggle}
                />
              </div>
            )}

            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {members.map((m) => {
                const eligible = isMemberEligibleOnDate(m, dateTime);
                const checked = selectedIds.includes(m.id);
                const lockedOut = !eligible && !(isAdmin && adminOverride);
                const equalSharePaise = equalPreviewSharesPaise[m.id] ?? 0;

                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-3 px-3 py-2.5 ${
                      lockedOut ? "bg-slate-50 dark:bg-slate-950/70 opacity-65" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Checkbox
                        checked={checked}
                        disabled={lockedOut}
                        onCheckedChange={(val) =>
                          toggleMemberInSplit(m.id, val)
                        }
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {m.displayName}
                          </p>
                          {lockedOut && (
                            <Lock className="h-3 w-3 text-slate-400 dark:text-slate-500 shrink-0" />
                          )}
                        </div>
                        {!eligible && (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400">
                            {m.joinedAt && m.joinedAt > dateTime.slice(0, 10)
                              ? `Late joiner (joined ${formatShortDate(m.joinedAt)})`
                              : m.leftAt
                              ? `Left ${formatShortDate(m.leftAt)}`
                              : "Inactive on this date"}
                          </p>
                        )}
                      </div>
                    </div>

                    {splitMode === "exact" && checked && (
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        className="w-28 h-8 text-right font-mono"
                        placeholder="0.00"
                        value={exactSharesInput[m.id] ?? ""}
                        onChange={(e) =>
                          setExactSharesInput((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                      />
                    )}

                    {splitMode === "equal" && checked && amountPaisePreview > 0 && (
                      <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 shrink-0">
                        {formatPaise(equalSharePaise, trip.currency)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {splitMode === "exact" && amountPaisePreview > 0 && (
              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-slate-500 dark:text-slate-400">
                  Assigned: {formatPaise(exactSumPaise, trip.currency)} /{" "}
                  {formatPaise(amountPaisePreview, trip.currency)}
                </span>
                <span
                  className={
                    exactSumPaise === amountPaisePreview
                      ? "font-semibold text-emerald-600 dark:text-emerald-400"
                      : "font-semibold text-rose-600 dark:text-rose-400"
                  }
                >
                  {exactSumPaise === amountPaisePreview
                    ? "Exact match"
                    : `Diff: ${formatPaise(
                        amountPaisePreview - exactSumPaise,
                        trip.currency
                      )}`}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="exp-notes">Notes (optional)</Label>
            <Textarea
              id="exp-notes"
              placeholder="Any receipt or booking details..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {formError && (
            <p className="rounded-xl bg-rose-50 dark:bg-rose-950/60 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-200 dark:ring-rose-800/70">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="emerald" disabled={saving}>
              {saving
                ? "Saving..."
                : editingExpense
                ? "Save Changes"
                : "Add Expense"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
