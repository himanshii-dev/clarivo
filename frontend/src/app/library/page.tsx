"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FolderPlus,
  Loader2,
  PlaySquare,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  EmptyState,
  LoadingState,
  PrimaryButton,
  SectionLabel,
  StatusPill,
} from "@/components/shared/EditorialUI";
import { api, ApiError } from "@/services/api";
import { formatTime, type Collection, type Video } from "@/types";

interface LibrarySearchResult {
  query: string;
  videos: Array<{ id: string; title: string; channel_name: string; thumbnail_url: string; status: string }>;
  chunks: Array<{ chunk_id: string; video_id: string; video_title: string; start_time: number; excerpt: string; relevance_score: number; youtube_url: string }>;
  summaries: Array<{ id: string; video_id: string; title: string; summary_type: string; excerpt: string }>;
  notes: Array<{ id: string; video_id?: string; title: string; note_type: string; excerpt: string }>;
  answers: Array<{ id: string; question: string; excerpt: string; video_id?: string }>;
}

function LibraryContent() {
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState(params.get("q") || "");
  const [activeSearch, setActiveSearch] = useState(params.get("q") || "");
  const [newUrl, setNewUrl] = useState("");
  const [colName, setColName] = useState("");
  const [error, setError] = useState("");

  const { data: videos = [], isLoading } = useQuery({
    queryKey: ["videos"],
    queryFn: () => api.get<Video[]>("/videos"),
  });

  const { data: collections = [] } = useQuery({
    queryKey: ["collections"],
    queryFn: () => api.get<Collection[]>("/collections"),
  });

  const { data: searchResults, isFetching: searching } = useQuery({
    queryKey: ["library-search", activeSearch],
    queryFn: () =>
      api.get<LibrarySearchResult>(
        `/library/search?q=${encodeURIComponent(activeSearch)}`
      ),
    enabled: Boolean(activeSearch.trim()),
  });

  const addVideoMutation = useMutation({
    mutationFn: (url: string) => api.post<Video>("/videos/process", { url }),
    onSuccess: () => {
      setNewUrl("");
      setError("");
      queryClient.invalidateQueries({ queryKey: ["videos"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Ingestion failed."),
  });

  const createCollectionMutation = useMutation({
    mutationFn: (name: string) => api.post<Collection>("/collections", { name }),
    onSuccess: () => {
      setColName("");
      queryClient.invalidateQueries({ queryKey: ["collections"] });
    },
  });

  const toggleFavorite = async (v: Video) => {
    await api.patch(`/videos/${v.id}`, { is_favorite: !v.is_favorite });
    queryClient.invalidateQueries({ queryKey: ["videos"] });
  };

  const deleteVideo = async (id: string) => {
    await api.delete(`/videos/${id}`);
    queryClient.invalidateQueries({ queryKey: ["videos"] });
  };

  return (
    <AppShell
      title="My Library"
      subtitle="Semantic video search, collections, and ingestion management."
    >
      <div className="space-y-8">
        {/* Search & Add Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveSearch(searchQuery.trim());
            }}
            className="lg:col-span-7 flex items-center gap-2 rounded-xl border border-hairline bg-surface p-2"
          >
            <Search className="h-4 w-4 ml-2 text-muted" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Semantic search across videos, transcripts, notes & answers..."
              className="flex-1 bg-transparent text-sm focus:outline-none py-1"
            />
            <PrimaryButton type="submit" className="!py-2 !text-xs">
              Search
            </PrimaryButton>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newUrl.trim()) addVideoMutation.mutate(newUrl.trim());
            }}
            className="lg:col-span-5 flex items-center gap-2 rounded-xl border border-hairline bg-surface p-2"
          >
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="Paste YouTube URL..."
              className="flex-1 bg-transparent text-sm focus:outline-none px-2 py-1"
            />
            <PrimaryButton
              type="submit"
              disabled={addVideoMutation.isPending}
              className="!py-2 !text-xs"
            >
              {addVideoMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Ingest
            </PrimaryButton>
          </form>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}

        {/* Semantic Search Results */}
        {activeSearch && (
          <div className="rounded-xl border border-forest/25 bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <SectionLabel>Search Results for &ldquo;{activeSearch}&rdquo;</SectionLabel>
              <button
                onClick={() => {
                  setActiveSearch("");
                  setSearchQuery("");
                }}
                className="text-xs text-muted hover:text-ink"
              >
                Clear
              </button>
            </div>
            {searching ? (
              <LoadingState label="Running hybrid semantic + keyword search..." />
            ) : (
              <div className="space-y-3">
                {searchResults?.chunks.map((c) => (
                  <Link
                    key={c.chunk_id}
                    href={`/watch?v=${c.video_id}`}
                    className="block rounded-lg border border-hairline bg-canvas p-3.5 hover:border-forest/40 transition"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{c.video_title}</span>
                      <span className="font-mono text-[10.5px] text-forest">
                        {formatTime(c.start_time)} · {Math.round(c.relevance_score * 100)}%
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted line-clamp-2">{c.excerpt}</p>
                  </Link>
                ))}
                {!searchResults?.chunks.length && !searchResults?.videos.length && (
                  <p className="text-xs text-muted">No matching records found in your library.</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Collections Row */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SectionLabel>Collections ({collections.length})</SectionLabel>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (colName.trim()) createCollectionMutation.mutate(colName.trim());
              }}
              className="flex items-center gap-2"
            >
              <input
                value={colName}
                onChange={(e) => setColName(e.target.value)}
                placeholder="New collection name..."
                className="rounded-lg border border-hairline bg-surface px-3 py-1.5 text-xs focus:border-forest focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-surface px-3 py-1.5 text-xs font-medium hover:bg-surface-muted"
              >
                <FolderPlus className="h-3.5 w-3.5 text-forest" />
                Create
              </button>
            </form>
          </div>

          {collections.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {collections.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-hairline bg-surface px-4 py-2.5 flex items-center gap-3 text-xs"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  <span className="font-medium text-ink">{c.name}</span>
                  <span className="font-mono text-[10px] text-muted">
                    {c.video_ids.length} videos
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Video Grid */}
        {isLoading ? (
          <LoadingState label="Loading your videos..." />
        ) : videos.length === 0 ? (
          <EmptyState
            icon={<PlaySquare className="h-5 w-5" />}
            title="Your library is empty"
            description="Ingest a YouTube video to build a private, searchable knowledge repository."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {videos.map((v) => (
              <div
                key={v.id}
                className="rounded-xl border border-hairline bg-surface overflow-hidden flex flex-col"
              >
                <Link href={`/watch?v=${v.id}`} className="aspect-video bg-obsidian relative block">
                  <img
                    src={v.thumbnail_url}
                    alt={v.title}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute top-3 right-3">
                    <StatusPill status={v.status} />
                  </div>
                </Link>
                <div className="p-4 flex-1 flex flex-col">
                  <Link
                    href={`/watch?v=${v.id}`}
                    className="text-sm font-medium text-ink hover:text-forest line-clamp-2 leading-snug"
                  >
                    {v.title}
                  </Link>
                  <p className="mt-1 text-xs text-muted truncate">
                    {v.channel_name || "YouTube"}
                  </p>
                  <div className="mt-auto pt-3 flex items-center justify-between border-t border-hairline text-[11px] text-muted">
                    <span className="font-mono">{v.chunk_count} chunks</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleFavorite(v)}
                        className="p-1 hover:text-amber-500 transition"
                        title="Toggle favorite"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            v.is_favorite ? "fill-amber-400 text-amber-400" : ""
                          }`}
                        />
                      </button>
                      <button
                        onClick={() => deleteVideo(v.id)}
                        className="p-1 hover:text-red-600 transition"
                        title="Delete video"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function LibraryPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading library..." />}>
      <LibraryContent />
    </Suspense>
  );
}
