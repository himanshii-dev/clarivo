"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, CheckCircle2, Clock, Cpu, Database } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingState, SectionLabel, StatusPill } from "@/components/shared/EditorialUI";
import { api } from "@/services/api";

interface RagAnalytics {
  total_queries: number;
  avg_relevance_score: number;
  avg_retrieval_latency_ms: number;
  avg_total_latency_ms: number;
  cache_hit_rate: number;
  sufficiency_rate: number;
  total_tokens_estimated: number;
  failed_queries: number;
  service_status: {
    gemini_configured: boolean;
    youtube_api_configured: boolean;
    tts_configured: boolean;
  };
  recent_traces: Array<{
    id: string;
    query: string;
    rewritten_query: string;
    retrieved_count: number;
    verified_citation_count: number;
    avg_relevance_score: number;
    retrieval_latency_ms: number;
    total_latency_ms: number;
    cache_hit: boolean;
    sufficient_evidence: boolean;
    created_at: string;
  }>;
}

export default function AnalyticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["rag-analytics"],
    queryFn: () => api.get<RagAnalytics>("/analytics/rag"),
  });

  return (
    <AppShell
      title="Analytics & RAG Evaluation"
      subtitle="Live retrieval telemetry, citation verification, and query-level traces."
    >
      {isLoading ? (
        <LoadingState label="Loading RAG telemetry..." />
      ) : (
        <div className="space-y-8">
          {/* Service Status */}
          <div className="rounded-xl border border-hairline bg-surface p-5 flex flex-wrap items-center gap-6 text-xs">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
              Service Readiness
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-forest" />
              Gemini API:{" "}
              <StatusPill status={data?.service_status.gemini_configured ? "ready" : "partial"} />
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-forest" />
              YouTube Data API:{" "}
              <StatusPill status={data?.service_status.youtube_api_configured ? "ready" : "partial"} />
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-forest" />
              TTS Audio:{" "}
              <StatusPill status={data?.service_status.tts_configured ? "ready" : "partial"} />
            </span>
          </div>

          {/* Real Metrics Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Total RAG Queries", value: data?.total_queries ?? 0, icon: Activity },
              { label: "Avg Relevance Score", value: `${Math.round((data?.avg_relevance_score ?? 0) * 100)}%`, icon: CheckCircle2 },
              { label: "Avg Retrieval Latency", value: `${data?.avg_retrieval_latency_ms ?? 0}ms`, icon: Clock },
              { label: "Cache Hit Rate", value: `${data?.cache_hit_rate ?? 0}%`, icon: Database },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.label} className="rounded-xl border border-hairline bg-surface p-5">
                  <div className="flex items-center justify-between text-muted">
                    <span className="font-mono text-[10.5px] uppercase tracking-wider">
                      {m.label}
                    </span>
                    <Icon className="h-4 w-4 text-forest" />
                  </div>
                  <p className="mt-3 font-serif text-4xl text-ink">{m.value}</p>
                </div>
              );
            })}
          </div>

          {/* Query Trace Table */}
          <div className="rounded-xl border border-hairline bg-surface overflow-hidden">
            <div className="p-5 border-b border-hairline">
              <SectionLabel>Query-Level Traces</SectionLabel>
              <h3 className="mt-1 font-serif text-2xl text-ink">
                Recent Retrieval Evaluations
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-elevated border-b border-hairline font-mono text-[10.5px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-3">Query</th>
                    <th className="px-4 py-3">Chunks</th>
                    <th className="px-4 py-3">Citations</th>
                    <th className="px-4 py-3">Relevance</th>
                    <th className="px-4 py-3">Latency</th>
                    <th className="px-4 py-3">Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {data?.recent_traces.length ? (
                    data.recent_traces.map((tr) => (
                      <tr key={tr.id} className="hover:bg-surface-muted/40">
                        <td className="px-4 py-3 max-w-xs truncate font-medium text-ink">
                          {tr.query}
                        </td>
                        <td className="px-4 py-3 font-mono">{tr.retrieved_count}</td>
                        <td className="px-4 py-3 font-mono">{tr.verified_citation_count}</td>
                        <td className="px-4 py-3 font-mono">
                          {Math.round(tr.avg_relevance_score * 100)}%
                        </td>
                        <td className="px-4 py-3 font-mono">{tr.total_latency_ms}ms</td>
                        <td className="px-4 py-3">
                          <StatusPill
                            status={tr.sufficient_evidence ? "grounded" : "partial"}
                          />
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-muted">
                        Ask a question in Watch &amp; Ask to populate real RAG evaluation traces.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
