import { Suspense } from "react";
import { HomeClient } from "@/components/home/HomeClient";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
          Loading TripSplit...
        </div>
      }
    >
      <HomeClient />
    </Suspense>
  );
}
