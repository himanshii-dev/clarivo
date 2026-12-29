"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Headphones,
  Layers,
  Loader2,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  EmptyState,
  PrimaryButton,
  SectionLabel,
  StatusPill,
} from "@/components/shared/EditorialUI";
import { api, ApiError } from "@/services/api";
import type { Flashcard, QuizSession, Video } from "@/types";

export default function LearningStudioPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"quiz" | "flashcards" | "notes" | "explain" | "podcast">("quiz");
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [activeQuiz, setActiveQuiz] = useState<QuizSession | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flippedId, setFlippedId] = useState<string | null>(null);
  const [noteType, setNoteType] = useState("structured");
  const [generatedNote, setGeneratedNote] = useState<{ title: string; content: string } | null>(null);
  const [conceptInput, setConceptInput] = useState("");
  const [explainMode, setExplainMode] = useState("beginner");
  const [explanation, setExplanation] = useState("");
  const [podcast, setPodcast] = useState<{
    title: string;
    script: Array<{ speaker: string; text: string }>;
    key_takeaways: string[];
    tts_status_message: string;
  } | null>(null);
  const [error, setError] = useState("");

  const { data: videos = [] } = useQuery({
    queryKey: ["videos"],
    queryFn: () => api.get<Video[]>("/videos"),
  });
  const completed = videos.filter((v) => v.status === "completed");
  const targetVideoId = selectedVideoId || completed[0]?.id || "";

  const { data: flashcards = [] } = useQuery({
    queryKey: ["flashcards"],
    queryFn: () => api.get<Flashcard[]>("/learning/flashcards"),
  });

  const quizMutation = useMutation({
    mutationFn: () =>
      api.post<QuizSession>("/learning/quiz", {
        video_id: targetVideoId,
        difficulty,
        num_questions: 5,
      }),
    onSuccess: (res) => {
      setError("");
      setActiveQuiz(res);
      setAnswers({});
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Quiz generation failed."),
  });

  const submitQuizMutation = useMutation({
    mutationFn: () =>
      api.post<QuizSession>(`/learning/quiz/${activeQuiz?.id}/submit`, {
        answers,
      }),
    onSuccess: (res) => {
      setActiveQuiz(res);
      queryClient.invalidateQueries({ queryKey: ["dashboard-analytics"] });
    },
  });

  const flashcardsMutation = useMutation({
    mutationFn: () =>
      api.post<Flashcard[]>("/learning/flashcards", {
        video_id: targetVideoId,
        count: 6,
      }),
    onSuccess: () => {
      setError("");
      queryClient.invalidateQueries({ queryKey: ["flashcards"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Flashcard generation failed."),
  });

  const reviewCard = async (id: string, rating: "again" | "difficult" | "good" | "known") => {
    await api.post(`/learning/flashcards/${id}/review`, { rating });
    setFlippedId(null);
    queryClient.invalidateQueries({ queryKey: ["flashcards"] });
  };

  const notesMutation = useMutation({
    mutationFn: () =>
      api.post<{ title: string; content: string }>("/learning/notes", {
        video_id: targetVideoId,
        note_type: noteType,
      }),
    onSuccess: (res) => {
      setError("");
      setGeneratedNote(res);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Notes generation failed."),
  });

  const explainMutation = useMutation({
    mutationFn: () =>
      api.post<{ explanation: string }>("/learning/explain", {
        video_id: targetVideoId || undefined,
        concept: conceptInput.trim(),
        mode: explainMode,
      }),
    onSuccess: (res) => {
      setError("");
      setExplanation(res.explanation);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Explanation failed."),
  });

  const podcastMutation = useMutation({
    mutationFn: () =>
      api.post<{
        title: string;
        script: Array<{ speaker: string; text: string }>;
        key_takeaways: string[];
        tts_status_message: string;
      }>("/podcasts/generate", {
        video_ids: [targetVideoId],
        duration_style: "concise",
      }),
    onSuccess: (res) => {
      setError("");
      setPodcast(res);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Podcast script failed."),
  });

  return (
    <AppShell
      title="Learning Studio"
      subtitle="Quizzes, SM-2 spaced-repetition flashcards, smart notes, explanations, and podcast scripts."
    >
      <div className="space-y-6">
        {/* Source Selector + Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex flex-wrap rounded-lg border border-hairline bg-surface p-1 gap-1">
            {[
              { id: "quiz", label: "Quizzes", icon: CheckCircle2 },
              { id: "flashcards", label: "Flashcards", icon: Layers },
              { id: "notes", label: "Smart Notes", icon: BookOpen },
              { id: "explain", label: "Explain Mode", icon: Sparkles },
              { id: "podcast", label: "AI Podcast", icon: Headphones },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    tab === item.id ? "bg-obsidian text-canvas" : "text-muted hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <select
            value={targetVideoId}
            onChange={(e) => setSelectedVideoId(e.target.value)}
            className="rounded-lg border border-hairline bg-surface px-3 py-2 text-xs min-w-[230px]"
          >
            {completed.length === 0 && <option value="">No processed videos yet</option>}
            {completed.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* QUIZ TAB */}
        {tab === "quiz" && (
          <div className="space-y-5">
            <div className="rounded-xl border border-hairline bg-surface p-5 flex flex-wrap items-center gap-3">
              {(["easy", "medium", "hard"] as const).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setDifficulty(lvl)}
                  className={`rounded-full border px-3 py-1 text-xs capitalize ${
                    difficulty === lvl
                      ? "border-ink bg-ink text-canvas"
                      : "border-hairline bg-canvas text-muted"
                  }`}
                >
                  {lvl}
                </button>
              ))}
              <PrimaryButton
                onClick={() => quizMutation.mutate()}
                disabled={!targetVideoId || quizMutation.isPending}
                className="ml-auto !text-xs"
              >
                {quizMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <GraduationCap className="h-3.5 w-3.5" />
                )}
                Generate MCQ Quiz
              </PrimaryButton>
            </div>

            {activeQuiz ? (
              <div className="rounded-xl border border-hairline bg-surface p-6 space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-2xl text-ink">{activeQuiz.title}</h3>
                  {activeQuiz.score_percent != null && (
                    <span className="rounded-full bg-lime-accent px-3 py-1 font-mono text-xs font-semibold text-forest">
                      Score: {activeQuiz.score_percent}%
                    </span>
                  )}
                </div>

                {activeQuiz.questions.map((q, idx) => (
                  <div key={q.id} className="rounded-lg border border-hairline p-4 space-y-3">
                    <p className="text-sm font-medium text-ink">
                      {idx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oi) => {
                        const selected = answers[q.id] === oi || q.user_selected_index === oi;
                        const revealed = activeQuiz.completed_at != null;
                        const isRight = oi === q.correct_index;
                        let cls = "border-hairline bg-canvas hover:border-forest/40";
                        if (revealed) {
                          if (isRight) cls = "border-forest bg-lime-accent/35 text-ink";
                          else if (selected && !isRight) cls = "border-red-300 bg-red-50 text-red-800";
                        } else if (selected) {
                          cls = "border-ink bg-obsidian text-canvas";
                        }
                        return (
                          <button
                            key={oi}
                            disabled={revealed}
                            onClick={() => setAnswers((p) => ({ ...p, [q.id]: oi }))}
                            className={`rounded-lg border px-3 py-2 text-left text-xs transition ${cls}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {activeQuiz.completed_at && (
                      <p className="text-xs text-muted border-t border-hairline pt-2">
                        <strong className="text-forest">Explanation:</strong> {q.explanation}
                      </p>
                    )}
                  </div>
                ))}

                {!activeQuiz.completed_at && (
                  <PrimaryButton
                    onClick={() => submitQuizMutation.mutate()}
                    disabled={Object.keys(answers).length === 0 || submitQuizMutation.isPending}
                  >
                    Submit &amp; Score Quiz
                  </PrimaryButton>
                )}
              </div>
            ) : (
              <EmptyState
                icon={<GraduationCap className="h-5 w-5" />}
                title="Generate an adaptive quiz"
                description="Choose a processed video and difficulty level. Missed questions automatically update your weak-topic revision schedule."
              />
            )}
          </div>
        )}

        {/* FLASHCARDS TAB */}
        {tab === "flashcards" && (
          <div className="space-y-5">
            <div className="flex justify-end">
              <PrimaryButton
                onClick={() => flashcardsMutation.mutate()}
                disabled={!targetVideoId || flashcardsMutation.isPending}
                className="!text-xs"
              >
                {flashcardsMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Generate Flashcards
              </PrimaryButton>
            </div>
            {flashcards.length === 0 ? (
              <EmptyState
                icon={<Layers className="h-5 w-5" />}
                title="No flashcards yet"
                description="Generate active-recall flashcards grounded in your videos. Review them with SM-2 spaced repetition."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {flashcards.map((card) => {
                  const flipped = flippedId === card.id;
                  return (
                    <div
                      key={card.id}
                      className="rounded-xl border border-hairline bg-surface p-5 flex flex-col justify-between min-h-[210px]"
                    >
                      <div
                        onClick={() => setFlippedId(flipped ? null : card.id)}
                        className="cursor-pointer flex-1"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                            {card.topic}
                          </span>
                          <StatusPill status={card.status} />
                        </div>
                        <p className="text-sm font-medium text-ink leading-relaxed">
                          {flipped ? card.back : card.front}
                        </p>
                        <p className="mt-3 inline-flex items-center gap-1 text-[10.5px] text-muted">
                          <RotateCw className="h-3 w-3" />
                          Click to flip ({flipped ? "answer" : "question"})
                        </p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-hairline grid grid-cols-4 gap-1.5 text-[10.5px]">
                        {(["again", "difficult", "good", "known"] as const).map((r) => (
                          <button
                            key={r}
                            onClick={() => reviewCard(card.id, r)}
                            className="rounded border border-hairline bg-canvas py-1 capitalize hover:bg-lime-accent/35 hover:border-forest/30 transition"
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SMART NOTES TAB */}
        {tab === "notes" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-hairline bg-surface p-4 flex flex-wrap items-center gap-2">
              {["structured", "topic", "chapter", "technical", "definitions", "formulas"].map(
                (nt) => (
                  <button
                    key={nt}
                    onClick={() => setNoteType(nt)}
                    className={`rounded-full border px-3 py-1 text-xs capitalize ${
                      noteType === nt
                        ? "border-ink bg-ink text-canvas"
                        : "border-hairline bg-canvas text-muted"
                    }`}
                  >
                    {nt}
                  </button>
                )
              )}
              <PrimaryButton
                onClick={() => notesMutation.mutate()}
                disabled={!targetVideoId || notesMutation.isPending}
                className="ml-auto !text-xs"
              >
                {notesMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Generate Notes
              </PrimaryButton>
            </div>
            {generatedNote && (
              <div className="rounded-xl border border-hairline bg-surface p-6 prose-clarivo text-sm">
                <h3 className="font-serif text-2xl mb-3">{generatedNote.title}</h3>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {generatedNote.content}
                </ReactMarkdown>
              </div>
            )}
          </div>
        )}

        {/* EXPLAIN MODE */}
        {tab === "explain" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-hairline bg-surface p-5 space-y-3">
              <SectionLabel>Concept Explanation Engine</SectionLabel>
              <input
                value={conceptInput}
                onChange={(e) => setConceptInput(e.target.value)}
                placeholder="Enter a concept (e.g., Reciprocal Rank Fusion, Attention Mechanism)..."
                className="w-full rounded-lg border border-hairline bg-canvas px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                {["beginner", "analogy", "technical", "step_by_step"].map((m) => (
                  <button
                    key={m}
                    onClick={() => setExplainMode(m)}
                    className={`rounded-full border px-3 py-1 text-xs capitalize ${
                      explainMode === m
                        ? "border-ink bg-ink text-canvas"
                        : "border-hairline bg-canvas text-muted"
                    }`}
                  >
                    {m.replace(/_/g, " ")}
                  </button>
                ))}
                <PrimaryButton
                  onClick={() => explainMutation.mutate()}
                  disabled={conceptInput.trim().length < 2 || explainMutation.isPending}
                  className="ml-auto !text-xs"
                >
                  Explain
                </PrimaryButton>
              </div>
            </div>
            {explanation && (
              <div className="rounded-xl border border-hairline bg-surface p-6 prose-clarivo text-sm">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{explanation}</ReactMarkdown>
              </div>
            )}
          </div>
        )}

        {/* PODCAST TAB */}
        {tab === "podcast" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-hairline bg-surface p-5 flex items-center justify-between gap-4">
              <div>
                <SectionLabel>Two-Speaker Audio Brief</SectionLabel>
                <p className="mt-1 text-xs text-muted">
                  Generates a grounded script (Maya &amp; Devon). Audio synthesis activates when TTS credentials are configured.
                </p>
              </div>
              <PrimaryButton
                onClick={() => podcastMutation.mutate()}
                disabled={!targetVideoId || podcastMutation.isPending}
                className="!text-xs"
              >
                {podcastMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Headphones className="h-3.5 w-3.5" />
                )}
                Generate Script
              </PrimaryButton>
            </div>
            {podcast && (
              <div className="rounded-xl border border-hairline bg-surface p-6 space-y-4">
                <h3 className="font-serif text-3xl text-ink">{podcast.title}</h3>
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800">
                  {podcast.tts_status_message}
                </div>
                <div className="space-y-3">
                  {podcast.script.map((line, i) => (
                    <div key={i} className="rounded-lg border border-hairline bg-canvas p-3 text-sm">
                      <span className="font-mono text-[10.5px] uppercase font-semibold text-forest">
                        {line.speaker}
                      </span>
                      <p className="mt-1 text-ink/90 leading-relaxed">{line.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
