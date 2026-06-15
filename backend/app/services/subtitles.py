from __future__ import annotations

from app.models.project import Subtitle, SubtitleWord


def _words_match_text(sub: Subtitle) -> bool:
    if not sub.words:
        return False
    stored = " ".join(w.word for w in sub.words).strip()
    return stored == sub.text.strip()


def sync_words_from_text(sub: Subtitle) -> Subtitle:
    """Rebuild word timings from text so edits appear in animated styles."""
    if _words_match_text(sub):
        return sub

    tokens = sub.text.split()
    if not tokens:
        return sub.model_copy(update={"words": []})

    duration = max(sub.endMs - sub.startMs, 1)
    slice_ms = duration / len(tokens)
    words = [
        SubtitleWord(
            word=token,
            startMs=int(sub.startMs + i * slice_ms),
            endMs=int(sub.startMs + (i + 1) * slice_ms),
        )
        for i, token in enumerate(tokens)
    ]
    return sub.model_copy(update={"words": words})


def sync_text_from_words(sub: Subtitle) -> Subtitle:
    if not sub.words:
        return sub
    text = " ".join(w.word for w in sub.words).strip()
    return sub.model_copy(update={"text": text})


def sync_subtitle(sub: Subtitle) -> Subtitle:
    """Prefer word-level edits; fall back to rebuilding words from text."""
    if sub.words:
        return sync_text_from_words(sub)
    return sync_words_from_text(sub)


def sync_all_subtitles(subtitles: list[Subtitle]) -> list[Subtitle]:
    return [sync_subtitle(sub) for sub in subtitles]
