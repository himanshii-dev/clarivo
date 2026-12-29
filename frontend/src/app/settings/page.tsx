"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PrimaryButton, SectionLabel } from "@/components/shared/EditorialUI";
import { api, ApiError } from "@/services/api";
import { useAuthStore } from "@/store/useAuthStore";
import type { User } from "@/types";

export default function SettingsPage() {
  const { user, token, setSession } = useAuthStore();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [role, setRole] = useState(user?.profile?.role || "Learner");
  const [bio, setBio] = useState(user?.profile?.bio || "");
  const [difficulty, setDifficulty] = useState(user?.profile?.preferred_difficulty || "medium");
  const [topK, setTopK] = useState(user?.profile?.default_top_k || 8);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setRole(user.profile?.role || "Learner");
      setBio(user.profile?.bio || "");
      setDifficulty(user.profile?.preferred_difficulty || "medium");
      setTopK(user.profile?.default_top_k || 8);
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const updated = await api.patch<User>("/auth/me", {
        full_name: fullName,
        role,
        bio,
        preferred_difficulty: difficulty,
        default_top_k: Number(topK),
      });
      if (token) setSession(token, updated);
      setMessage("Settings saved.");
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Settings"
      subtitle="Manage your profile, retrieval defaults, and learning preferences."
    >
      <form
        onSubmit={handleSave}
        className="max-w-2xl rounded-xl border border-hairline bg-surface p-6 lg:p-8 space-y-6"
      >
        <div>
          <SectionLabel>Account Profile</SectionLabel>
          <p className="mt-1 text-xs text-muted">{user?.email}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">Full name</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-hairline bg-canvas px-3.5 py-2 text-sm focus:border-forest focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">Role</label>
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full rounded-lg border border-hairline bg-canvas px-3.5 py-2 text-sm focus:border-forest focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink mb-1.5">Bio / Research focus</label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            className="w-full rounded-lg border border-hairline bg-canvas p-3 text-sm focus:border-forest focus:outline-none"
          />
        </div>

        <div className="border-t border-hairline pt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">
              Preferred Quiz Difficulty
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}
              className="w-full rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">
              Default RAG Top-K Chunks ({topK})
            </label>
            <input
              type="range"
              min={2}
              max={20}
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="w-full accent-forest mt-2"
            />
          </div>
        </div>

        {message && (
          <p className="text-xs font-medium text-forest">{message}</p>
        )}

        <PrimaryButton type="submit" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save preferences
        </PrimaryButton>
      </form>
    </AppShell>
  );
}
