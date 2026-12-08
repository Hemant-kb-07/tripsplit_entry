import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { ensureAnonymousAuth, getFirebaseDb } from "@/lib/firebase";
import { setMemberIdForTrip, upsertLocalTrip } from "@/lib/storage";
import { generateInviteCode, todayISODate } from "@/lib/utils";
import type {
  ExpenseCategory,
  TravelMode,
  Trip,
  TripExpense,
  TripMember,
  TripSettlement,
  TripStatus,
  TripStop,
} from "@/types/trip";

export interface CreateTripInput {
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  displayName: string;
}

export async function createTrip(input: CreateTripInput): Promise<{
  tripId: string;
  memberId: string;
  inviteCode: string;
}> {
  const user = await ensureAnonymousAuth();
  const db = getFirebaseDb();

  const tripRef = doc(collection(db, "trips"));
  const memberRef = doc(collection(db, "trips", tripRef.id, "members"));
  const originStopRef = doc(collection(db, "trips", tripRef.id, "stops"));
  const destStopRef = doc(collection(db, "trips", tripRef.id, "stops"));

  const inviteCode = generateInviteCode(6);
  const now = Date.now();
  const joinedDate = input.startDate || todayISODate();

  const batch = writeBatch(db);

  const tripData: Omit<Trip, "id"> = {
    name: input.name.trim(),
    origin: input.origin.trim(),
    destination: input.destination.trim(),
    startDate: input.startDate,
    endDate: input.endDate,
    currency: input.currency || "INR",
    inviteCode,
    status: "active",
    createdByUid: user.uid,
    createdByMemberId: memberRef.id,
    createdAt: now,
    closedAt: null,
  };

  const memberData: Omit<TripMember, "id"> = {
    displayName: input.displayName.trim(),
    role: "admin",
    status: "active",
    uid: user.uid,
    joinedAt: joinedDate,
    leftAt: null,
    createdAt: now,
  };

  const originStop: Omit<TripStop, "id"> = {
    orderIndex: 0,
    name: input.origin.trim(),
    type: "origin",
    arrivalTime: "",
    departureTime: "",
    duration: "",
    notes: "Trip starting point",
    travelModeFromPrev: null,
  };

  const destStop: Omit<TripStop, "id"> = {
    orderIndex: 1,
    name: input.destination.trim(),
    type: "destination",
    arrivalTime: "",
    departureTime: "",
    duration: "",
    notes: "Final destination",
    travelModeFromPrev: "Car/Cab",
  };

  batch.set(tripRef, tripData);
  batch.set(memberRef, memberData);
  batch.set(originStopRef, originStop);
  batch.set(destStopRef, destStop);

  await batch.commit();

  setMemberIdForTrip(tripRef.id, memberRef.id);
  upsertLocalTrip({
    tripId: tripRef.id,
    memberId: memberRef.id,
    name: tripData.name,
    origin: tripData.origin,
    destination: tripData.destination,
    startDate: tripData.startDate,
    endDate: tripData.endDate,
    currency: tripData.currency,
    inviteCode,
    role: "admin",
    displayName: memberData.displayName,
    joinedAt: now,
  });

  return { tripId: tripRef.id, memberId: memberRef.id, inviteCode };
}

export async function findTripByCodeOrId(params: {
  tripId?: string;
  inviteCode?: string;
}): Promise<Trip | null> {
  await ensureAnonymousAuth();
  const db = getFirebaseDb();

  if (params.tripId) {
    const snap = await getDoc(doc(db, "trips", params.tripId));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<Trip, "id">) };
    }
  }

  if (params.inviteCode) {
    const q = query(
      collection(db, "trips"),
      where("inviteCode", "==", params.inviteCode.trim().toUpperCase()),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const d = snap.docs[0];
      return { id: d.id, ...(d.data() as Omit<Trip, "id">) };
    }
  }

  return null;
}

