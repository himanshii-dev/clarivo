from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth ---
class SignupRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    bio: Optional[str] = Field(default=None, max_length=1000)
    role: Optional[str] = Field(default=None, max_length=100)
    preferred_difficulty: Optional[str] = Field(default=None, pattern="^(easy|medium|hard)$")
    preferred_summary_style: Optional[str] = None
    default_top_k: Optional[int] = Field(default=None, ge=2, le=20)


class UserProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    bio: str = ""
    role: str = "Learner"
    preferred_difficulty: str = "medium"
    preferred_summary_style: str = "detailed"
    default_top_k: int = 8
    avatar_url: Optional[str] = None


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: str
    full_name: str
    is_active: bool
    created_at: datetime
    profile: Optional[UserProfileResponse] = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# --- Videos & Transcripts ---
class VideoProcessRequest(BaseModel):
    url: str = Field(min_length=8, max_length=500)
    tags: List[str] = Field(default_factory=list)


class VideoUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=500)
    is_favorite: Optional[bool] = None
    tags: Optional[List[str]] = None
    last_playback_seconds: Optional[float] = Field(default=None, ge=0)


class VideoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    youtube_video_id: str
    source_url: str
    title: str
    channel_name: str
    thumbnail_url: str
    duration_seconds: Optional[int] = None
    language: str
    status: str
    progress_percent: int
    status_message: str
    error_message: Optional[str] = None
    is_favorite: bool
    tags: List[str] = Field(default_factory=list)
    last_playback_seconds: float = 0.0
    last_watched_at: Optional[datetime] = None
    chunk_count: int = 0
    segment_count: int = 0
    created_at: datetime
    updated_at: datetime


class VideoStatusResponse(BaseModel):
    id: str
    status: str
    progress_percent: int
    status_message: str
    error_message: Optional[str] = None
    chunk_count: int = 0
    segment_count: int = 0


class TranscriptSegmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    segment_index: int
    start_time: float
    end_time: float
    text: str


# --- Citations & Chat ---
class Citation(BaseModel):
    chunk_id: str
    video_id: str
    youtube_video_id: str
    video_title: str
    start_time: float
    end_time: float
    excerpt: str
    relevance_score: float
    youtube_url: str
    verified: bool = True
    support_type: str = "direct"  # direct | synthesis


class ChatAskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    video_id: Optional[str] = None
    video_ids: List[str] = Field(default_factory=list)
    session_id: Optional[str] = None
    current_timestamp: Optional[float] = Field(default=None, ge=0)
    selected_text: Optional[str] = Field(default=None, max_length=1500)
    top_k: Optional[int] = Field(default=None, ge=2, le=20)
    similarity_threshold: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    mode: str = Field(default="single", pattern="^(single|multi|live)$")


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    session_id: str
    role: str
    content: str
    citations: List[Dict[str, Any]] = Field(default_factory=list)
    follow_ups: List[str] = Field(default_factory=list)
    metadata_json: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class ChatSessionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    video_id: Optional[str] = None
    video_ids: List[str] = Field(default_factory=list)
    title: str
    mode: str
    created_at: datetime
    updated_at: datetime
    messages: List[ChatMessageResponse] = Field(default_factory=list)


class ChatSessionRenameRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)


class ChatAskResponse(BaseModel):
    session_id: str
    message: ChatMessageResponse
    citations: List[Citation]
    follow_ups: List[str]
    rewritten_query: str
    evidence_status: str  # grounded | partial | insufficient
    retrieval_meta: Dict[str, Any]


# --- Summaries ---
class SummaryRequest(BaseModel):
    summary_type: str = Field(
        default="detailed",
        pattern="^(quick|detailed|chapters|technical|beginner|takeaways|terminology|actionable|concepts)$",
    )
    force_regenerate: bool = False


class SummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    video_id: str
    summary_type: str
    title: str
    content: str
    chapters: List[Dict[str, Any]] = Field(default_factory=list)
    key_terms: List[Dict[str, Any]] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


# --- Research & Comparison ---
class ResearchStartRequest(BaseModel):
    goal: str = Field(min_length=5, max_length=2000)
    video_ids: List[str] = Field(min_length=1)


class CompareRequest(BaseModel):
    video_ids: List[str] = Field(min_length=2)
    focus: Optional[str] = Field(default=None, max_length=500)


class ResearchStepResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    step_index: int
    tool_name: str
    input_summary: str
    output_summary: str
    status: str
    latency_ms: float
    created_at: datetime


class ResearchSessionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    goal: str
    video_ids: List[str]
    status: str
    final_report: str
    citations: List[Dict[str, Any]] = Field(default_factory=list)
    error_message: Optional[str] = None
    steps: List[ResearchStepResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


# --- Concepts / Knowledge Graph ---
class ConceptResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    category: str
    simple_explanation: str
    detailed_explanation: str
    source_video_ids: List[str] = Field(default_factory=list)
    timestamps: List[Dict[str, Any]] = Field(default_factory=list)
    practice_questions: List[str] = Field(default_factory=list)
    importance: float


class ConceptEdgeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    source_concept_id: str
    target_concept_id: str
    relation_type: str
    evidence: str
    is_grounded: bool


class KnowledgeGraphResponse(BaseModel):
    nodes: List[ConceptResponse]
    edges: List[ConceptEdgeResponse]


# --- Learning Studio ---
class QuizGenerateRequest(BaseModel):
    video_id: str
    difficulty: str = Field(default="medium", pattern="^(easy|medium|hard)$")
    num_questions: int = Field(default=5, ge=3, le=12)
    topic: Optional[str] = None


class QuizSubmitRequest(BaseModel):
    answers: Dict[str, int]  # question_id -> selected_index


class FlashcardGenerateRequest(BaseModel):
    video_id: str
    count: int = Field(default=8, ge=3, le=20)
    topic: Optional[str] = None


class FlashcardReviewRequest(BaseModel):
    rating: str = Field(pattern="^(again|difficult|good|known)$")


class NotesGenerateRequest(BaseModel):
    video_id: str
    note_type: str = Field(
        default="structured",
        pattern="^(structured|topic|chapter|technical|definitions|formulas)$",
    )
    topic: Optional[str] = None


class ExplainRequest(BaseModel):
    video_id: Optional[str] = None
    concept: str = Field(min_length=2, max_length=500)
    mode: str = Field(default="beginner", pattern="^(beginner|analogy|technical|step_by_step)$")


# --- Collections & Saved Knowledge ---
class CollectionCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)
    color: str = Field(default="#263C31", max_length=32)


class CollectionAddVideoRequest(BaseModel):
    video_id: str


class SaveAnswerRequest(BaseModel):
    video_id: Optional[str] = None
    question: str
    answer: str
    citations: List[Dict[str, Any]] = Field(default_factory=list)
    tags: List[str] = Field(default_factory=list)


class NoteUpdateRequest(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    tags: Optional[List[str]] = None


# --- Podcast ---
class PodcastGenerateRequest(BaseModel):
    video_ids: List[str] = Field(min_length=1)
    title: Optional[str] = None
    duration_style: str = Field(default="concise", pattern="^(concise|deep_dive)$")
