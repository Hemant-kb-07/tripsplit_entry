import {
  CATEGORY_LABELS,
  formatChartDate,
  normalizeCategory,
} from "@/lib/utils";
import type {
  ExpenseCategory,
  TripExpense,
  TripMember,
  TripSettlement,
} from "@/types/trip";

export interface MemberBalance {
  memberId: string;
  displayName: string;
  paidPaise: number;
  consumedPaise: number;
  /** Exact Paid - Consumed in integer paise. */
  expenseNetPaise: number;
  settledPaidPaise: number;
  settledReceivedPaise: number;
  /** Net remaining balance in integer paise after recorded settlements. */
  netBalancePaise: number;
}

export interface SuggestedTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountPaise: number;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  label: string;
  amountPaise: number;
  amount: number;
  count: number;
  percentage: number;
}

export interface DaySpendingItem {
  date: string;
  label: string;
  amountPaise: number;
  amount: number;
  count: number;
}

export function getExpenseAmountPaise(expense: TripExpense): number {
  if (typeof expense.amountPaise === "number" && Number.isFinite(expense.amountPaise)) {
    return Math.round(expense.amountPaise);
  }
  return Math.round((Number(expense.amount) || 0) * 100);
}

export function getSettlementAmountPaise(settlement: TripSettlement): number {
  if (
    typeof settlement.amountPaise === "number" &&
    Number.isFinite(settlement.amountPaise)
  ) {
    return Math.round(settlement.amountPaise);
  }
  return Math.round((Number(settlement.amount) || 0) * 100);
}

/**
 * Late-joiner & left-member rule:
 * Member is active on expenseDate if joinedAt <= expenseDate and not left before expenseDate.
 */
export function isMemberEligibleOnDate(
  member: TripMember,
  expenseDateOrDateTime: string
): boolean {
  const expenseDate = (expenseDateOrDateTime || "").slice(0, 10);
  if (!expenseDate) return member.status === "active";

  if (member.joinedAt && member.joinedAt > expenseDate) {
    return false;
  }
  if (member.leftAt) {
    return expenseDate <= member.leftAt;
  }
  return member.status === "active";
}

/**
 * Exact deterministic integer-paise split computation:
 * - Equal split across N people gives everyone Math.floor(amountPaise / N)
 *   and distributes leftover (amountPaise % N) paise (+1 paisa each)
 *   deterministically by sorted member ID so total always equals amountPaise.
 * - Exact amounts split uses exact integer paise per member.
 */
export function computeExpenseSharesPaise(
  expense: TripExpense
): Record<string, number> {
  const shares: Record<string, number> = {};
  const participants = expense.splitBetweenIds ?? [];
  if (participants.length === 0) return shares;

  const totalPaise = getExpenseAmountPaise(expense);

  if (expense.splitMode === "exact" || expense.splitMode === "custom") {
    if (expense.exactSharesPaise) {
      for (const id of participants) {
        shares[id] = Math.round(Number(expense.exactSharesPaise[id] ?? 0));
      }
      return shares;
    }
    if (expense.customShares) {
      for (const id of participants) {
        shares[id] = Math.round((Number(expense.customShares[id] ?? 0)) * 100);
      }
      return shares;
    }
  }

  // Deterministic ordering by member ID
  const sortedIds = [...participants].sort((a, b) => a.localeCompare(b));
  const count = sortedIds.length;
  const basePaise = Math.floor(totalPaise / count);
  const remainderPaise = totalPaise % count;

  sortedIds.forEach((id, idx) => {
    shares[id] = basePaise + (idx < remainderPaise ? 1 : 0);
  });

  return shares;
}

/**
 * Greedy debt-simplification algorithm in integer paise:
 * Matches biggest debtor with biggest creditor to eliminate circular debts
 * (e.g. A->B->C->A) into minimum transfers.
 */
export function simplifyDebtsFromNets(
  netPaiseByMember: Record<string, number>
): SuggestedTransfer[] {
  const creditors = Object.entries(netPaiseByMember)
    .filter(([, net]) => net > 0)
    .map(([memberId, amountPaise]) => ({ memberId, amountPaise }))
    .sort(
      (a, b) =>
        b.amountPaise - a.amountPaise || a.memberId.localeCompare(b.memberId)
    );

  const debtors = Object.entries(netPaiseByMember)
    .filter(([, net]) => net < 0)
    .map(([memberId, net]) => ({ memberId, amountPaise: Math.abs(net) }))
    .sort(
      (a, b) =>
        b.amountPaise - a.amountPaise || a.memberId.localeCompare(b.memberId)
    );

  const transfers: SuggestedTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transferPaise = Math.min(debtor.amountPaise, creditor.amountPaise);

    if (transferPaise > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amountPaise: transferPaise,
      });
    }

    debtor.amountPaise -= transferPaise;
    creditor.amountPaise -= transferPaise;

    if (debtor.amountPaise === 0) i++;
    if (creditor.amountPaise === 0) j++;
  }

  return transfers;
}