export async function joinTrip(params: {
  trip: Trip;
  displayName: string;
}): Promise<{ memberId: string; role: "admin" | "member" }> {
  const user = await ensureAnonymousAuth();
  const db = getFirebaseDb();
  const cleanName = params.displayName.trim();

  const existingQ = query(
    collection(db, "trips", params.trip.id, "members"),
    where("uid", "==", user.uid),
    limit(1)
  );
  const existingSnap = await getDocs(existingQ);

  let memberId: string;
  let role: "admin" | "member" = "member";

  if (!existingSnap.empty) {
    const existingDoc = existingSnap.docs[0];
    memberId = existingDoc.id;
    const data = existingDoc.data() as Omit<TripMember, "id">;
    role = data.role;
    await updateDoc(existingDoc.ref, {
      displayName: cleanName || data.displayName,
    });
  } else {
    const memberRef = doc(collection(db, "trips", params.trip.id, "members"));
    memberId = memberRef.id;
    const now = Date.now();
    const memberData: Omit<TripMember, "id"> = {
      displayName: cleanName,
      role: "member",
      status: "active",
      uid: user.uid,
      joinedAt: todayISODate(),
      leftAt: null,
      createdAt: now,
    };
    const batch = writeBatch(db);
    batch.set(memberRef, memberData);
    await batch.commit();
  }

  setMemberIdForTrip(params.trip.id, memberId);
  upsertLocalTrip({
    tripId: params.trip.id,
    memberId,
    name: params.trip.name,
    origin: params.trip.origin,
    destination: params.trip.destination,
    startDate: params.trip.startDate,
    endDate: params.trip.endDate,
    currency: params.trip.currency,
    inviteCode: params.trip.inviteCode,
    role,
    displayName: cleanName,
    joinedAt: Date.now(),
  });

  return { memberId, role };
}

export async function insertStop(
  tripId: string,
  currentStops: TripStop[],
  insertAtIndex: number,
  data: {
    name: string;
    arrivalTime?: string;
    departureTime?: string;
    duration?: string;
    notes?: string;
    travelModeFromPrev?: TravelMode;
  }
): Promise<void> {
  const db = getFirebaseDb();
  const sorted = [...currentStops].sort((a, b) => a.orderIndex - b.orderIndex);
  const clampedIndex = Math.max(0, Math.min(insertAtIndex, sorted.length));
  const newStopRef = doc(collection(db, "trips", tripId, "stops"));
  const batch = writeBatch(db);

  for (let i = clampedIndex; i < sorted.length; i++) {
    const stop = sorted[i];
    const nextOrder = i + 1;
    const ref = doc(db, "trips", tripId, "stops", stop.id);
    batch.update(ref, {
      orderIndex: nextOrder,
      ...(nextOrder === 0
        ? { travelModeFromPrev: null }
        : !stop.travelModeFromPrev
        ? { travelModeFromPrev: "Car/Cab" }
        : {}),
    });
  }

  const newStopData: Omit<TripStop, "id"> = {
    orderIndex: clampedIndex,
    name: data.name.trim(),
    type:
      clampedIndex === 0
        ? "origin"
        : clampedIndex === sorted.length
        ? "destination"
        : "stop",
    arrivalTime: data.arrivalTime ?? "",
    departureTime: data.departureTime ?? "",
    duration: data.duration ?? "",
    notes: data.notes ?? "",
    travelModeFromPrev:
      clampedIndex === 0 ? null : data.travelModeFromPrev ?? "Car/Cab",
  };

  batch.set(newStopRef, newStopData);
  await batch.commit();
}

export async function updateStop(
  tripId: string,
  stopId: string,
  updates: Partial<Omit<TripStop, "id">>
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "trips", tripId, "stops", stopId), updates);
}

export async function deleteStop(
  tripId: string,
  currentStops: TripStop[],
  stopId: string
): Promise<void> {
  const db = getFirebaseDb();
  const sorted = [...currentStops]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .filter((s) => s.id !== stopId);

  const batch = writeBatch(db);
  batch.delete(doc(db, "trips", tripId, "stops", stopId));

  sorted.forEach((s, idx) => {
    const type =
      idx === 0 ? "origin" : idx === sorted.length - 1 ? "destination" : "stop";
    batch.update(doc(db, "trips", tripId, "stops", s.id), {
      orderIndex: idx,
      type,
      travelModeFromPrev: idx === 0 ? null : s.travelModeFromPrev || "Car/Cab",
    });
  });

  await batch.commit();
}

