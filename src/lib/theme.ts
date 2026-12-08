"use client";

import * as React from "react";

export type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "tripsplit_theme";
const THEME_EVENT = "tripsplit-theme-change";

function getThemeSnapshot(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    if (document.documentElement.classList.contains("dark")) {
      return "dark";
    }
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark"
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

function subscribeTheme(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(THEME_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(THEME_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function setThemeMode(mode: ThemeMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
  document.documentElement.classList.toggle("dark", mode === "dark");
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function useThemeMode(): ThemeMode {
  return React.useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => "light"
  );
}
