"use client";

import { create } from "zustand";
import { api, getStoredToken } from "@/services/api";
import type { User } from "@/types";

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  initialized: boolean;
  setSession: (token: string, user: User) => void;
  hydrate: () => Promise<void>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  loading: false,
  initialized: false,

  setSession: (token, user) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("clarivo_token", token);
    }
    set({ token, user, initialized: true, loading: false });
  },

  hydrate: async () => {
    const token = getStoredToken();
    if (!token) {
      set({ user: null, token: null, initialized: true, loading: false });
      return;
    }
    set({ loading: true, token });
    try {
      const user = await api.get<User>("/auth/me");
      set({ user, token, initialized: true, loading: false });
    } catch {
      if (typeof window !== "undefined") {
        localStorage.removeItem("clarivo_token");
      }
      set({ user: null, token: null, initialized: true, loading: false });
    }
  },

  logout: () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("clarivo_token");
    }
    set({ user: null, token: null, initialized: true });
  },
}));