export async function moveStop(
  tripId: string,
  currentStops: TripStop[],
  stopId: string,
  direction: "up" | "down"
): Promise<void> {
  const db = getFirebaseDb();
  const sorted = [...currentStops].sort((a, b) => a.orderIndex - b.orderIndex);
  const idx = sorted.findIndex((s) => s.id === stopId);
  if (idx === -1) return;

  const targetIdx = direction === "up" ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= sorted.length) return;

  const reordered = [...sorted];
  const [moved] = reordered.splice(idx, 1);
  reordered.splice(targetIdx, 0, moved);

  const batch = writeBatch(db);
  reordered.forEach((s, newIdx) => {
    const type =
      newIdx === 0
        ? "origin"
        : newIdx === reordered.length - 1
        ? "destination"
        : "stop";
    batch.update(doc(db, "trips", tripId, "stops", s.id), {
      orderIndex: newIdx,
      type,
      travelModeFromPrev:
        newIdx === 0 ? null : s.travelModeFromPrev || "Car/Cab",
    });
  });

  await batch.commit();
}

export async function markMemberLeft(
  tripId: string,
  memberId: string,
  leftAt?: string
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "trips", tripId, "members", memberId), {
    status: "left",
    leftAt: leftAt || todayISODate(),
  });
}

export async function reactivateMember(
  tripId: string,
  memberId: string
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "trips", tripId, "members", memberId), {
    status: "active",
    leftAt: null,
  });
}

export async function updateMemberDates(
  tripId: string,
  memberId: string,
  joinedAt: string,
  leftAt: string | null
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "trips", tripId, "members", memberId), {
    joinedAt,
    leftAt: leftAt || null,
    status: leftAt ? "left" : "active",
  });
}

export async function setTripStatus(
  tripId: string,
  status: TripStatus
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "trips", tripId), {
    status,
    closedAt: status === "closed" ? Date.now() : null,
  });
}

export interface SaveExpenseInput {
  title: string;
  amountPaise: number;
  paidByMemberId: string;
  dateTime: string; // YYYY-MM-DDTHH:mm
  category: ExpenseCategory;
  isFixedCost: boolean;
  splitBetweenIds: string[];
  splitMode: "equal" | "exact";
  exactSharesPaise?: Record<string, number>;
  overriddenByAdmin?: boolean;
  notes?: string;
  createdByMemberId: string;
}

export async function addExpense(
  tripId: string,
  data: SaveExpenseInput
): Promise<void> {
  const db = getFirebaseDb();
  const ref = doc(collection(db, "trips", tripId, "expenses"));
  const batch = writeBatch(db);
  const payload: Omit<TripExpense, "id"> = {
    title: data.title.trim(),
    amountPaise: Math.round(data.amountPaise),
    paidByMemberId: data.paidByMemberId,
    dateTime: data.dateTime,
    date: data.dateTime.slice(0, 10),
    category: data.category,
    isFixedCost: Boolean(data.isFixedCost),
    splitBetweenIds: data.splitBetweenIds,
    splitMode: data.splitMode,
    ...(data.splitMode === "exact" && data.exactSharesPaise
      ? { exactSharesPaise: data.exactSharesPaise }
      : {}),
    overriddenByAdmin: Boolean(data.overriddenByAdmin),
    notes: data.notes?.trim() || "",
    createdAt: Date.now(),
    createdByMemberId: data.createdByMemberId,
  };
  batch.set(ref, payload);
  await batch.commit();
}

export async function updateExpense(
  tripId: string,
  expenseId: string,
  data: Partial<Omit<SaveExpenseInput, "createdByMemberId">>
): Promise<void> {
  const db = getFirebaseDb();
  const updates: Record<string, unknown> = {};
  if (data.title !== undefined) updates.title = data.title.trim();
  if (data.amountPaise !== undefined)
    updates.amountPaise = Math.round(data.amountPaise);
  if (data.paidByMemberId !== undefined)
    updates.paidByMemberId = data.paidByMemberId;
  if (data.dateTime !== undefined) {
    updates.dateTime = data.dateTime;
    updates.date = data.dateTime.slice(0, 10);
  }
  if (data.category !== undefined) updates.category = data.category;
  if (data.isFixedCost !== undefined)
    updates.isFixedCost = Boolean(data.isFixedCost);
  if (data.splitBetweenIds !== undefined)
    updates.splitBetweenIds = data.splitBetweenIds;
  if (data.splitMode !== undefined) updates.splitMode = data.splitMode;
  if (data.splitMode === "exact" && data.exactSharesPaise) {
    updates.exactSharesPaise = data.exactSharesPaise;
  }
  if (data.overriddenByAdmin !== undefined)
    updates.overriddenByAdmin = Boolean(data.overriddenByAdmin);
  if (data.notes !== undefined) updates.notes = data.notes.trim();

  await updateDoc(doc(db, "trips", tripId, "expenses", expenseId), updates);
}

