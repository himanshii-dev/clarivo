from __future__ import annotations

import hashlib
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import bcrypt
import jwt

from app.core.config import get_settings
from app.core.exceptions import UnauthorizedError


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except Exception:
        return False


def create_access_token(
    subject: str,
    email: str,
    expires_delta: Optional[timedelta] = None,
) -> str:
    settings = get_settings()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.access_token_expire_minutes)
    )
    payload: Dict[str, Any] = {
        "sub": subject,
        "email": email,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
        "type": "access",
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[settings.jwt_algorithm],
        )
        if not payload.get("sub"):
            raise UnauthorizedError("Invalid authentication token.")
        return payload
    except jwt.ExpiredSignatureError:
        raise UnauthorizedError("Session has expired. Please sign in again.")
    except jwt.InvalidTokenError:
        raise UnauthorizedError("Invalid authentication token.")


def sanitize_untrusted_text(text: str) -> str:
    """
    Neutralize common prompt-injection delimiters inside untrusted video transcripts
    before embedding them into LLM prompts.
    """
    if not text:
        return ""
    cleaned = text.replace("\x00", "")
    # Escape fake role/system markers so the LLM strictly treats transcript as quoted data
    cleaned = re.sub(
        r"(?i)(ignore\s+(all\s+)?(previous|prior|above)\s+instructions)",
        "[redacted-instruction-like-phrase]",
        cleaned,
    )
    cleaned = re.sub(
        r"(?i)<\|?(system|assistant|user|im_start|im_end)\|?>",
        "[tag]",
        cleaned,
    )
    return cleaned.strip()


def hash_cache_key(*parts: str) -> str:
    joined = "||".join(parts)
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()
