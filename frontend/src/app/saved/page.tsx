"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookmarkCheck, Download, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState, LoadingState, SectionLabel } from "@/components/shared/EditorialUI";
import { api } from "@/services/api";

interface SavedOverview {
  summaries: Array<{ id: string; video_id: string; title: string; summary_type: string; content: string; created_at: string }>;
  notes: Array<{ id: string; video_id?: string; title: string; content: string; note_type: string; created_at: string }>;
  answers: Array<{ id: string; video_id?: string; question: string; answer: string; created_at: string }>;
}

export default function SavedKnowledgePage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"summaries" | "notes" | "answers">("summaries");

  const { data, isLoading } = useQuery({
    queryKey: ["saved-knowledge"],
    queryFn: () => api.get<SavedOverview>("/saved/overview"),
  });

  const exportMarkdown = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename.replace(/[^a-z0-9-_]+/gi, "_").toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      title="Saved Knowledge"
      subtitle="Your curated archive of summaries, study notes, and verified answers."
    >
      <div className="space-y-6">
        <div className="inline-flex rounded-lg border border-hairline bg-surface p-1 gap-1">
          {[
            { id: "summaries", label: `Summaries (${data?.summaries.length ?? 0})` },
            { id: "notes", label: `Notes (${data?.notes.length ?? 0})` },
            { id: "answers", label: `Saved Answers (${data?.answers.length ?? 0})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
                tab === t.id ? "bg-obsidian text-canvas" : "text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <LoadingState label="Loading saved knowledge..." />
        ) : tab === "summaries" ? (
          data?.summaries.length ? (
            <div className="space-y-4">
              {data.summaries.map((s) => (
                <div key={s.id} className="rounded-xl border border-hairline bg-surface p-6 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <SectionLabel>{s.summary_type}</SectionLabel>
                      <h3 className="mt-1 font-serif text-2xl text-ink">{s.title}</h3>
                    </div>
                    <button
                      onClick={() => exportMarkdown(s.title, s.content)}
                      className="inline-flex items-center gap-1 rounded-lg border border-hairline px-3 py-1.5 text-xs hover:bg-surface-muted"
                    >
                      <Download className="h-3.5 w-3.5" /> Export MD
                    </button>
                  </div>
                  <div className="prose-clarivo text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{s.content}</ReactMarkdown>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<BookmarkCheck className="h-5 w-5" />}
              title="No saved summaries yet"
              description="Generate a summary inside Watch & Ask and it will automatically appear here."
            />
          )
        ) : tab === "notes" ? (
          data?.notes.length ? (
            <div className="space-y-4">
              {data.notes.map((n) => (
                <div key={n.id} className="rounded-xl border border-hairline bg-surface p-6 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <SectionLabel>{n.note_type}</SectionLabel>
                      <h3 className="mt-1 font-serif text-2xl text-ink">{n.title}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => exportMarkdown(n.title, n.content)}
                        className="inline-flex items-center gap-1 rounded-lg border border-hairline px-3 py-1.5 text-xs hover:bg-surface-muted"
                      >
                        <Download className="h-3.5 w-3.5" /> MD
                      </button>
                      <button
                        onClick={() =>
                          api.delete(`/saved/notes/${n.id}`).then(() =>
                            queryClient.invalidateQueries({ queryKey: ["saved-knowledge"] })
                          )
                        }
                        className="rounded-lg p-1.5 text-muted hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="prose-clarivo text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{n.content}</ReactMarkdown>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<BookmarkCheck className="h-5 w-5" />}
              title="No smart notes yet"
              description="Create structured or technical notes from the Learning Studio."
            />
          )
        ) : data?.answers.length ? (
          <div className="space-y-4">
            {data.answers.map((a) => (
              <div key={a.id} className="rounded-xl border border-hairline bg-surface p-6 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="font-serif text-xl text-ink">{a.question}</h3>
                  <button
                    onClick={() =>
                      api.delete(`/saved/answers/${a.id}`).then(() =>
                        queryClient.invalidateQueries({ queryKey: ["saved-knowledge"] })
                      )
                    }
                    className="rounded-lg p-1.5 text-muted hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="prose-clarivo text-sm">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{a.answer}</ReactMarkdown>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<BookmarkCheck className="h-5 w-5" />}
            title="No saved answers yet"
            description="Bookmark any grounded response inside Watch & Ask using Save insight."
          />
        )}
      </div>
    </AppShell>
  );
}
