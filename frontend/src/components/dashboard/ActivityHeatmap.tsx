"use client";

import React, { useMemo, useState } from "react";
import { CalendarDays, Flame, Sparkles, Trophy, Zap } from "lucide-react";
import { SectionLabel } from "@/components/shared/EditorialUI";

export interface HeatmapDay {
  date: string;
  month: string;
  year: number;
  day: number;
  weekday: number;
  actions: number;
}

export interface StreakStats {
  current_streak: number;
  max_streak: number;
  active_days: number;
  total_actions: number;
  today_actions: number;
}

function getLevelClass(count: number): string {
  if (count <= 0) return "bg-surface-muted/70 border-hairline/50";
  if (count === 1) return "bg-forest/30 border-forest/40";
  if (count <= 3) return "bg-forest/55 border-forest/65";
  if (count <= 6) return "bg-forest/80 border-forest";
  return "bg-forest border-forest shadow-glow";
}

export function ActivityHeatmap({
  days,
  stats,
}: {
  days: HeatmapDay[];
  stats?: StreakStats;
}) {
  const [hovered, setHovered] = useState<HeatmapDay | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);

  const monthBlocks = useMemo(() => {
    const map = new Map<string, { key: string; label: string; days: HeatmapDay[]; total: number }>();
    for (const d of days) {
      const key = `${d.year}-${d.month}`;
      if (!map.has(key)) {
        map.set(key, { key, label: d.month, days: [], total: 0 });
      }
      const bucket = map.get(key)!;
      bucket.days.push(d);
      bucket.total += d.actions;
    }
    return Array.from(map.values());
  }, [days]);

  const activeMonthInfo = monthBlocks.find((m) => m.key === selectedMonth) || null;
  const maxDayCount = Math.max(1, ...days.map((d) => d.actions));

  return (
    <div className="rounded-2xl border border-hairline bg-surface p-6 space-y-5 shadow-editorial">
      {/* Header + Live Streak Badges */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <SectionLabel>Consistency &amp; Momentum</SectionLabel>
          <h3 className="mt-1 font-serif text-2xl text-ink flex items-center gap-2">
            Learning Activity Map
            <span className="inline-flex items-center gap-1 rounded-full border border-forest/30 bg-forest/15 px-2.5 py-0.5 font-mono text-[10px] font-medium text-forest">
              <Sparkles className="h-2.5 w-2.5" />
              {stats?.today_actions ?? 0} today
            </span>
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surface-elevated px-3 py-1.5">
            <Flame className="h-3.5 w-3.5 text-forest" />
            <span className="text-muted">Streak:</span>
            <span className="font-mono font-semibold text-ink">
              {stats?.current_streak ?? 0}d
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surface-elevated px-3 py-1.5">
            <Trophy className="h-3.5 w-3.5 text-forest" />
            <span className="text-muted">Max:</span>
            <span className="font-mono font-semibold text-ink">
              {stats?.max_streak ?? 0}d
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surface-elevated px-3 py-1.5">
            <CalendarDays className="h-3.5 w-3.5 text-forest" />
            <span className="text-muted">Active days:</span>
            <span className="font-mono font-semibold text-ink">
              {stats?.active_days ?? 0}
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surface-elevated px-3 py-1.5">
            <Zap className="h-3.5 w-3.5 text-forest" />
            <span className="text-muted">Total:</span>
            <span className="font-mono font-semibold text-ink">
              {stats?.total_actions ?? 0}
            </span>
          </div>
        </div>
      </div>

      {/* LeetCode-style Monthly Box Grid */}
      <div className="overflow-x-auto pb-1">
        <div className="flex items-start gap-4 min-w-max">
          {monthBlocks.map((block) => {
            const isHighlighted = selectedMonth === block.key;
            // Pad first column so weekday rows line up nicely
            const firstPad = block.days[0]?.weekday ?? 0;
            const padded: Array<HeatmapDay | null> = [
              ...Array(firstPad).fill(null),
              ...block.days,
            ];
            return (
              <div
                key={block.key}
                onClick={() =>
                  setSelectedMonth(isHighlighted ? null : block.key)
                }
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  isHighlighted
                    ? "border-forest/60 bg-forest/5"
                    : "border-hairline/70 bg-surface-elevated/60 hover:border-hairline"
                }`}
              >
                <div className="grid grid-flow-col grid-rows-7 gap-[4px]">
                  {padded.map((cell, idx) =>
                    cell ? (
                      <div
                        key={cell.date}
                        onMouseEnter={() => setHovered(cell)}
                        onMouseLeave={() => setHovered(null)}
                        className={`h-[12px] w-[12px] rounded-[3px] border transition-transform duration-150 hover:scale-125 ${getLevelClass(
                          cell.actions
                        )}`}
                      />
                    ) : (
                      <div key={`pad-${block.key}-${idx}`} className="h-[12px] w-[12px]" />
                    )
                  )}
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-ink">{block.label}</span>
                  <span className="font-mono text-[10px] text-muted">
                    {block.total}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer: Dynamic Inspector + Legend + Creative Momentum Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-hairline text-xs">
        <div className="min-h-[20px] text-muted">
          {hovered ? (
            <span>
              <strong className="font-mono text-ink">{hovered.date}</strong> ·{" "}
              <span className="text-forest font-semibold">
                {hovered.actions} {hovered.actions === 1 ? "action" : "actions"}
              </span>
              {hovered.actions >= maxDayCount && hovered.actions > 0 ? " · Peak day" : ""}
            </span>
          ) : activeMonthInfo ? (
            <span>
              Showing <strong className="text-ink">{activeMonthInfo.label}</strong>:{" "}
              <span className="text-forest font-semibold">
                {activeMonthInfo.total} total learning actions
              </span>{" "}
              (click again to clear)
            </span>
          ) : (
            <span>Hover any tile to inspect daily activity · Click a month box to focus</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-muted">
          <span>Less</span>
          <span className="h-2.5 w-2.5 rounded-[2px] border border-hairline/50 bg-surface-muted/70" />
          <span className="h-2.5 w-2.5 rounded-[2px] border border-forest/40 bg-forest/30" />
          <span className="h-2.5 w-2.5 rounded-[2px] border border-forest/65 bg-forest/55" />
          <span className="h-2.5 w-2.5 rounded-[2px] border border-forest bg-forest/80" />
          <span className="h-2.5 w-2.5 rounded-[2px] border border-forest bg-forest" />
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
