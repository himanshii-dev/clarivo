"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FileText,
  Loader2,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CitationCard } from "@/components/citations/CitationCard";
import {
  EmptyState,
  LoadingState,
  PrimaryButton,
  StatusPill,
} from "@/components/shared/EditorialUI";
import { api, ApiError } from "@/services/api";
import {
  formatTime,
  type ChatMessage,
  type ChatSession,
  type Citation,
  type TranscriptSegment,
  type Video,
} from "@/types";

interface SummaryItem {
  id: string;
  summary_type: string;
  title: string;
  content: string;
  created_at: string;
}

const SUMMARY_TYPES = [
  { id: "quick", label: "Quick" },
  { id: "detailed", label: "Detailed" },
  { id: "chapters", label: "Chapters" },
  { id: "technical", label: "Technical" },
  { id: "beginner", label: "Beginner" },
  { id: "takeaways", label: "Takeaways" },
  { id: "terminology", label: "Terminology" },
  { id: "actionable", label: "Actionable" },
  { id: "concepts", label: "Concepts" },
];

function WatchWorkspace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const videoIdParam = searchParams.get("v");

  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(videoIdParam);
  const [rightTab, setRightTab] = useState<"chat" | "summary">("chat");
  const [transcriptQuery, setTranscriptQuery] = useState("");
  const [selectedSegmentText, setSelectedSegmentText] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [embedSeekTime, setEmbedSeekTime] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [summaryType, setSummaryType] = useState("detailed");
  const [newUrl, setNewUrl] = useState("");
  const [chatError, setChatError] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  const { data: videos = [], isLoading: loadingVideos } = useQuery({
    queryKey: ["videos"],
    queryFn: () => api.get<Video[]>("/videos"),
    refetchInterval: (query) => {
      const list = (query.state.data as Video[] | undefined) || [];
      return list.some((v) => v.status !== "completed" && v.status !== "failed")
        ? 2500
        : false;
    },
  });

  useEffect(() => {
    if (videoIdParam) {
      setSelectedVideoId(videoIdParam);
    } else if (!selectedVideoId && videos.length > 0) {
      setSelectedVideoId(videos[0].id);
    }
  }, [videoIdParam, videos, selectedVideoId]);

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === selectedVideoId) ?? null,
    [videos, selectedVideoId]
  );

  const { data: transcript = [] } = useQuery({
    queryKey: ["transcript", selectedVideoId],
    queryFn: () =>
      api.get<TranscriptSegment[]>(`/videos/${selectedVideoId}/transcript`),
    enabled: Boolean(selectedVideoId && activeVideo?.status === "completed"),
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ["chat-sessions", selectedVideoId],
    queryFn: () =>
      api.get<ChatSession[]>(`/chat/sessions?video_id=${selectedVideoId}`),
    enabled: Boolean(selectedVideoId),
  });

  useEffect(() => {
    if (sessions.length > 0 && !sessionId) {
      setSessionId(sessions[0].id);
      setMessages(sessions[0].messages || []);
    }
  }, [sessions, sessionId]);

  const { data: summaries = [], refetch: refetchSummaries } = useQuery({
    queryKey: ["summaries", selectedVideoId],
    queryFn: () => api.get<SummaryItem[]>(`/videos/${selectedVideoId}/summary`),
    enabled: Boolean(selectedVideoId),
  });

  const activeSummary = useMemo(
    () => summaries.find((s) => s.summary_type === summaryType) ?? summaries[0] ?? null,
    [summaries, summaryType]
  );

  const filteredTranscript = useMemo(() => {
    if (!transcriptQuery.trim()) return transcript;
    const q = transcriptQuery.toLowerCase();
    return transcript.filter((s) => s.text.toLowerCase().includes(q));
  }, [transcript, transcriptQuery]);

  const ingestMutation = useMutation({
    mutationFn: (url: string) => api.post<Video>("/videos/process", { url }),
    onSuccess: (v) => {
      setNewUrl("");
      setSelectedVideoId(v.id);
      setSessionId(null);
      setMessages([]);
      queryClient.invalidateQueries({ queryKey: ["videos"] });
      router.replace(`/watch?v=${v.id}`);
    },
  });

  const askMutation = useMutation({
    mutationFn: (qText: string) =>
      api.post<{
        session_id: string;
        message: ChatMessage;
        citations: Citation[];
        follow_ups: string[];
      }>("/chat/ask", {
        question: qText,
        video_id: selectedVideoId,
        session_id: sessionId,
        current_timestamp: currentTime > 0 ? currentTime : undefined,
        selected_text: selectedSegmentText || undefined,
        mode: "live",
      }),
    onSuccess: (res) => {
      setChatError("");
      setSessionId(res.session_id);
      setMessages((prev) => [...prev, res.message]);
      setSelectedSegmentText("");
      queryClient.invalidateQueries({ queryKey: ["chat-sessions", selectedVideoId] });
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    },
    onError: (err) => {
      setChatError(err instanceof ApiError ? err.message : "Failed to generate answer.");
    },
  });

  const summarizeMutation = useMutation({
    mutationFn: (type: string) =>
      api.post<SummaryItem>(`/videos/${selectedVideoId}/summarize`, {
        summary_type: type,
        force_regenerate: true,
      }),
    onSuccess: () => {
      refetchSummaries();
      setStatusNote("Summary saved.");
      setTimeout(() => setStatusNote(""), 2500);
    },
    onError: (err) => {
      setStatusNote(err instanceof ApiError ? err.message : "Summary failed.");
    },
  });

  const handleSeek = (seconds: number) => {
    setCurrentTime(seconds);
    setEmbedSeekTime(Math.floor(seconds));
    if (selectedVideoId) {
      api
        .patch(`/videos/${selectedVideoId}`, { last_playback_seconds: seconds })
        .catch(() => {});
    }
  };

  const handleSendQuestion = (e: React.FormEvent, override?: string) => {
    e.preventDefault();
    const text = (override ?? question).trim();
    if (!text || !selectedVideoId) return;
    setChatError("");
    const optimisticUserMsg: ChatMessage = {
      id: `local-${Date.now()}`,
      session_id: sessionId || "new",
      role: "user",
      content: text,
      citations: [],
      follow_ups: [],
      metadata_json: {},
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    if (!override) setQuestion("");
    askMutation.mutate(text);
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const saveAnswer = async (msg: ChatMessage, idx: number) => {
    const prevQ = messages[idx - 1]?.content || "Question";
    await api.post("/saved/answers", {
      video_id: selectedVideoId,
      question: prevQ,
      answer: msg.content,
      citations: msg.citations,
      tags: ["watch-and-ask"],
    });
    setStatusNote("Saved to Knowledge Library.");
    setTimeout(() => setStatusNote(""), 2500);
  };

  const exportSummary = () => {
    if (!activeSummary) return;
    const blob = new Blob([activeSummary.content], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeSummary.summary_type}_summary.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const iframeSrc = activeVideo
    ? `https://www.youtube.com/embed/${activeVideo.youtube_video_id}?rel=0${
        embedSeekTime !== null ? `&start=${embedSeekTime}&autoplay=1` : ""
      }`
    : "";

  return (
    <AppShell
      title="Watch & Ask"
      subtitle="Cinema player, live transcript, and a spacious AI research assistant."
      actions={
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newUrl.trim()) ingestMutation.mutate(newUrl.trim());
          }}
          className="hidden sm:flex items-center gap-2"
        >
          <input
            type="url"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="Paste YouTube URL..."
            className="w-60 rounded-xl border border-hairline bg-surface px-3 py-1.5 text-xs focus:border-[#2EE59D]/60 focus:outline-none transition"
          />
          <PrimaryButton
            type="submit"
            disabled={ingestMutation.isPending}
            className="!px-3.5 !py-1.5 !text-xs"
          >
            {ingestMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add
          </PrimaryButton>
        </form>
      }
    >
      {loadingVideos ? (
        <LoadingState label="Loading workspace..." />
      ) : videos.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-5 w-5" />}
          title="Add your first YouTube video"
          description="Paste a YouTube link in the top right bar (or on the Dashboard) to launch synchronized transcript viewing and AI Q&A."
        />
      ) : (
        <div className="space-y-4">
          {/* Sleek Video Switcher */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {videos.map((v) => {
              const isSelected = v.id === selectedVideoId;
              return (
                <button
                  key={v.id}
                  onClick={() => {
                    setSelectedVideoId(v.id);
                    setSessionId(null);
                    setMessages([]);
                    setExpandedSources({});
                    setEmbedSeekTime(null);
                    setCurrentTime(0);
                    router.replace(`/watch?v=${v.id}`);
                  }}
                  className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs shrink-0 transition ${
                    isSelected
                      ? "border-[#2EE59D]/50 bg-[#2EE59D]/15 text-[#F8FAFC]"
                      : "border-hairline bg-surface text-muted hover:border-[#2EE59D]/30 hover:text-ink"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isSelected ? "bg-[#2EE59D]" : "bg-muted/50"
                    }`}
                  />
                  <span className="max-w-[230px] truncate font-medium">
                    {v.title}
                  </span>
                  {v.status !== "completed" && <StatusPill status={v.status} />}
                </button>
              );
            })}
          </div>

          {activeVideo && activeVideo.status !== "completed" && (
            <div className="rounded-2xl border border-amber-400/25 bg-amber-400/10 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-amber-200">
                  {activeVideo.status === "failed"
                    ? "Processing failed"
                    : `${activeVideo.status_message} (${activeVideo.progress_percent}%)`}
                </p>
                {activeVideo.error_message && (
                  <p className="mt-0.5 text-xs text-red-300">
                    {activeVideo.error_message}
                  </p>
                )}
              </div>
              {activeVideo.status === "failed" && (
                <PrimaryButton
                  onClick={() => ingestMutation.mutate(activeVideo.source_url)}
                  className="!text-xs !py-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry Ingestion
                </PrimaryButton>
              )}
            </div>
          )}

          {/* SPACIOUS 2-COLUMN SPLIT: Media+Transcript (5/12) | Star Chatbot Studio (7/12) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            {/* LEFT COLUMN: Video Player stacked over Scrollable Transcript */}
            <div className="xl:col-span-5 flex flex-col gap-4 xl:h-[calc(100vh-176px)]">
              {/* Video Player */}
              <div className="rounded-2xl border border-hairline bg-obsidian overflow-hidden shadow-editorial shrink-0">
                <div className="aspect-video w-full">
                  {activeVideo && (
                    <iframe
                      key={`${activeVideo.youtube_video_id}-${embedSeekTime ?? "init"}`}
                      src={iframeSrc}
                      title={activeVideo.title}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  )}
                </div>
                {activeVideo && (
                  <div className="px-4 py-3 flex items-center justify-between gap-3 border-t border-hairline bg-surface">
                    <div className="min-w-0">
                      <h2 className="text-sm font-medium text-ink truncate">
                        {activeVideo.title}
                      </h2>
                      <p className="text-[11px] text-muted truncate mt-0.5">
                        {activeVideo.channel_name} ·{" "}
                        <span className="font-mono text-[#2EE59D]">
                          {formatTime(currentTime)}
                        </span>{" "}
                        · {activeVideo.chunk_count} chunks
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        api.delete(`/videos/${activeVideo.id}`).then(() => {
                          queryClient.invalidateQueries({ queryKey: ["videos"] });
                          setSelectedVideoId(null);
                        });
                      }}
                      className="rounded-lg p-1.5 text-muted hover:bg-red-500/15 hover:text-red-300 transition shrink-0"
                      title="Delete video"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Transcript Panel */}
              <div className="flex-1 min-h-[260px] rounded-2xl border border-hairline bg-surface flex flex-col overflow-hidden shadow-editorial">
                <div className="px-4 py-2.5 border-b border-hairline flex items-center justify-between gap-3 bg-surface-elevated">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted shrink-0">
                    Transcript ({filteredTranscript.length})
                  </span>
                  <div className="flex-1 max-w-[240px] flex items-center gap-2 rounded-lg border border-hairline bg-canvas px-2.5 py-1 focus-within:border-[#2EE59D]/50 transition">
                    <Search className="h-3 w-3 text-muted shrink-0" />
                    <input
                      value={transcriptQuery}
                      onChange={(e) => setTranscriptQuery(e.target.value)}
                      placeholder="Filter lines..."
                      className="bg-transparent text-xs w-full focus:outline-none placeholder:text-muted/70"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
                  {filteredTranscript.length === 0 ? (
                    <p className="p-6 text-xs text-muted text-center">
                      {activeVideo?.status === "completed"
                        ? "No matching transcript lines."
                        : "Transcript appears once processing completes."}
                    </p>
                  ) : (
                    filteredTranscript.map((seg) => {
                      const isActive =
                        currentTime >= seg.start_time &&
                        currentTime <= seg.end_time + 2;
                      return (
                        <div
                          key={seg.id}
                          className={`group rounded-xl px-3 py-2 text-xs transition border-l-2 ${
                            isActive
                              ? "border-[#2EE59D] bg-[#2EE59D]/10 text-ink"
                              : "border-transparent hover:bg-surface-muted/70 text-ink/85"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <button
                              onClick={() => handleSeek(seg.start_time)}
                              className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-[#2EE59D] hover:underline"
                            >
                              <Clock className="h-2.5 w-2.5" />
                              {formatTime(seg.start_time)}
                            </button>
                            <button
                              onClick={() => {
                                setSelectedSegmentText(seg.text);
                                setCurrentTime(seg.start_time);
                                setRightTab("chat");
                                setQuestion("Explain this excerpt clearly.");
                              }}
                              className="opacity-0 group-hover:opacity-100 rounded-md bg-[#2EE59D] px-2 py-0.5 text-[10px] font-semibold text-[#06140E] transition"
                            >
                              Ask
                            </button>
                          </div>
                          <p className="leading-relaxed">{seg.text}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: SPACIOUS AI CHATBOT & SUMMARY STUDIO (7/12 width!) */}
            <div className="xl:col-span-7 rounded-2xl border border-hairline bg-surface flex flex-col xl:h-[calc(100vh-176px)] min-h-[600px] overflow-hidden shadow-lift">
              {/* Top Mode Bar */}
              <div className="flex items-center justify-between border-b border-hairline px-5 py-3 bg-surface-elevated">
                <div className="inline-flex rounded-xl border border-hairline bg-canvas p-1 gap-1">
                  <button
                    onClick={() => setRightTab("chat")}
                    className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${
                      rightTab === "chat"
                        ? "bg-forest text-white font-semibold shadow-glow"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <MessageSquare className="inline h-3.5 w-3.5 mr-1.5" />
                    AI Assistant
                  </button>
                  <button
                    onClick={() => setRightTab("summary")}
                    className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${
                      rightTab === "summary"
                        ? "bg-forest text-white font-semibold shadow-glow"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <FileText className="inline h-3.5 w-3.5 mr-1.5" />
                    Summaries
                  </button>
                </div>

                {rightTab === "chat" && messages.length > 0 && (
                  <button
                    onClick={() => {
                      setSessionId(null);
                      setMessages([]);
                      setExpandedSources({});
                    }}
                    className="rounded-lg border border-hairline px-3 py-1.5 text-[11px] font-medium text-muted hover:border-[#2EE59D]/40 hover:text-ink transition"
                  >
                    + New chat
                  </button>
                )}
              </div>

              {statusNote && (
                <div className="border-b border-hairline bg-[#2EE59D]/12 px-5 py-2 text-xs font-medium text-[#6EF2BC]">
                  {statusNote}
                </div>
              )}

              {rightTab === "chat" ? (
                <>
                  {/* Spacious Message Feed */}
                  <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
                    {messages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto py-8 space-y-6">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#2EE59D]/30 bg-[#2EE59D]/10 text-[#2EE59D] shadow-glow">
                          <Sparkles className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="font-serif text-3xl text-ink">
                            What would you like to understand?
                          </h3>
                          <p className="mt-2 text-sm text-muted leading-relaxed">
                            Ask any question about this video, click <strong>Ask</strong> on a transcript timestamp, or start with a quick prompt below.
                          </p>
                        </div>
                        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                          {[
                            "Summarize the core thesis in 3 clear bullets.",
                            "Explain the main technical idea simply.",
                            "Give me a real-world analogy for this topic.",
                            "List the key terms introduced in this video.",
                          ].map((prompt) => (
                            <button
                              key={prompt}
                              onClick={(e) => handleSendQuestion(e, prompt)}
                              disabled={activeVideo?.status !== "completed"}
                              className="rounded-xl border border-hairline bg-surface-elevated px-4 py-3 text-xs text-ink/90 hover:border-[#2EE59D]/45 hover:bg-surface-muted transition disabled:opacity-45"
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      messages.map((m, idx) => {
                        const isSourcesOpen = Boolean(expandedSources[m.id]);
                        const citationCount = m.citations?.length || 0;
                        return (
                          <div
                            key={m.id}
                            className={
                              m.role === "user"
                                ? "flex justify-end"
                                : "flex flex-col items-start max-w-[92%]"
                            }
                          >
                            {m.role === "user" ? (
                              <div className="max-w-[78%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#2EE59D]/20 to-[#0EA5E9]/15 border border-[#2EE59D]/25 px-4 py-3 text-[13.5px] leading-relaxed text-[#F8FAFC]">
                                {m.content}
                              </div>
                            ) : (
                              <div className="w-full space-y-2.5">
                                <div className="prose-clarivo text-[14.5px] leading-relaxed">
                                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                    {m.content}
                                  </ReactMarkdown>
                                </div>

                                {/* Action Row — Sources hidden by default */}
                                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted">
                                  <button
                                    onClick={() => handleCopy(m.id, m.content)}
                                    className="inline-flex items-center gap-1 hover:text-ink transition"
                                  >
                                    {copiedId === m.id ? (
                                      <Check className="h-3 w-3 text-forest" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                    {copiedId === m.id ? "Copied" : "Copy"}
                                  </button>
                                  <button
                                    onClick={() => saveAnswer(m, idx)}
                                    className="inline-flex items-center gap-1 hover:text-forest transition"
                                  >
                                    <BookmarkPlus className="h-3 w-3" />
                                    Save
                                  </button>
                                  {citationCount > 0 && (
                                    <button
                                      onClick={() =>
                                        setExpandedSources((prev) => ({
                                          ...prev,
                                          [m.id]: !prev[m.id],
                                        }))
                                      }
                                      className="inline-flex items-center gap-1 rounded-full border border-hairline bg-surface-elevated px-2.5 py-0.5 text-[10.5px] font-medium text-muted hover:text-forest hover:border-forest/40 transition"
                                    >
                                      Sources ({citationCount})
                                      {isSourcesOpen ? (
                                        <ChevronUp className="h-3 w-3" />
                                      ) : (
                                        <ChevronDown className="h-3 w-3" />
                                      )}
                                    </button>
                                  )}
                                </div>

                                {isSourcesOpen && citationCount > 0 && (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2">
                                    {m.citations.slice(0, 4).map((c) => (
                                      <CitationCard
                                        key={c.chunk_id}
                                        citation={c}
                                        onSeek={handleSeek}
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}

                    {askMutation.isPending && (
                      <div className="flex items-center gap-2.5 text-xs text-muted py-1">
                        <Loader2 className="h-4 w-4 animate-spin text-[#2EE59D]" />
                        <span>Analyzing video context...</span>
                      </div>
                    )}
                    {chatError && (
                      <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                        {chatError}
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Floating Composer Bar */}
                  <form
                    onSubmit={handleSendQuestion}
                    className="border-t border-hairline bg-surface-elevated p-4 space-y-2.5"
                  >
                    {selectedSegmentText && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#2EE59D]/25 bg-[#2EE59D]/10 px-3.5 py-2 text-xs text-[#6EF2BC]">
                        <span className="truncate font-medium">
                          @{formatTime(currentTime)} · &ldquo;{selectedSegmentText}&rdquo;
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedSegmentText("")}
                          className="font-bold hover:text-white"
                        >
                          ×
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-3 rounded-2xl border border-hairline bg-canvas px-4 py-2 focus-within:border-forest/60 focus-within:shadow-glow transition">
                      <input
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        placeholder="Ask anything about this video..."
                        disabled={
                          activeVideo?.status !== "completed" ||
                          askMutation.isPending
                        }
                        className="flex-1 bg-transparent py-1.5 text-sm text-ink placeholder:text-muted focus:outline-none disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={
                          !question.trim() ||
                          activeVideo?.status !== "completed" ||
                          askMutation.isPending
                        }
                        className="rounded-xl bg-forest px-3.5 py-2 text-white font-semibold hover:opacity-90 transition disabled:opacity-35 inline-flex items-center gap-1.5 text-xs shadow-glow"
                        aria-label="Send question"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Ask
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={summaryType}
                      onChange={(e) => setSummaryType(e.target.value)}
                      className="flex-1 min-w-[200px] rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-xs font-medium focus:border-[#2EE59D]/60 focus:outline-none"
                    >
                      {SUMMARY_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label} Summary
                        </option>
                      ))}
                    </select>
                    <PrimaryButton
                      onClick={() => summarizeMutation.mutate(summaryType)}
                      disabled={
                        activeVideo?.status !== "completed" ||
                        summarizeMutation.isPending
                      }
                      className="!text-xs !py-2.5 !px-4 shrink-0"
                    >
                      {summarizeMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Generate Summary
                    </PrimaryButton>
                  </div>

                  {activeSummary ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-[11px] text-muted border-b border-hairline pb-2.5">
                        <span className="font-mono uppercase tracking-wider text-[#2EE59D]">
                          {activeSummary.summary_type} summary
                        </span>
                        <button
                          onClick={exportSummary}
                          className="inline-flex items-center gap-1 hover:text-ink transition"
                        >
                          <Download className="h-3.5 w-3.5" /> Export Markdown
                        </button>
                      </div>
                      <div className="prose-clarivo text-[14px] leading-relaxed">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {activeSummary.content}
                        </ReactMarkdown>
                      </div>
                    </div>
                  ) : (
                    <div className="py-16 text-center space-y-2">
                      <FileText className="h-6 w-6 text-[#2EE59D] mx-auto" />
                      <p className="font-serif text-2xl text-ink">
                        No summary yet
                      </p>
                      <p className="text-xs text-muted">
                        Choose a summary style above and click Generate Summary.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function WatchPage() {
  return (
    <Suspense fallback={<LoadingState label="Opening Watch & Ask..." />}>
      <WatchWorkspace />
    </Suspense>
  );
}
