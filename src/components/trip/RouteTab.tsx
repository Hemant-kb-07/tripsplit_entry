"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  Clock,
  Flag,
  Footprints,
  Loader2,
  MapPin,
  Pencil,
  Plane,
  Plus,
  Sparkles,
  StickyNote,
  Train,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  deleteStop,
  insertStop,
  moveStop,
  updateStop,
} from "@/lib/trip-service";
import type { StopTipsPayload } from "@/app/api/stop-tips/route";
import { TRAVEL_MODES, type TravelMode, type TripStop } from "@/types/trip";

interface RouteTabProps {
  tripId: string;
  stops: TripStop[];
  isClosed: boolean;
}

function getTravelModeIcon(mode: TravelMode | null) {
  const cls = "h-3.5 w-3.5 text-slate-600 dark:text-slate-400";
  switch (mode) {
    case "Bus":
      return <Bus className={cls} />;
    case "Train":
      return <Train className={cls} />;
    case "Flight":
      return <Plane className={cls} />;
    case "Bike":
      return <Bike className={cls} />;
    case "Walking":
      return <Footprints className={cls} />;
    case "Car/Cab":
    default:
      return <Car className={cls} />;
  }
}

export function RouteTab({ tripId, stops, isClosed }: RouteTabProps) {
  const sortedStops = React.useMemo(
    () => [...stops].sort((a, b) => a.orderIndex - b.orderIndex),
    [stops]
  );

  // Add/Insert Stop Dialog State
  const [addOpen, setAddOpen] = React.useState(false);
  const [insertIndex, setInsertIndex] = React.useState(1);
  const [newName, setNewName] = React.useState("");
  const [newArrival, setNewArrival] = React.useState("");
  const [newDeparture, setNewDeparture] = React.useState("");
  const [newDuration, setNewDuration] = React.useState("");
  const [newNotes, setNewNotes] = React.useState("");
  const [newTravelMode, setNewTravelMode] =
    React.useState<TravelMode>("Car/Cab");
  const [savingAdd, setSavingAdd] = React.useState(false);

  // Edit Stop Dialog State
  const [editingStop, setEditingStop] = React.useState<TripStop | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editArrival, setEditArrival] = React.useState("");
  const [editDeparture, setEditDeparture] = React.useState("");
  const [editDuration, setEditDuration] = React.useState("");
  const [editNotes, setEditNotes] = React.useState("");
  const [savingEdit, setSavingEdit] = React.useState(false);

  const [busyStopId, setBusyStopId] = React.useState<string | null>(null);

  // AI Stop Tips State (keyed by stopId)
  const [tipsByStopId, setTipsByStopId] = React.useState<
    Record<string, StopTipsPayload>
  >({});
  const [loadingTipsStopId, setLoadingTipsStopId] = React.useState<
    string | null
  >(null);
  const [tipsErrorByStopId, setTipsErrorByStopId] = React.useState<
    Record<string, string>
  >({});

  async function handleFetchStopTips(stop: TripStop) {
    if (tipsByStopId[stop.id]) {
      // Toggle off if already open? Better: keep a toggle or refresh; let's allow closing via X button and clicking button fetches/toggles.
      setTipsByStopId((prev) => {
        const next = { ...prev };
        delete next[stop.id];
        return next;
      });
      return;
    }

    setLoadingTipsStopId(stop.id);
    setTipsErrorByStopId((prev) => {
      const next = { ...prev };
      delete next[stop.id];
      return next;
    });

    try {
      const res = await fetch("/api/stop-tips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stopName: stop.name,
          tripContext: stop.notes || "",
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to fetch AI tips.");
      }

      const data = (await res.json()) as StopTipsPayload;
      setTipsByStopId((prev) => ({ ...prev, [stop.id]: data }));
    } catch (err) {
      setTipsErrorByStopId((prev) => ({
        ...prev,
        [stop.id]:
          err instanceof Error ? err.message : "Could not load AI tips.",
      }));
    } finally {
      setLoadingTipsStopId(null);
    }
  }

  function openInsertDialog(atIndex: number) {
    setInsertIndex(atIndex);
    setNewName("");
    setNewArrival("");
    setNewDeparture("");
    setNewDuration("");
    setNewNotes("");
    setNewTravelMode("Car/Cab");
    setAddOpen(true);
  }

  function openEditDialog(stop: TripStop) {
    setEditingStop(stop);
    setEditName(stop.name);
    setEditArrival(stop.arrivalTime || "");
    setEditDeparture(stop.departureTime || "");
    setEditDuration(stop.duration || "");
    setEditNotes(stop.notes || "");
  }

  async function handleAddStop(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingAdd(true);
    try {
      await insertStop(tripId, sortedStops, insertIndex, {
        name: newName,
        arrivalTime: newArrival,
        departureTime: newDeparture,
        duration: newDuration,
        notes: newNotes,
        travelModeFromPrev: newTravelMode,
      });
      setAddOpen(false);
    } finally {
      setSavingAdd(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStop || !editName.trim()) return;
    setSavingEdit(true);
    try {
      await updateStop(tripId, editingStop.id, {
        name: editName.trim(),
        arrivalTime: editArrival,
        departureTime: editDeparture,
        duration: editDuration,
        notes: editNotes,
      });
      setEditingStop(null);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteStop(stopId: string) {
    if (sortedStops.length <= 2) return;
    setBusyStopId(stopId);
    try {
      await deleteStop(tripId, sortedStops, stopId);
    } finally {
      setBusyStopId(null);
    }
  }

  async function handleMoveStop(stopId: string, direction: "up" | "down") {
    setBusyStopId(stopId);
    try {
      await moveStop(tripId, sortedStops, stopId, direction);
    } finally {
      setBusyStopId(null);
    }
  }

  async function handleTravelModeChange(stopId: string, mode: TravelMode) {
    await updateStop(tripId, stopId, { travelModeFromPrev: mode });
  }

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Trip Route &amp; Stops
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Insert stops anywhere along the way, set travel modes between legs,
            and keep timings synced live.
          </p>
        </div>
        {!isClosed && (
          <Button
            size="sm"
            onClick={() =>
              openInsertDialog(Math.max(1, sortedStops.length - 1))
            }
          >
            <Plus className="h-4 w-4" />
            Add Stop
          </Button>
        )}
      </div>

      {/* Route Timeline */}
      {sortedStops.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No route stops found yet.
            </p>
            {!isClosed && (
              <Button size="sm" onClick={() => openInsertDialog(0)}>
                <Plus className="h-4 w-4" />
                Add First Stop
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-0">
          {sortedStops.map((stop, index) => {
            const isFirst = index === 0;
            const isLast = index === sortedStops.length - 1;
            const canDelete = sortedStops.length > 2;
            const nextStop = !isLast ? sortedStops[index + 1] : null;

            return (
              <React.Fragment key={stop.id}>
                {/* Stop Card */}
                <Card
                  className={`relative transition-shadow ${
                    isFirst
                      ? "border-emerald-200/90 dark:border-emerald-800/70"
                      : isLast
                      ? "border-slate-300 dark:border-slate-700"
                      : ""
                  }`}
                >
                  <CardContent className="p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                            isFirst
                              ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                              : isLast
                              ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          }`}
                        >
                          {isFirst ? (
                            <MapPin className="h-4 w-4" />
                          ) : isLast ? (
                            <Flag className="h-4 w-4" />
                          ) : (
                            index + 1
                          )}
                        </div>

                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-slate-900 dark:text-slate-50 truncate">
                              {stop.name}
                            </h3>
                            {isFirst && (
                              <Badge variant="emerald">Origin</Badge>
                            )}
                            {isLast && (
                              <Badge variant="default">Destination</Badge>
                            )}
                            {!isFirst && !isLast && (
                              <Badge variant="secondary">Stop {index}</Badge>
                            )}
                          </div>

                          {(stop.arrivalTime ||
                            stop.departureTime ||
                            stop.duration) && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                              {stop.arrivalTime && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                                  Arr: <strong>{stop.arrivalTime}</strong>
                                </span>
                              )}
                              {stop.departureTime && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                                  Dep: <strong>{stop.departureTime}</strong>
                                </span>
                              )}
                              {stop.duration && (
                                <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                  Stay: {stop.duration}
                                </span>
                              )}
                            </div>
                          )}

                          {stop.notes && (
                            <p className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              <StickyNote className="h-3.5 w-3.5 mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" />
                              <span>{stop.notes}</span>
                            </p>
                          )}

                          <div className="pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={loadingTipsStopId === stop.id}
                              onClick={() => handleFetchStopTips(stop)}
                              className="h-7 rounded-lg px-2.5 text-xs border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/60"
                            >
                              {loadingTipsStopId === stop.id ? (
                                <>
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  Fetching Tips...
                                </>
                              ) : (
                                <>
                                  <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                  {tipsByStopId[stop.id]
                                    ? "Hide AI Stop Tips"
                                    : "✨ AI Stop Tips"}
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                      </div>

                      {/* Stop Action Buttons */}
                      {!isClosed && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={isFirst || busyStopId === stop.id}
                            onClick={() => handleMoveStop(stop.id, "up")}
                            title="Move stop up"
                            aria-label="Move stop up"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={isLast || busyStopId === stop.id}
                            onClick={() => handleMoveStop(stop.id, "down")}
                            title="Move stop down"
                            aria-label="Move stop down"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditDialog(stop)}
                            title="Edit stop"
                            aria-label="Edit stop"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={!canDelete || busyStopId === stop.id}
                            onClick={() => handleDeleteStop(stop.id)}
                            title={
                              canDelete
                                ? "Delete stop"
                                : "At least 2 stops are required"
                            }
                            aria-label="Delete stop"
                            className="hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Inline AI Stop Tips Panel */}
                    {tipsErrorByStopId[stop.id] && (
                      <div className="mt-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-200 dark:ring-rose-800/70">
                        {tipsErrorByStopId[stop.id]}
                      </div>
                    )}

                    {tipsByStopId[stop.id] && (
                      <div className="mt-3.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/30 p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              Local Guide for {stop.name}
                            </span>
                            <Badge
                              variant={
                                tipsByStopId[stop.id].source === "gemini"
                                  ? "emerald"
                                  : "secondary"
                              }
                            >
                              {tipsByStopId[stop.id].source === "gemini"
                                ? "Gemini AI"
                                : "Fallback"}
                            </Badge>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setTipsByStopId((prev) => {
                                const next = { ...prev };
                                delete next[stop.id];
                                return next;
                              })
                            }
                            aria-label="Close AI tips"
                            className="rounded-md p-1 text-slate-400 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {tipsByStopId[stop.id].message && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
                            {tipsByStopId[stop.id].message}
                          </p>
                        )}

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5 rounded-lg bg-white dark:bg-slate-900 p-2.5 border border-slate-100 dark:border-slate-800">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                              3 Places to Visit
                            </p>
                            <ul className="space-y-1.5">
                              {tipsByStopId[stop.id].places.map((p, idx) => (
                                <li key={idx} className="text-xs">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {p.name}:
                                  </span>{" "}
                                  <span className="text-slate-600 dark:text-slate-300">
                                    {p.description}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="space-y-1.5 rounded-lg bg-white dark:bg-slate-900 p-2.5 border border-slate-100 dark:border-slate-800">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <Utensils className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                              2 Local Foods
                            </p>
                            <ul className="space-y-1.5">
                              {tipsByStopId[stop.id].foods.map((f, idx) => (
                                <li key={idx} className="text-xs">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {f.name}:
                                  </span>{" "}
                                  <span className="text-slate-600 dark:text-slate-300">
                                    {f.description}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Connector between consecutive stops: Travel Mode Dropdown + Insert Stop */}
                {nextStop && (
                  <div className="relative flex items-center justify-between gap-2 py-2.5 pl-6 sm:pl-8">
                    <div
                      aria-hidden="true"
                      className="absolute left-9 sm:left-11 top-0 bottom-0 w-0.5 bg-slate-200 dark:bg-slate-800"
                    />
                    <div className="relative z-10 flex flex-wrap items-center gap-2 ml-4 sm:ml-6">
                      <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 shadow-2xs">
                        {getTravelModeIcon(nextStop.travelModeFromPrev)}
                        <select
                          aria-label={`Travel mode from ${stop.name} to ${nextStop.name}`}
                          disabled={isClosed}
                          value={nextStop.travelModeFromPrev || "Car/Cab"}
                          onChange={(e) =>
                            handleTravelModeChange(
                              nextStop.id,
                              e.target.value as TravelMode
                            )
                          }
                          className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 dark:bg-slate-900 focus:outline-none cursor-pointer disabled:cursor-not-allowed"
                        >
                          {TRAVEL_MODES.map((mode) => (
                            <option key={mode} value={mode}>
                              {mode}
                            </option>
                          ))}
                        </select>
                      </div>

                      {!isClosed && (
                        <button
                          type="button"
                          onClick={() => openInsertDialog(index + 1)}
                          className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-emerald-400 dark:hover:border-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Insert stop here
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Insert Stop Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogHeader>
          <DialogTitle>Add Route Stop</DialogTitle>
          <DialogDescription>
            Choose where this stop goes and set its travel details.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleAddStop} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="insert-position">Insert Position</Label>
            <Select
              id="insert-position"
              value={String(insertIndex)}
              onChange={(e) => setInsertIndex(Number(e.target.value))}
            >
              {Array.from({ length: sortedStops.length + 1 }).map((_, idx) => {
                let label = `Position ${idx + 1}`;
                if (idx === 0) {
                  label = sortedStops[0]
                    ? `Before ${sortedStops[0].name} (New Origin)`
                    : "Start of Route";
                } else if (idx === sortedStops.length) {
                  label = `After ${sortedStops[sortedStops.length - 1]?.name} (New Destination)`;
                } else {
                  label = `Between ${sortedStops[idx - 1].name} and ${sortedStops[idx].name}`;
                }
                return (
                  <option key={idx} value={idx}>
                    {label}
                  </option>
                );
              })}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-stop-name">Stop Name</Label>
            <Input
              id="new-stop-name"
              placeholder="e.g. Mysore Palace"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
          </div>

          {insertIndex > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="new-stop-mode">
                Travel Mode to This Stop
              </Label>
              <Select
                id="new-stop-mode"
                value={newTravelMode}
                onChange={(e) => setNewTravelMode(e.target.value as TravelMode)}
              >
                {TRAVEL_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="new-arrival">Arrival</Label>
              <Input
                id="new-arrival"
                placeholder="e.g. 10:30 AM"
                value={newArrival}
                onChange={(e) => setNewArrival(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-departure">Departure</Label>
              <Input
                id="new-departure"
                placeholder="e.g. 01:00 PM"
                value={newDeparture}
                onChange={(e) => setNewDeparture(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-duration">Duration</Label>
              <Input
                id="new-duration"
                placeholder="e.g. 2h 30m"
                value={newDuration}
                onChange={(e) => setNewDuration(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-notes">Notes</Label>
            <Textarea
              id="new-notes"
              placeholder="Lunch spot, tickets, meeting point..."
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingAdd}>
              {savingAdd ? "Adding..." : "Add Stop"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit Stop Dialog */}
      <Dialog
        open={Boolean(editingStop)}
        onOpenChange={(open) => !open && setEditingStop(null)}
      >
        <DialogHeader>
          <DialogTitle>Edit Stop</DialogTitle>
          <DialogDescription>
            Update arrival/departure times, stay duration, or notes.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-stop-name">Stop Name</Label>
            <Input
              id="edit-stop-name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-arrival">Arrival Time</Label>
              <Input
                id="edit-arrival"
                placeholder="e.g. 09:00 AM"
                value={editArrival}
                onChange={(e) => setEditArrival(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-departure">Departure Time</Label>
              <Input
                id="edit-departure"
                placeholder="e.g. 11:30 AM"
                value={editDeparture}
                onChange={(e) => setEditDeparture(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-duration">Duration</Label>
              <Input
                id="edit-duration"
                placeholder="e.g. 2h 30m"
                value={editDuration}
                onChange={(e) => setEditDuration(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-notes">Notes</Label>
            <Textarea
              id="edit-notes"
              placeholder="Address, reservation ID, reminders..."
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingStop(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingEdit}>
              {savingEdit ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
