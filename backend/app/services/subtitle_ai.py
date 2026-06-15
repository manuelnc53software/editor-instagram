from __future__ import annotations

import json
import re
from typing import Any

import google.generativeai as genai

from app.config import settings
from app.models.project import Subtitle, SubtitleWord
from app.services.subtitles import sync_text_from_words, sync_words_from_text

PROFESIA_RE = re.compile(
    r"\b(profecia|profecía|profesia|profesía|Profecia|Profecía|Profesia|Profesía)\b",
    re.IGNORECASE,
)

IMPROVE_PROMPT = """Eres editor de subtítulos para videos de ProfesIA (marca de inteligencia artificial).

Corregí subtítulos transcritos automáticamente. Devolvé SOLO JSON válido (sin markdown):

{
  "segments": [
    { "id": "uuid", "words": ["palabra1", "palabra2"] }
  ]
}

Reglas estrictas:
1. Exactamente el MISMO número de palabras por segmento que en la entrada
2. Corregí ortografía, puntuación y coherencia sin cambiar el sentido
3. La marca es SIEMPRE "ProfesIA" (nunca profecia, profesía, Profesia, etc.)
4. Mantén el tono coloquial del hablante
5. No agregues ni elimines segmentos
6. Conserva signos de puntuación pegados a la palabra correspondiente
"""


def fix_profesia_brand(text: str) -> str:
    return PROFESIA_RE.sub("ProfesIA", text)


def _segment_words(sub: Subtitle) -> list[str]:
    if sub.words:
        return [w.word for w in sub.words]
    return sub.text.split()


def _apply_words_to_subtitle(sub: Subtitle, words: list[str]) -> Subtitle:
    if sub.words and len(sub.words) == len(words):
        updated_words = [
            w.model_copy(update={"word": fix_profesia_brand(word)})
            for w, word in zip(sub.words, words, strict=True)
        ]
        return sync_text_from_words(sub.model_copy(update={"words": updated_words}))

    fixed = [fix_profesia_brand(w) for w in words]
    text = " ".join(fixed)
    return sync_words_from_text(sub.model_copy(update={"text": text}))


def improve_subtitles_local(subtitles: list[Subtitle]) -> list[Subtitle]:
    improved: list[Subtitle] = []
    for sub in subtitles:
        if sub.words:
            words = [fix_profesia_brand(w.word) for w in sub.words]
            improved.append(_apply_words_to_subtitle(sub, words))
        else:
            text = fix_profesia_brand(sub.text)
            improved.append(sync_words_from_text(sub.model_copy(update={"text": text})))
    return improved


def _parse_ai_response(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\n?", "", cleaned)
        cleaned = re.sub(r"\n?```$", "", cleaned)
    return json.loads(cleaned)


def _build_ai_payload(batch: list[Subtitle]) -> list[dict[str, Any]]:
    payload: list[dict[str, Any]] = []
    for sub in batch:
        payload.append({"id": sub.id, "words": _segment_words(sub)})
    return payload


def _apply_ai_batch(subtitles: list[Subtitle], ai_segments: list[dict[str, Any]]) -> list[Subtitle]:
    by_id = {s["id"]: s.get("words", []) for s in ai_segments}
    improved: list[Subtitle] = []
    for sub in subtitles:
        if sub.id not in by_id:
            improved.append(sub)
            continue
        ai_words = by_id[sub.id]
        original_words = _segment_words(sub)
        if len(ai_words) != len(original_words):
            improved.append(_apply_words_to_subtitle(sub, original_words))
            continue
        improved.append(_apply_words_to_subtitle(sub, ai_words))
    return improved


def improve_subtitles_with_gemini(subtitles: list[Subtitle]) -> list[Subtitle]:
    if not settings.gemini_api_key:
        return improve_subtitles_local(subtitles)

    genai.configure(api_key=settings.gemini_api_key)
    model = genai.GenerativeModel("gemini-2.0-flash")

    batch_size = 12
    improved = subtitles

    for start in range(0, len(subtitles), batch_size):
        batch = improved[start : start + batch_size]
        payload = _build_ai_payload(batch)
        prompt = (
            f"{IMPROVE_PROMPT}\n\n"
            f"Entrada:\n{json.dumps({'segments': payload}, ensure_ascii=False, indent=2)}"
        )
        try:
            response = model.generate_content(prompt)
            parsed = _parse_ai_response(response.text)
            ai_segments = parsed.get("segments", [])
            batch_result = _apply_ai_batch(batch, ai_segments)
            improved = improved[:start] + batch_result + improved[start + batch_size :]
        except Exception:
            batch_result = improve_subtitles_local(batch)
            improved = improved[:start] + batch_result + improved[start + batch_size :]

    return improve_subtitles_local(improved)


def improve_subtitles(subtitles: list[Subtitle]) -> list[Subtitle]:
    """Brand fixes + optional Gemini polish. Preserves word timings."""
    if not subtitles:
        return []
    return improve_subtitles_with_gemini(subtitles)
