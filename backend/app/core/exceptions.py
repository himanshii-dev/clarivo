from __future__ import annotations

from typing import Any, Optional

from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse

from app.core.logging import get_logger

logger = get_logger("clarivo.exceptions")


class ClarivoException(Exception):
    """Base application exception with safe user-facing error payload."""

    def __init__(
        self,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        code: str = "BAD_REQUEST",
        detail: Optional[Any] = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.detail = detail


class NotFoundError(ClarivoException):
    def __init__(self, message: str = "Resource not found.") -> None:
        super().__init__(message, status.HTTP_404_NOT_FOUND, "NOT_FOUND")


class UnauthorizedError(ClarivoException):
    def __init__(self, message: str = "Authentication required.") -> None:
        super().__init__(message, status.HTTP_401_UNAUTHORIZED, "UNAUTHORIZED")


class ForbiddenError(ClarivoException):
    def __init__(self, message: str = "You do not have access to this resource.") -> None:
        super().__init__(message, status.HTTP_403_FORBIDDEN, "FORBIDDEN")


class ConflictError(ClarivoException):
    def __init__(self, message: str = "Resource already exists.") -> None:
        super().__init__(message, status.HTTP_409_CONFLICT, "CONFLICT")


class ConfigurationError(ClarivoException):
    def __init__(self, message: str = "Required external service is not configured.") -> None:
        super().__init__(message, status.HTTP_503_SERVICE_UNAVAILABLE, "SERVICE_NOT_CONFIGURED")


class TranscriptUnavailableError(ClarivoException):
    def __init__(self, message: str = "Transcript is unavailable for this video.") -> None:
        super().__init__(message, status.HTTP_422_UNPROCESSABLE_ENTITY, "TRANSCRIPT_UNAVAILABLE")


async def clarivo_exception_handler(request: Request, exc: ClarivoException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.code,
                "message": exc.message,
                "detail": exc.detail,
            }
        },
    )


async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": "HTTP_ERROR",
                "message": str(exc.detail),
            }
        },
    )


async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled server exception on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred. Please try again.",
            }
        },
    )