export function computeBalancesAndSettlements(
  members: TripMember[],
  expenses: TripExpense[],
  settlements: TripSettlement[]
): {
  totalSpendPaise: number;
  perPersonSpendPaise: number;
  balances: MemberBalance[];
  balanceMap: Record<string, MemberBalance>;
  expenseMinimizedTransfers: SuggestedTransfer[];
  suggestedTransfers: SuggestedTransfer[];
  categoryBreakdown: CategoryBreakdownItem[];
  dayWiseBreakdown: DaySpendingItem[];
} {
  const balanceMap: Record<string, MemberBalance> = {};

  for (const m of members) {
    balanceMap[m.id] = {
      memberId: m.id,
      displayName: m.displayName,
      paidPaise: 0,
      consumedPaise: 0,
      expenseNetPaise: 0,
      settledPaidPaise: 0,
      settledReceivedPaise: 0,
      netBalancePaise: 0,
    };
  }

  let totalSpendPaise = 0;
  const catMap = new Map<ExpenseCategory, { amountPaise: number; count: number }>();
  const dayMap = new Map<string, { amountPaise: number; count: number }>();

  for (const expense of expenses) {
    const amountPaise = getExpenseAmountPaise(expense);
    totalSpendPaise += amountPaise;

    if (balanceMap[expense.paidByMemberId]) {
      balanceMap[expense.paidByMemberId].paidPaise += amountPaise;
    }

    const shares = computeExpenseSharesPaise(expense);
    for (const [memberId, sharePaise] of Object.entries(shares)) {
      if (balanceMap[memberId]) {
        balanceMap[memberId].consumedPaise += sharePaise;
      }
    }

    const cat = normalizeCategory(expense.category);
    const prevCat = catMap.get(cat) ?? { amountPaise: 0, count: 0 };
    catMap.set(cat, {
      amountPaise: prevCat.amountPaise + amountPaise,
      count: prevCat.count + 1,
    });

    const dayKey = (expense.date || expense.dateTime || "").slice(0, 10);
    if (dayKey) {
      const prevDay = dayMap.get(dayKey) ?? { amountPaise: 0, count: 0 };
      dayMap.set(dayKey, {
        amountPaise: prevDay.amountPaise + amountPaise,
        count: prevDay.count + 1,
      });
    }
  }

  for (const s of settlements) {
    const amtPaise = getSettlementAmountPaise(s);
    if (balanceMap[s.fromMemberId]) {
      balanceMap[s.fromMemberId].settledPaidPaise += amtPaise;
    }
    if (balanceMap[s.toMemberId]) {
      balanceMap[s.toMemberId].settledReceivedPaise += amtPaise;
    }
  }

  const expenseNets: Record<string, number> = {};
  const remainingNets: Record<string, number> = {};
  const balances: MemberBalance[] = [];

  for (const b of Object.values(balanceMap)) {
    b.expenseNetPaise = b.paidPaise - b.consumedPaise;
    b.netBalancePaise =
      b.expenseNetPaise + b.settledPaidPaise - b.settledReceivedPaise;
    expenseNets[b.memberId] = b.expenseNetPaise;
    remainingNets[b.memberId] = b.netBalancePaise;
    balances.push(b);
  }

  const expenseMinimizedTransfers = simplifyDebtsFromNets(expenseNets);
  const suggestedTransfers = simplifyDebtsFromNets(remainingNets);

  const perPersonSpendPaise =
    members.length > 0 ? Math.round(totalSpendPaise / members.length) : 0;

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catMap.entries())
    .map(([category, info]) => ({
      category,
      label: CATEGORY_LABELS[category],
      amountPaise: info.amountPaise,
      amount: info.amountPaise / 100,
      count: info.count,
      percentage:
        totalSpendPaise > 0
          ? Math.round((info.amountPaise / totalSpendPaise) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  const dayWiseBreakdown: DaySpendingItem[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, info]) => ({
      date,
      label: formatChartDate(date),
      amountPaise: info.amountPaise,
      amount: info.amountPaise / 100,
      count: info.count,
    }));

  return {
    totalSpendPaise,
    perPersonSpendPaise,
    balances: balances.sort((a, b) => b.expenseNetPaise - a.expenseNetPaise),
    balanceMap,
    expenseMinimizedTransfers,
    suggestedTransfers,
    categoryBreakdown,
    dayWiseBreakdown,
  };
}
