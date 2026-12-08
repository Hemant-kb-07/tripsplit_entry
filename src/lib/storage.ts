import type { LocalTripSummary } from "@/types/trip";

const MY_TRIPS_KEY = "tripsplit_my_trips_v1";
const MEMBER_KEY_PREFIX = "tripsplit_member_";

export function getMemberIdForTrip(tripId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${MEMBER_KEY_PREFIX}${tripId}`);
  } catch {
    return null;
  }
}

export function setMemberIdForTrip(tripId: string, memberId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${MEMBER_KEY_PREFIX}${tripId}`, memberId);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearMemberIdForTrip(tripId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${MEMBER_KEY_PREFIX}${tripId}`);
  } catch {
    // Ignore
  }
}

export function getLocalTrips(): LocalTripSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MY_TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => (b.joinedAt || 0) - (a.joinedAt || 0));
  } catch {
    return [];
  }
}

export function upsertLocalTrip(summary: LocalTripSummary): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getLocalTrips().filter((t) => t.tripId !== summary.tripId);
    const updated = [summary, ...existing].slice(0, 30);
    window.localStorage.setItem(MY_TRIPS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
}

export function removeLocalTrip(tripId: string): void {
  if (typeof window === "undefined") return;
  try {
    const remaining = getLocalTrips().filter((t) => t.tripId !== tripId);
    window.localStorage.setItem(MY_TRIPS_KEY, JSON.stringify(remaining));
  } catch {
    // Ignore
  }
}
