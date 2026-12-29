export interface UserProfile {
  bio: string;
  role: string;
  preferred_difficulty: "easy" | "medium" | "hard";
  preferred_summary_style: string;
  default_top_k: number;
  avatar_url?: string | null;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
  profile?: UserProfile | null;
}

export interface Video {
  id: string;
  youtube_video_id: string;
  source_url: string;
  title: string;
  channel_name: string;
  thumbnail_url: string;
  duration_seconds?: number | null;
  language: string;
  status: string;
  progress_percent: number;
  status_message: string;
  error_message?: string | null;
  is_favorite: boolean;
  tags: string[];
  last_playback_seconds: number;
  last_watched_at?: string | null;
  chunk_count: number;
  segment_count: number;
  created_at: string;
  updated_at: string;
}

export interface TranscriptSegment {
  id: string;
  segment_index: number;
  start_time: number;
  end_time: number;
  text: string;
}

export interface Citation {
  ref_index?: number;
  chunk_id: string;
  video_id: string;
  youtube_video_id?: string;
  video_title: string;
  start_time: number;
  end_time?: number;
  excerpt: string;
  relevance_score: number;
  youtube_url: string;
  verified: boolean;
  support_type?: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  follow_ups: string[];
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface ChatSession {
  id: string;
  video_id?: string | null;
  video_ids: string[];
  title: string;
  mode: string;
  created_at: string;
  updated_at: string;
  messages: ChatMessage[];
}

export interface ConceptNode {
  id: string;
  name: string;
  category: string;
  simple_explanation: string;
  detailed_explanation: string;
  source_video_ids: string[];
  timestamps: Array<{ video_id: string; video_title: string; seconds: number }>;
  practice_questions: string[];
  importance: number;
}

export interface ConceptEdge {
  id: string;
  source_concept_id: string;
  target_concept_id: string;
  relation_type: string;
  evidence: string;
  is_grounded: boolean;
}

export interface KnowledgeGraphData {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

export interface Flashcard {
  id: string;
  video_id?: string | null;
  topic: string;
  front: string;
  back: string;
  difficulty: string;
  source_timestamp?: number | null;
  status: string;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  next_review_at: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  user_selected_index?: number | null;
  is_correct?: boolean | null;
  explanation: string;
  topic: string;
  difficulty: string;
  source_timestamp?: number | null;
}

export interface QuizSession {
  id: string;
  video_id?: string | null;
  title: string;
  difficulty: string;
  total_questions: number;
  correct_answers: number;
  score_percent?: number | null;
  completed_at?: string | null;
  created_at: string;
  questions: QuizQuestion[];
}

export interface ResearchStep {
  step_index: number;
  tool_name: string;
  input_summary: string;
  output_summary: string;
  status: string;
  latency_ms: number;
  created_at: string;
}

export interface ResearchSession {
  id: string;
  goal: string;
  video_ids: string[];
  status: string;
  final_report: string;
  citations: Citation[];
  error_message?: string | null;
  steps: ResearchStep[];
  created_at: string;
  updated_at: string;
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  color: string;
  video_ids: string[];
  created_at: string;
}

export function formatTime(seconds?: number | null): string {
  if (seconds == null || Number.isNaN(seconds)) return "00:00";
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
