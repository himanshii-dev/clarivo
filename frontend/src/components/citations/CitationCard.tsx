"use client";

import React from "react";
import { CheckCircle2, ExternalLink, Play } from "lucide-react";
import { formatTime, type Citation } from "@/types";

export function CitationCard({
  citation,
  onSeek,
}: {
  citation: Citation;
  onSeek?: (seconds: number, videoId?: string) => void;
}) {
  return (
    <div className="rounded-lg border border-hairline bg-surface-elevated p-3 text-xs transition hover:border-forest/40">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {citation.verified && (
            <CheckCircle2 className="h-3.5 w-3.5 text-forest shrink-0" />
          )}
          <span className="font-mono text-[10px] uppercase tracking-wider text-forest font-semibold">
            [{citation.ref_index ?? "•"}] Verified
          </span>
          <span className="truncate text-muted">· {citation.video_title}</span>
        </div>
        <span className="font-mono text-[10px] text-muted shrink-0">
          {Math.round((citation.relevance_score ?? 0) * 100)}%
        </span>
      </div>

      <p className="mt-1.5 leading-relaxed text-ink/85 line-clamp-3">
        &ldquo;{citation.excerpt}&rdquo;
      </p>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSeek?.(citation.start_time, citation.video_id)}
          className="inline-flex items-center gap-1 rounded bg-lime-accent/45 px-2 py-0.5 font-mono text-[10.5px] font-medium text-forest hover:bg-lime-accent transition"
        >
          <Play className="h-2.5 w-2.5 fill-current" />
          {formatTime(citation.start_time)}
        </button>
        <a
          href={citation.youtube_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink transition"
        >
          YouTube <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
