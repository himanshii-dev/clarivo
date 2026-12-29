"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  CheckSquare,
  FlaskConical,
  GitCompare,
  Loader2,
  Sparkles,
  Square,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CitationCard } from "@/components/citations/CitationCard";
import {
  EmptyState,
  PrimaryButton,
  SectionLabel,
  StatusPill,
} from "@/components/shared/EditorialUI";
import { api, ApiError } from "@/services/api";
import type { ResearchSession, Video } from "@/types";

export default function ResearchPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"agent" | "compare">("agent");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [goal, setGoal] = useState("");
  const [focus, setFocus] = useState("");
  const [activeResearch, setActiveResearch] = useState<ResearchSession | null>(null);
  const [compareResult, setCompareResult] = useState<{
    report: string;
    evidence: Array<{ video_label: string; video_title: string; start_time: number; excerpt: string; youtube_url: string }>;
  } | null>(null);
  const [error, setError] = useState("");

  const { data: videos = [] } = useQuery({
    queryKey: ["videos"],
    queryFn: () => api.get<Video[]>("/videos"),
  });
  const completed = videos.filter((v) => v.status === "completed");

  const { data: history = [] } = useQuery({
    queryKey: ["research-history"],
    queryFn: () => api.get<ResearchSession[]>("/research"),
  });

  const toggleVideo = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const researchMutation = useMutation({
    mutationFn: () =>
      api.post<ResearchSession>("/research/start", {
        goal: goal.trim(),
        video_ids: selectedIds,
      }),
    onSuccess: (res) => {
      setError("");
      setActiveResearch(res);
      queryClient.invalidateQueries({ queryKey: ["research-history"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Research run failed."),
  });

  const compareMutation = useMutation({
    mutationFn: () =>
      api.post<{
        report: string;
        evidence: Array<{ video_label: string; video_title: string; start_time: number; excerpt: string; youtube_url: string }>;
      }>("/compare", {
        video_ids: selectedIds,
        focus: focus.trim() || undefined,
      }),
    onSuccess: (res) => {
      setError("");
      setCompareResult(res);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Comparison failed."),
  });

  return (
    <AppShell
      title="Research & Comparison"
      subtitle="Multi-video agentic research assistant and side-by-side comparison studio."
    >
      <div className="space-y-6">
        {/* Tabs */}
        <div className="inline-flex rounded-lg border border-hairline bg-surface p-1">
          <button
            onClick={() => setTab("agent")}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium transition ${
              tab === "agent" ? "bg-obsidian text-canvas" : "text-muted hover:text-ink"
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Agentic Research
          </button>
          <button
            onClick={() => setTab("compare")}
            className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium transition ${
              tab === "compare" ? "bg-obsidian text-canvas" : "text-muted hover:text-ink"
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            Video Comparison
          </button>
        </div>

        {/* Video Selection */}
        <div className="rounded-xl border border-hairline bg-surface p-5 space-y-3">
          <SectionLabel>
            Select Sources ({selectedIds.length} selected)
          </SectionLabel>
          {completed.length === 0 ? (
            <p className="text-xs text-muted">
              Process at least one video (two for comparison) in your library first.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {completed.map((v) => {
                const checked = selectedIds.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => toggleVideo(v.id)}
                    className={`flex items-center gap-2.5 rounded-lg border p-3 text-left text-xs transition ${
                      checked
                        ? "border-forest bg-lime-accent/25 text-ink"
                        : "border-hairline bg-canvas text-muted hover:text-ink"
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="h-4 w-4 text-forest shrink-0" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0" />
                    )}
                    <span className="truncate font-medium">{v.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        {tab === "agent" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-5">
              <div className="rounded-xl border border-hairline bg-surface p-5 space-y-3">
                <SectionLabel>Research Goal</SectionLabel>
                <textarea
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  rows={3}
                  placeholder="Example: Compare how these instructors explain chunking strategies and evaluate trade-offs for long documents."
                  className="w-full rounded-lg border border-hairline bg-canvas p-3 text-sm focus:border-forest focus:outline-none"
                />
                <PrimaryButton
                  onClick={() => researchMutation.mutate()}
                  disabled={
                    selectedIds.length < 1 ||
                    goal.trim().length < 5 ||
                    researchMutation.isPending
                  }
                >
                  {researchMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Run Research Agent
                </PrimaryButton>
              </div>

              {activeResearch ? (
                <div className="rounded-xl border border-hairline bg-surface p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <SectionLabel>Agent Report</SectionLabel>
                      <h3 className="mt-1 font-serif text-2xl text-ink">
                        {activeResearch.goal}
                      </h3>
                    </div>
                    <StatusPill status={activeResearch.status} />
                  </div>

                  {/* Traceable Tool Steps */}
                  <div className="space-y-2">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                      Execution Trace ({activeResearch.steps.length} steps)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeResearch.steps.map((st) => (
                        <div
                          key={st.step_index}
                          className="rounded-lg border border-hairline bg-surface-elevated p-3 text-[11.5px]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-medium text-forest">
                              {st.step_index}. {st.tool_name}
                            </span>
                            <span className="font-mono text-[10px] text-muted">
                              {st.latency_ms}ms
                            </span>
                          </div>
                          <p className="mt-1 text-muted">{st.output_summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-hairline bg-canvas p-5 prose-clarivo text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {activeResearch.final_report}
                    </ReactMarkdown>
                  </div>

                  {activeResearch.citations?.length > 0 && (
                    <div className="space-y-2">
                      <SectionLabel>Verified Evidence ({activeResearch.citations.length})</SectionLabel>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {activeResearch.citations.slice(0, 6).map((c) => (
                          <CitationCard key={c.chunk_id} citation={c} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <EmptyState
                  icon={<FlaskConical className="h-5 w-5" />}
                  title="Run a multi-video research task"
                  description="Select videos and define a research goal. CLARIVO plans sub-queries, retrieves hybrid evidence, checks knowledge graph concepts, and synthesizes a cited report."
                />
              )}
            </div>

            <div className="lg:col-span-4 rounded-xl border border-hairline bg-surface p-5 space-y-3 h-fit">
              <SectionLabel>Recent Sessions</SectionLabel>
              {history.length === 0 ? (
                <p className="text-xs text-muted">No research sessions yet.</p>
              ) : (
                history.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => setActiveResearch(h)}
                    className="block w-full text-left rounded-lg border border-hairline p-3 hover:bg-surface-muted transition"
                  >
                    <p className="line-clamp-2 text-xs font-medium text-ink">
                      {h.goal}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <StatusPill status={h.status} />
                      <span className="font-mono text-[10px] text-muted">
                        {h.steps.length} steps
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl border border-hairline bg-surface p-5 space-y-3">
              <SectionLabel>Comparison Focus (Optional)</SectionLabel>
              <input
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                placeholder="e.g., Chunking strategies, embeddings trade-offs, architecture decisions..."
                className="w-full rounded-lg border border-hairline bg-canvas px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
              />
              <PrimaryButton
                onClick={() => compareMutation.mutate()}
                disabled={selectedIds.length < 2 || compareMutation.isPending}
              >
                {compareMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <GitCompare className="h-4 w-4" />
                )}
                Compare {selectedIds.length} videos
              </PrimaryButton>
            </div>

            {compareResult ? (
              <div className="rounded-xl border border-hairline bg-surface p-6 prose-clarivo text-sm">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {compareResult.report}
                </ReactMarkdown>
              </div>
            ) : (
              <EmptyState
                icon={<GitCompare className="h-5 w-5" />}
                title="Side-by-side comparison studio"
                description="Select at least two processed videos to compare explanations, agreements, evidence-backed differences, and teaching styles."
              />
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
