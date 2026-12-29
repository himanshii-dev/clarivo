"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Compass, GitBranch, Layers, Loader2, Sparkles } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  EmptyState,
  LoadingState,
  PrimaryButton,
  SecondaryButton,
  SectionLabel,
} from "@/components/shared/EditorialUI";
import { api, ApiError } from "@/services/api";
import {
  formatTime,
  type ConceptNode,
  type KnowledgeGraphData,
  type Video,
} from "@/types";

export default function ExplorePage() {
  const queryClient = useQueryClient();
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [selectedConcept, setSelectedConcept] = useState<ConceptNode | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const { data: videos = [] } = useQuery({
    queryKey: ["videos"],
    queryFn: () => api.get<Video[]>("/videos"),
  });

  const completedVideos = videos.filter((v) => v.status === "completed");

  const { data: graph, isLoading } = useQuery({
    queryKey: ["knowledge-graph", selectedVideoId],
    queryFn: () =>
      api.get<KnowledgeGraphData>(
        selectedVideoId
          ? `/concepts/graph?video_id=${selectedVideoId}`
          : "/concepts/graph"
      ),
  });

  const extractOneMutation = useMutation({
    mutationFn: (vid: string) =>
      api.post<{ nodes_created_or_updated: number; edges_created: number }>(
        `/concepts/extract/${vid}`
      ),
    onSuccess: (res) => {
      setErrorMsg("");
      setStatusMsg(
        `Extracted ${res.nodes_created_or_updated} concepts and ${res.edges_created} relationships.`
      );
      queryClient.invalidateQueries({ queryKey: ["knowledge-graph"] });
    },
    onError: (err) => {
      setStatusMsg("");
      setErrorMsg(err instanceof ApiError ? err.message : "Concept extraction failed.");
    },
  });

  const extractAllMutation = useMutation({
    mutationFn: () =>
      api.post<{
        videos_processed: number;
        nodes_created_or_updated: number;
        edges_created: number;
      }>("/concepts/extract-all"),
    onSuccess: (res) => {
      setErrorMsg("");
      setStatusMsg(
        `Built multi-video graph from ${res.videos_processed} video(s): ${res.nodes_created_or_updated} concepts & ${res.edges_created} links.`
      );
      queryClient.invalidateQueries({ queryKey: ["knowledge-graph"] });
    },
    onError: (err) => {
      setStatusMsg("");
      setErrorMsg(err instanceof ApiError ? err.message : "Multi-video extraction failed.");
    },
  });

  const busy = extractOneMutation.isPending || extractAllMutation.isPending;

  const flowNodes: Node[] = useMemo(() => {
    const items = [...(graph?.nodes || [])].sort(
      (a, b) => (b.importance || 0) - (a.importance || 0)
    );
    const cols = Math.max(3, Math.ceil(Math.sqrt(items.length)));
    return items.map((n, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const isSelected = selectedConcept?.id === n.id;
      const isCore = n.category === "core";
      const multiVideo = (n.source_video_ids?.length || 0) > 1;
      return {
        id: n.id,
        position: { x: col * 270 + (row % 2) * 50, y: row * 155 },
        data: {
          label: (
            <div className="text-center leading-tight">
              <div className="font-medium text-[12.5px]">{n.name}</div>
              <div
                className={`mt-1 font-mono text-[9.5px] uppercase tracking-wider ${
                  isSelected
                    ? "text-forest"
                    : isCore
                    ? "text-lime-accent/90"
                    : "text-muted"
                }`}
              >
                {n.category}
                {multiVideo ? ` · ${n.source_video_ids.length} videos` : ""}
              </div>
            </div>
          ),
        },
        style: {
          background: isSelected
            ? "#2EE59D"
            : isCore
            ? "#1A2922"
            : "#161C26",
          color: isSelected ? "#06140E" : "#F1F5F9",
          border: isSelected
            ? "2px solid #6EF2BC"
            : multiVideo
            ? "2px solid #2EE59D"
            : "1px solid #2B394C",
          borderRadius: "12px",
          padding: "10px 14px",
          minWidth: "170px",
          boxShadow: isSelected
            ? "0 0 24px -6px rgba(46,229,157,0.5)"
            : "0 4px 12px rgba(0,0,0,0.4)",
        },
      };
    });
  }, [graph?.nodes, selectedConcept]);

  const flowEdges: Edge[] = useMemo(
    () =>
      (graph?.edges || []).map((e) => ({
        id: e.id,
        source: e.source_concept_id,
        target: e.target_concept_id,
        label: e.relation_type.replace(/_/g, " "),
        type: "smoothstep",
        animated: false,
        markerEnd: { type: MarkerType.ArrowClosed, color: "#2EE59D" },
        style: { stroke: "#3B526B", strokeWidth: 1.5 },
        labelStyle: { fontSize: 10, fill: "#9FB0C3", fontWeight: 500 },
        labelBgStyle: { fill: "#12171F", fillOpacity: 0.92 },
      })),
    [graph?.edges]
  );

  return (
    <AppShell
      title="Explore Knowledge Graph"
      subtitle="Map concepts, prerequisites, and cross-video connections."
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-hairline bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedVideoId}
              onChange={(e) => setSelectedVideoId(e.target.value)}
              className="rounded-lg border border-hairline bg-canvas px-3 py-2 text-xs focus:border-forest focus:outline-none min-w-[230px]"
            >
              <option value="">All videos (combined multi-video graph)</option>
              {completedVideos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>

            <PrimaryButton
              onClick={() => {
                const target = selectedVideoId || completedVideos[0]?.id;
                if (target) extractOneMutation.mutate(target);
              }}
              disabled={completedVideos.length === 0 || busy}
              className="!text-xs !py-2"
            >
              {extractOneMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {selectedVideoId ? "Extract video" : "Extract latest"}
            </PrimaryButton>

            {completedVideos.length > 1 && (
              <SecondaryButton
                onClick={() => extractAllMutation.mutate()}
                disabled={busy}
                className="!text-xs !py-2"
              >
                {extractAllMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Layers className="h-3.5 w-3.5" />
                )}
                Build multi-video graph ({completedVideos.length})
              </SecondaryButton>
            )}
          </div>
          <span className="font-mono text-[11px] text-muted">
            {graph?.nodes.length ?? 0} concepts · {graph?.edges.length ?? 0} links
          </span>
        </div>

        {statusMsg && (
          <div className="rounded-lg border border-forest/20 bg-lime-accent/30 px-4 py-2 text-xs font-medium text-forest">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        {isLoading ? (
          <LoadingState label="Building knowledge graph..." />
        ) : (graph?.nodes.length ?? 0) === 0 ? (
          <EmptyState
            icon={<Compass className="h-5 w-5" />}
            title="No concepts mapped yet"
            description="Click Extract Video (or Build Multi-Video Graph when you have 2+ videos) to generate an interactive concept map."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 h-[600px] rounded-2xl border border-hairline bg-surface overflow-hidden">
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                fitView
                fitViewOptions={{ padding: 0.25 }}
                onNodeClick={(_, node) => {
                  const found = graph?.nodes.find((c) => c.id === node.id) || null;
                  setSelectedConcept(found);
                }}
              >
                <Background color="#1F2733" gap={26} />
                <Controls />
                <MiniMap />
              </ReactFlow>
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-hairline bg-surface p-6 max-h-[600px] overflow-y-auto">
              {selectedConcept ? (
                <div className="space-y-4">
                  <div>
                    <SectionLabel>{selectedConcept.category}</SectionLabel>
                    <h3 className="mt-1 font-serif text-3xl text-ink leading-tight">
                      {selectedConcept.name}
                    </h3>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-mono uppercase tracking-wider text-muted mb-1">
                      Overview
                    </p>
                    <p className="text-sm leading-relaxed text-ink">
                      {selectedConcept.simple_explanation}
                    </p>
                  </div>
                  {selectedConcept.detailed_explanation && (
                    <div>
                      <p className="text-[10.5px] font-mono uppercase tracking-wider text-muted mb-1">
                        Details
                      </p>
                      <p className="text-xs leading-relaxed text-muted">
                        {selectedConcept.detailed_explanation}
                      </p>
                    </div>
                  )}
                  {selectedConcept.timestamps?.length > 0 && (
                    <div>
                      <p className="text-[10.5px] font-mono uppercase tracking-wider text-muted mb-2">
                        Appearances ({selectedConcept.timestamps.length})
                      </p>
                      <div className="space-y-1.5">
                        {selectedConcept.timestamps.map((ts, i) => (
                          <Link
                            key={i}
                            href={`/watch?v=${ts.video_id}`}
                            className="flex items-center justify-between rounded-lg border border-hairline px-3 py-2 text-xs hover:bg-surface-muted transition"
                          >
                            <span className="truncate pr-2">{ts.video_title}</span>
                            <span className="font-mono text-forest shrink-0">
                              {formatTime(ts.seconds)}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {selectedConcept.practice_questions?.length > 0 && (
                    <div>
                      <p className="text-[10.5px] font-mono uppercase tracking-wider text-muted mb-1.5">
                        Check Your Understanding
                      </p>
                      <ul className="space-y-1.5 text-xs text-ink/85 list-disc pl-4">
                        {selectedConcept.practice_questions.map((pq, i) => (
                          <li key={i}>{pq}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center py-16">
                  <GitBranch className="h-6 w-6 text-forest mb-3" />
                  <p className="font-serif text-xl text-ink">Inspect any concept</p>
                  <p className="mt-1.5 text-xs text-muted max-w-xs">
                    Click a node to view its explanation, cross-video appearances, and practice questions.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
