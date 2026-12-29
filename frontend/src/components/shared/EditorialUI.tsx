"use client";

import React from "react";
import { Loader2 } from "lucide-react";

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-forest">
      {children}
    </p>
  );
}

export function StatusPill({
  status,
  className = "",
}: {
  status: string;
  className?: string;
}) {
  const s = status.toLowerCase();
  let styles = "bg-surface-muted/60 text-muted border-hairline";
  if (s === "completed" || s === "ready" || s === "grounded" || s === "known") {
    styles = "bg-forest/15 text-forest border-forest/30";
  } else if (s === "failed" || s === "insufficient" || s === "difficult") {
    styles = "bg-red-500/12 text-red-500 border-red-500/30";
  } else if (
    s === "queued" ||
    s === "running" ||
    s === "embedding" ||
    s === "chunking" ||
    s === "extracting_transcript" ||
    s === "extracting_metadata" ||
    s === "partial"
  ) {
    styles = "bg-amber-500/12 text-amber-600 dark:text-amber-300 border-amber-500/30";
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${styles} ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-hairline bg-surface px-6 py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-forest/25 bg-forest/10 text-forest">
        {icon}
      </div>
      <h3 className="font-serif text-2xl text-ink">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-16 text-sm text-muted">
      <Loader2 className="h-4 w-4 animate-spin text-forest" />
      <span>{label}</span>
    </div>
  );
}

export function PrimaryButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 hover:shadow-glow disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-hairline bg-surface px-4 py-2.5 text-sm font-medium text-ink transition hover:border-forest/45 hover:bg-surface-muted/60 disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {children}
    </button>
  );
}
