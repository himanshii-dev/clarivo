"use client";

import { create } from "zustand";

export type ThemeMode = "dark" | "light";

interface ThemeState {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  hydrate: () => void;
}

function applyTheme(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.classList.toggle("light", theme === "light");
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: "dark",

  setTheme: (theme) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("clarivo_theme", theme);
    }
    applyTheme(theme);
    set({ theme });
  },

  toggleTheme: () => {
    const next: ThemeMode = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },

  hydrate: () => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem("clarivo_theme");
    const theme: ThemeMode = saved === "light" || saved === "dark" ? saved : "dark";
    applyTheme(theme);
    set({ theme });
  },
}));