export async function deleteExpense(
  tripId: string,
  expenseId: string
): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "trips", tripId, "expenses", expenseId));
}

export async function recordSettlement(
  tripId: string,
  data: {
    fromMemberId: string;
    toMemberId: string;
    amountPaise: number;
    date: string;
    note?: string;
    createdByMemberId: string;
  }
): Promise<void> {
  const db = getFirebaseDb();
  const ref = doc(collection(db, "trips", tripId, "settlements"));
  const batch = writeBatch(db);
  const payload: Omit<TripSettlement, "id"> = {
    fromMemberId: data.fromMemberId,
    toMemberId: data.toMemberId,
    amountPaise: Math.round(data.amountPaise),
    date: data.date,
    note: data.note?.trim() || "",
    createdAt: Date.now(),
    createdByMemberId: data.createdByMemberId,
  };
  batch.set(ref, payload);
  await batch.commit();
}

export async function deleteSettlement(
  tripId: string,
  settlementId: string
): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "trips", tripId, "settlements", settlementId));
}

function addDaysISO(baseDateStr: string, offsetDays: number): string {
  const d = new Date(`${baseDateStr}T00:00:00`);
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * One-click evaluator demo trip:
 * - Route: Delhi -> (Train) -> Jaipur -> (Cab) -> Ajmer -> (Bus) -> Pushkar -> (Cab) -> Udaipur
 * - Members: Aman (Admin, Day 1), Riya (Day 1), Karan (Day 1), Neha (joined Day 4)
 * - Expenses: Jaipur Hotel ₹9,000 (Aman, split 3), Day 2 Dinner ₹2,400 (Riya, split 3), Day 4 Scooter ₹1,200 (Karan, split 4)
 */
export async function createRajasthanDemoTrip(): Promise<{
  tripId: string;
  memberId: string;
}> {
  const user = await ensureAnonymousAuth();
  const db = getFirebaseDb();

  const today = todayISODate();
  const day1 = addDaysISO(today, -3);
  const day2 = addDaysISO(today, -2);
  const day4 = today;
  const day5 = addDaysISO(today, 1);

  const tripRef = doc(collection(db, "trips"));
  const inviteCode = generateInviteCode(6);
  const now = Date.now();

  const amanRef = doc(collection(db, "trips", tripRef.id, "members"));
  const riyaRef = doc(collection(db, "trips", tripRef.id, "members"));
  const karanRef = doc(collection(db, "trips", tripRef.id, "members"));
  const nehaRef = doc(collection(db, "trips", tripRef.id, "members"));

  const batch = writeBatch(db);

  const tripData: Omit<Trip, "id"> = {
    name: "Rajasthan Heritage Demo Trip",
    origin: "Delhi",
    destination: "Udaipur",
    startDate: day1,
    endDate: day5,
    currency: "INR",
    inviteCode,
    status: "active",
    createdByUid: user.uid,
    createdByMemberId: amanRef.id,
    createdAt: now,
    closedAt: null,
  };
  batch.set(tripRef, tripData);

  // Members
  const membersData: Array<{
    ref: typeof amanRef;
    data: Omit<TripMember, "id">;
  }> = [
    {
      ref: amanRef,
      data: {
        displayName: "Aman",
        role: "admin",
        status: "active",
        uid: user.uid,
        joinedAt: day1,
        leftAt: null,
        createdAt: now,
      },
    },
    {
      ref: riyaRef,
      data: {
        displayName: "Riya",
        role: "member",
        status: "active",
        uid: `demo_riya_${now}`,
        joinedAt: day1,
        leftAt: null,
        createdAt: now + 1,
      },
    },
    {
      ref: karanRef,
      data: {
        displayName: "Karan",
        role: "member",
        status: "active",
        uid: `demo_karan_${now}`,
        joinedAt: day1,
        leftAt: null,
        createdAt: now + 2,
      },
    },
    {
      ref: nehaRef,
      data: {
        displayName: "Neha",
        role: "member",
        status: "active",
        uid: `demo_neha_${now}`,
        joinedAt: day4,
        leftAt: null,
        createdAt: now + 3,
      },
    },
  ];
  for (const m of membersData) {
    batch.set(m.ref, m.data);
  }

  // Route Stops: Delhi -> (Train) -> Jaipur -> (Cab) -> Ajmer -> (Bus) -> Pushkar -> (Cab) -> Udaipur
  const stopsData: Omit<TripStop, "id">[] = [
    {
      orderIndex: 0,
      name: "Delhi",
      type: "origin",
      arrivalTime: "",
      departureTime: "06:10 AM",
      duration: "",
      notes: "Meet at New Delhi Railway Station (Shatabdi Express).",
      travelModeFromPrev: null,
    },
    {
      orderIndex: 1,
      name: "Jaipur",
      type: "stop",
      arrivalTime: "10:45 AM",
      departureTime: "09:00 AM (+1d)",
      duration: "1 night",
      notes: "Pink City forts & heritage haveli stay.",
      travelModeFromPrev: "Train",
    },
    {
      orderIndex: 2,
      name: "Ajmer",
      type: "stop",
      arrivalTime: "11:30 AM",
      departureTime: "02:00 PM",
      duration: "2h 30m",
      notes: "Ana Sagar Lake & Dargah Bazaar lunch stop.",
      travelModeFromPrev: "Car/Cab",
    },
    {
      orderIndex: 3,
      name: "Pushkar",
      type: "stop",
      arrivalTime: "02:45 PM",
      departureTime: "08:30 AM (+1d)",
      duration: "1 night",
      notes: "Pushkar Lake sunset & scooter ride around ghats (Neha joins Day 4).",
      travelModeFromPrev: "Bus",
    },
    {
      orderIndex: 4,
      name: "Udaipur",
      type: "destination",
      arrivalTime: "01:30 PM",
      departureTime: "",
      duration: "2 nights",
      notes: "City of Lakes — Lake Pichola boat ride & farewell dinner.",
      travelModeFromPrev: "Car/Cab",
    },
  ];

  for (const s of stopsData) {
    batch.set(doc(collection(db, "trips", tripRef.id, "stops")), s);
  }

  // Expenses (all stored in exact integer paise)
  const expensesData: Omit<TripExpense, "id">[] = [
    {
      title: "Jaipur Hotel",
      amountPaise: 900000, // ₹9,000
      paidByMemberId: amanRef.id,
      dateTime: `${day1}T14:30`,
      date: day1,
      category: "stay",
      isFixedCost: true,
      splitBetweenIds: [amanRef.id, riyaRef.id, karanRef.id],
      splitMode: "equal",
      overriddenByAdmin: false,
      notes: "Pre-booked heritage stay (Day 1 members: Aman, Riya, Karan).",
      createdAt: now + 10,
      createdByMemberId: amanRef.id,
    },
    {
      title: "Day 2 Dinner",
      amountPaise: 240000, // ₹2,400
      paidByMemberId: riyaRef.id,
      dateTime: `${day2}T20:30`,
      date: day2,
      category: "food",
      isFixedCost: false,
      splitBetweenIds: [amanRef.id, riyaRef.id, karanRef.id],
      splitMode: "equal",
      overriddenByAdmin: false,
      notes: "Rajasthani thali dinner before Neha joined.",
      createdAt: now + 20,
      createdByMemberId: amanRef.id,
    },
    {
      title: "Day 4 Scooter",
      amountPaise: 120000, // ₹1,200
      paidByMemberId: karanRef.id,
      dateTime: `${day4}T10:00`,
      date: day4,
      category: "transport",
      isFixedCost: false,
      splitBetweenIds: [amanRef.id, riyaRef.id, karanRef.id, nehaRef.id],
      splitMode: "equal",
      overriddenByAdmin: false,
      notes: "Scooter rentals in Pushkar (all 4 members active on Day 4).",
      createdAt: now + 30,
      createdByMemberId: amanRef.id,
    },
  ];

  for (const exp of expensesData) {
    batch.set(doc(collection(db, "trips", tripRef.id, "expenses")), exp);
  }

  await batch.commit();

  setMemberIdForTrip(tripRef.id, amanRef.id);
  upsertLocalTrip({
    tripId: tripRef.id,
    memberId: amanRef.id,
    name: tripData.name,
    origin: tripData.origin,
    destination: tripData.destination,
    startDate: tripData.startDate,
    endDate: tripData.endDate,
    currency: tripData.currency,
    inviteCode,
    role: "admin",
    displayName: "Aman",
    joinedAt: now,
  });

  return { tripId: tripRef.id, memberId: amanRef.id };
}
