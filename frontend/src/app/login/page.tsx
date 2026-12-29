"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { api, ApiError } from "@/services/api";
import { useAuthStore } from "@/store/useAuthStore";
import type { User } from "@/types";

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string; user: User }>("/auth/login", {
        email,
        password,
      });
      setSession(res.access_token, res.user);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col lg:flex-row">
      <div className="hidden lg:flex lg:w-1/2 bg-obsidian text-canvas p-14 flex-col justify-between">
        <Link href="/">
          <ClarivoLogo dark />
        </Link>
        <div className="max-w-md">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-lime-accent">
            Video Intelligence Workspace
          </p>
          <h1 className="mt-4 font-serif text-5xl leading-[1.02]">
            Pick up your research exactly where you left off.
          </h1>
          <p className="mt-5 text-sm leading-relaxed text-canvas/65">
            Your indexed transcripts, verified citations, knowledge graph, and adaptive learning progress remain isolated to your private account.
          </p>
        </div>
        <p className="font-mono text-[11px] text-canvas/45">
          CLARIVO — Don&apos;t just watch. Understand everything.
        </p>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <Link href="/">
              <ClarivoLogo />
            </Link>
          </div>
          <h2 className="font-serif text-4xl text-ink">Sign in</h2>
          <p className="mt-2 text-sm text-muted">
            Access your personal CLARIVO workspace.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                {error}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-ink mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full rounded-lg border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-forest focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-forest focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm font-medium text-canvas hover:bg-forest transition disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Sign in
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-muted">
            New to CLARIVO?{" "}
            <Link href="/signup" className="font-medium text-forest hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
