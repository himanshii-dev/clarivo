"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookmarkCheck,
  GitBranch,
  Loader2,
  MessageSquare,
  PlaySquare,
  Plus,
  Video as VideoIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import {
  ActivityHeatmap,
  type HeatmapDay,
  type StreakStats,
} from "@/components/dashboard/ActivityHeatmap";
import {
  EmptyState,
  LoadingState,
  PrimaryButton,
  SectionLabel,
  StatusPill,
} from "@/components/shared/EditorialUI";
import { api, ApiError } from "@/services/api";
import { useAuthStore } from "@/store/useAuthStore";
import { formatTime, type Video } from "@/types";

interface DashboardResponse {
  stats: {
    total_videos: number;
    processed_videos: number;
    total_questions: number;
    saved_insights: number;
    concepts_mapped: number;
    flashcards_count: number;
    completed_quizzes: number;
    average_mastery: number;
  };
  activity_series: Array<{ date: string; label: string; actions: number }>;
  heatmap_days?: HeatmapDay[];
  streak_stats?: StreakStats;
  recent_videos: Array<{
    id: string;
    title: string;
    channel_name: string;
    thumbnail_url: string;
    status: string;
    progress_percent: number;
    chunk_count: number;
    created_at: string;
  }>;
  recently_watched: Array<{
    id: string;
    title: string;
    thumbnail_url: string;
    last_playback_seconds: number;
  }>;
  recent_summaries: Array<{
    id: string;
    video_id: string;
    title: string;
    summary_type: string;
    created_at: string;
  }>;
}

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [addError, setAddError] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard-analytics"],
    queryFn: () => api.get<DashboardResponse>("/analytics/dashboard"),
    refetchInterval: 10_000,
  });

  const addVideoMutation = useMutation({
    mutationFn: (videoUrl: string) =>
      api.post<Video>("/videos/process", { url: videoUrl }),
    onSuccess: (video) => {
      setUrl("");
      setAddError("");
      queryClient.invalidateQueries({ queryKey: ["dashboard-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["videos"] });
      router.push(`/watch?v=${video.id}`);
    },
    onError: (err) => {
      setAddError(err instanceof ApiError ? err.message : "Failed to process video URL.");
    },
  });

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    addVideoMutation.mutate(url.trim());
  };

  const stats = data?.stats;

  return (
    <AppShell
      title={`Welcome back${user?.full_name ? `, ${user.full_name.split(" ")[0]}` : ""}`}
      subtitle="Your real-time video intelligence overview."
    >
      {isLoading ? (
        <LoadingState label="Loading dashboard metrics..." />
      ) : (
        <div className="space-y-8">
          {/* Quick Add Video Bar */}
          <div className="rounded-xl border border-hairline bg-surface p-5 lg:p-6">
            <SectionLabel>Quick Ingestion</SectionLabel>
            <h2 className="mt-1.5 font-serif text-2xl text-ink">
              Add a YouTube video to your workspace
            </h2>
            <form
              onSubmit={handleQuickAdd}
              className="mt-4 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                className="flex-1 rounded-lg border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-forest focus:outline-none"
              />
              <PrimaryButton type="submit" disabled={addVideoMutation.isPending}>
                {addVideoMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Process video
              </PrimaryButton>
            </form>
            {addError && (
              <p className="mt-2 text-xs text-red-600">{addError}</p>
            )}
          </div>

          {/* KPI Strip (100% Real DB Records) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Processed Videos", value: stats?.processed_videos ?? 0, icon: VideoIcon, sub: `${stats?.total_videos ?? 0} total added` },
              { label: "Questions Asked", value: stats?.total_questions ?? 0, icon: MessageSquare, sub: "RAG conversations" },
              { label: "Saved Insights", value: stats?.saved_insights ?? 0, icon: BookmarkCheck, sub: "Summaries, notes & answers" },
              { label: "Concepts Mapped", value: stats?.concepts_mapped ?? 0, icon: GitBranch, sub: `${stats?.average_mastery ?? 0}% avg mastery` },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="rounded-xl border border-hairline bg-surface p-5"
                >
                  <div className="flex items-center justify-between text-muted">
                    <span className="font-mono text-[10.5px] uppercase tracking-wider">
                      {kpi.label}
                    </span>
                    <Icon className="h-4 w-4 text-forest" />
                  </div>
                  <p className="mt-3 font-serif text-4xl text-ink">{kpi.value}</p>
                  <p className="mt-1 text-xs text-muted">{kpi.sub}</p>
                </div>
              );
            })}
          </div>

          {/* LeetCode-style Monthly Activity Heatmap */}
          <ActivityHeatmap
            days={data?.heatmap_days ?? []}
            stats={data?.streak_stats}
          />

          {/* Activity Chart + Continue Learning */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 rounded-xl border border-hairline bg-surface p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <SectionLabel>Activity</SectionLabel>
                  <h3 className="mt-1 font-serif text-2xl text-ink">
                    14-Day Learning Activity
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-muted">
                  From actual workspace events
                </span>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.activity_series ?? []}>
                    <defs>
                      <linearGradient id="clarivoLime" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#263C31" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#263C31" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6E5DF" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#777873" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#777873" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#171918",
                        border: "none",
                        borderRadius: "8px",
                        color: "#F7F6F2",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="actions"
                      stroke="#263C31"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#clarivoLime)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-xl border border-hairline bg-surface p-6 flex flex-col">
              <SectionLabel>Continue Learning</SectionLabel>
              <h3 className="mt-1 font-serif text-2xl text-ink">Recently Watched</h3>
              <div className="mt-4 flex-1 space-y-3">
                {data?.recently_watched && data.recently_watched.length > 0 ? (
                  data.recently_watched.map((vw) => (
                    <Link
                      key={vw.id}
                      href={`/watch?v=${vw.id}`}
                      className="flex items-center gap-3 rounded-lg border border-hairline p-2.5 hover:bg-surface-muted transition"
                    >
                      <img
                        src={vw.thumbnail_url}
                        alt={vw.title}
                        className="h-12 w-20 rounded object-cover shrink-0 bg-obsidian"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-ink">
                          {vw.title}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-forest">
                          Resume at {formatTime(vw.last_playback_seconds)}
                        </p>
                      </div>
                    </Link>
                  ))
                ) : (
                  <p className="text-xs text-muted py-6">
                    Open a processed video in Watch &amp; Ask to track your playback position.
                  </p>
                )}
              </div>
              <Link
                href="/learning"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-forest hover:underline"
              >
                Open Learning Studio <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Recent Videos */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <SectionLabel>Library</SectionLabel>
                <h3 className="mt-1 font-serif text-2xl text-ink">Recent Videos</h3>
              </div>
              <Link
                href="/library"
                className="text-xs font-medium text-forest hover:underline inline-flex items-center gap-1"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {data?.recent_videos && data.recent_videos.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {data.recent_videos.map((v) => (
                  <Link
                    key={v.id}
                    href={`/watch?v=${v.id}`}
                    className="group rounded-xl border border-hairline bg-surface overflow-hidden transition hover:border-forest/40"
                  >
                    <div className="aspect-video bg-obsidian relative overflow-hidden">
                      <img
                        src={v.thumbnail_url}
                        alt={v.title}
                        className="h-full w-full object-cover opacity-95 group-hover:scale-[1.02] transition"
                      />
                      <div className="absolute top-3 right-3">
                        <StatusPill status={v.status} />
                      </div>
                    </div>
                    <div className="p-4">
                      <p className="line-clamp-2 text-sm font-medium text-ink leading-snug">
                        {v.title}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted">
                        <span className="truncate">{v.channel_name || "YouTube"}</span>
                        <span className="font-mono shrink-0">{v.chunk_count} chunks</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<PlaySquare className="h-5 w-5" />}
                title="No videos processed yet"
                description="Paste any YouTube URL above to extract its timestamped transcript, build semantic chunks, and start asking grounded questions."
              />
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
