from __future__ import annotations

import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    analytics,
    auth,
    chat,
    concepts,
    learning,
    library,
    podcasts,
    research,
    summaries,
    videos,
)
from app.core.config import get_settings
from app.core.exceptions import (
    ClarivoException,
    clarivo_exception_handler,
    http_exception_handler,
    unhandled_exception_handler,
)
from app.core.logging import Timer, configure_logging, get_logger
from app.core.rate_limit import RateLimitMiddleware
from app.database.session import init_db

settings = get_settings()
configure_logging(
    level=settings.log_level,
    json_format=(settings.app_env.lower() == "production"),
)
logger = get_logger("clarivo.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting %s v%s (%s)", settings.app_name, settings.app_version, settings.app_env)
    init_db()
    if not settings.is_gemini_configured:
        logger.warning("GEMINI_API_KEY is not configured. AI synthesis endpoints will return configuration notices.")
    yield
    logger.info("Shutting down %s", settings.app_name)


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="AI-Powered Video Intelligence, Research & Learning Platform",
    lifespan=lifespan,
)

# Security & Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)
app.add_middleware(RateLimitMiddleware)


@app.middleware("http")
async def request_tracing_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    with Timer() as timer:
        response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Response-Time-Ms"] = str(timer.elapsed_ms)
    return response


# Exception Handlers
app.add_exception_handler(ClarivoException, clarivo_exception_handler)
app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(Exception, unhandled_exception_handler)

# Health Check
@app.get(f"{settings.api_v1_prefix}/health", tags=["Health"])
def health_check() -> dict:
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "gemini_configured": settings.is_gemini_configured,
        "youtube_api_configured": settings.is_youtube_api_configured,
        "tts_configured": settings.is_tts_configured,
    }


# Register API Routes
prefix = settings.api_v1_prefix
app.include_router(auth.router, prefix=prefix)
app.include_router(videos.router, prefix=prefix)
app.include_router(chat.router, prefix=prefix)
app.include_router(summaries.router, prefix=prefix)
app.include_router(research.router, prefix=prefix)
app.include_router(concepts.router, prefix=prefix)
app.include_router(learning.router, prefix=prefix)
app.include_router(library.router, prefix=prefix)
app.include_router(podcasts.router, prefix=prefix)
app.include_router(analytics.router, prefix=prefix)
