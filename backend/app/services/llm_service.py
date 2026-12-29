from __future__ import annotations

import json
import re
from typing import Any, Dict, Optional

from app.core.config import get_settings
from app.core.exceptions import ConfigurationError
from app.core.logging import get_logger

logger = get_logger("clarivo.llm")


class LLMService:
    """Centralized Google Gemini interface via LangChain (no deprecated chains)."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def ensure_configured(self) -> None:
        if not self.settings.is_gemini_configured:
            raise ConfigurationError(
                "Google Gemini API key is not configured. Set GEMINI_API_KEY in backend/.env to enable AI generation."
            )

    def _get_chat_model(self, temperature: float = 0.2, model_name: Optional[str] = None):
        self.ensure_configured()
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ChatGoogleGenerativeAI(
            model=model_name or self.settings.gemini_chat_model,
            google_api_key=self.settings.gemini_api_key,
            temperature=temperature,
            max_retries=2,
            timeout=60,
        )

    def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.2,
        model_name: Optional[str] = None,
    ) -> str:
        from langchain_core.messages import HumanMessage, SystemMessage

        llm = self._get_chat_model(temperature=temperature, model_name=model_name)
        messages = []
        if system_prompt:
            messages.append(SystemMessage(content=system_prompt))
        messages.append(HumanMessage(content=prompt))

        response = llm.invoke(messages)
        content = response.content
        if isinstance(content, list):
            return "".join(part.get("text", str(part)) if isinstance(part, dict) else str(part) for part in content)
        return str(content)

    def generate_json(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.1,
    ) -> Dict[str, Any]:
        raw = self.generate(prompt=prompt, system_prompt=system_prompt, temperature=temperature)
        return parse_llm_json(raw)


def parse_llm_json(raw: str) -> Dict[str, Any]:
    """Robustly extract a JSON object from an LLM response (handles fenced code blocks)."""
    text = (raw or "").strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, flags=re.IGNORECASE)
    if fence_match:
        text = fence_match.group(1).strip()
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else {"data": parsed}
    except json.JSONDecodeError:
        brace_match = re.search(r"\{[\s\S]*\}", text)
        if brace_match:
            parsed = json.loads(brace_match.group(0))
            return parsed if isinstance(parsed, dict) else {"data": parsed}
        raise ValueError("Model response did not contain valid JSON.")


llm_service = LLMService()
