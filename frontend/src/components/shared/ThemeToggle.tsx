"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useThemeStore } from "@/store/useThemeStore";

export function ThemeToggle() {
  const { theme, toggleTheme } = useThemeStore();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Switch to Light Blue theme" : "Switch to Dark Glass theme"}
      aria-label={isDark ? "Switch to Light theme" : "Switch to Dark theme"}
      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-hairline bg-surface/70 backdrop-blur-md text-ink hover:border-forest/50 hover:text-forest transition shrink-0"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
