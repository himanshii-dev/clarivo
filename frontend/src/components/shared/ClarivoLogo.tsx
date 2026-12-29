import React from "react";

interface ClarivoLogoProps {
  dark?: boolean;
  compact?: boolean;
}

export function ClarivoLogo({ compact = false }: ClarivoLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-surface-elevated border border-forest/35 shrink-0">
        <svg
          width="20"
          height="20"
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Open geometric "C" lens arc */}
          <path
            d="M19.8 8.4A8.5 8.5 0 1 0 19.8 19.6"
            stroke="currentColor"
            className="text-ink"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Focused prism play-facet */}
          <path
            d="M12.2 10.2L19.6 14L12.2 17.8V10.2Z"
            fill="rgb(var(--c-primary))"
          />
          {/* Orbital insight spark */}
          <circle cx="22.2" cy="7.2" r="2.1" fill="rgb(var(--c-accent-soft))" />
        </svg>
      </div>
      {!compact && (
        <span className="text-[15px] font-semibold tracking-[0.2em] uppercase text-ink">
          Clarivo
        </span>
      )}
    </div>
  );
}
