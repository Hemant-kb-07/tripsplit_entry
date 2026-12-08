"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { setThemeMode, useThemeMode } from "@/lib/theme";

export function ThemeToggle() {
  const theme = useThemeMode();
  const isDark = theme === "dark";

  function handleToggle() {
    setThemeMode(isDark ? "light" : "dark");
  }

  return (
    <div className="flex items-center gap-2 shrink-0">
      {/* Playful handwritten callout shown in Light Mode (hidden on narrow mobile screens) */}
      {!isDark && (
        <div
          aria-hidden="true"
          className="hidden md:flex items-center gap-1 select-none pointer-events-none"
        >
          <span
            style={{ fontFamily: "var(--font-handwriting), cursive" }}
            className="text-[16px] lg:text-[18px] leading-none font-normal text-slate-600 -rotate-1 whitespace-nowrap"
          >
            poking white light in your eyes, switch to dark mode now
          </span>
          {/* Hand-drawn curved arrow pointing smoothly toward the toggle */}
          <svg
            width="34"
            height="20"
            viewBox="0 0 34 20"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="text-emerald-600 shrink-0 translate-y-0.5"
          >
            <path
              d="M2 13C10 15 19 13 29 7"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              d="M24 4.5L30.5 6.5L27 12"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      {/* Sleek pill-shaped Dark Mode slider switch */}
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        title={isDark ? "Switch to light mode" : "Switch to dark mode"}
        onClick={handleToggle}
        className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 cursor-pointer ${
          isDark
            ? "border-slate-700 bg-slate-800 shadow-inner"
            : "border-slate-200 bg-slate-100 hover:bg-slate-200/70"
        }`}
      >
        <span className="sr-only">
          {isDark ? "Dark mode active" : "Light mode active"}
        </span>
        {/* Background track icons */}
        <Sun
          className={`absolute left-1.5 h-3.5 w-3.5 transition-opacity ${
            isDark ? "opacity-40 text-slate-400" : "opacity-0"
          }`}
        />
        <Moon
          className={`absolute right-1.5 h-3.5 w-3.5 transition-opacity ${
            isDark ? "opacity-0" : "opacity-50 text-slate-500"
          }`}
        />

        {/* Sliding thumb */}
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full shadow-xs transition-transform duration-200 ${
            isDark
              ? "translate-x-6 bg-slate-950 text-emerald-400 ring-1 ring-emerald-500/40"
              : "translate-x-0 bg-white text-amber-500 ring-1 ring-slate-200"
          }`}
        >
          {isDark ? (
            <Moon className="h-3.5 w-3.5" />
          ) : (
            <Sun className="h-3.5 w-3.5" />
          )}
        </span>
      </button>
    </div>
  );
}
