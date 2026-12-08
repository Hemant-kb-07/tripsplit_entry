import { Suspense } from "react";
import { TripWorkspace } from "@/components/trip/TripWorkspace";

async function TripLoader({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = await params;
  return <TripWorkspace tripId={tripId} />;
}

export default function TripPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
          Loading trip...
        </div>
      }
    >
      <TripLoader params={params} />
    </Suspense>
  );
}
