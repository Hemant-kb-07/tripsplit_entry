export type MemberRole = "admin" | "member";
export type MemberStatus = "active" | "left";
export type TripStatus = "active" | "closed";

export const TRAVEL_MODES = [
  "Car/Cab",
  "Bus",
  "Train",
  "Flight",
  "Bike",
  "Walking",
] as const;

export type TravelMode = (typeof TRAVEL_MODES)[number];

export const EXPENSE_CATEGORIES = [
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  inviteCode: string;
  status: TripStatus;
  createdByUid: string;
  createdByMemberId: string;
  createdAt?: number;
  closedAt?: number | null;
}

export interface TripMember {
  id: string;
  displayName: string;
  role: MemberRole;
  status: MemberStatus;
  uid: string;
  joinedAt: string; // YYYY-MM-DD
  leftAt: string | null; // YYYY-MM-DD | null
  createdAt?: number;
}

export type StopType = "origin" | "stop" | "destination";

export interface TripStop {
  id: string;
  orderIndex: number;
  name: string;
  type: StopType;
  arrivalTime: string;
  departureTime: string;
  duration: string;
  notes: string;
  /** Travel mode from the previous stop to this stop (null/empty for orderIndex 0). */
  travelModeFromPrev: TravelMode | null;
}

export interface TripExpense {
  id: string;
  title: string;
  /** Stored in integer paise / cents (Math.round(amount * 100)). */
  amountPaise: number;
  /** Optional legacy decimal field for backwards compatibility. */
  amount?: number;
  paidByMemberId: string;
  /** ISO date-time string YYYY-MM-DDTHH:mm */
  dateTime?: string;
  /** ISO date string YYYY-MM-DD (used for eligibility & day-wise charts). */
  date: string;
  category: ExpenseCategory;
  isFixedCost?: boolean;
  splitBetweenIds: string[];
  splitMode: "equal" | "exact" | "custom";
  /** Integer paise per member when splitMode === "exact". */
  exactSharesPaise?: Record<string, number>;
  /** Optional legacy decimal shares map. */
  customShares?: Record<string, number>;
  overriddenByAdmin?: boolean;
  notes?: string;
  createdAt: number;
  createdByMemberId: string;
}

export interface TripSettlement {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  /** Stored in integer paise / cents. */
  amountPaise: number;
  /** Optional legacy decimal field. */
  amount?: number;
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: number;
  createdByMemberId: string;
}

export interface LocalTripSummary {
  tripId: string;
  memberId: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  inviteCode: string;
  role: MemberRole;
  displayName: string;
  joinedAt: number;
}
