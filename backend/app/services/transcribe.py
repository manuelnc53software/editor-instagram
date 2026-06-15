from __future__ import annotations

import uuid
from functools import lru_cache
from pathlib import Path

from faster_whisper import WhisperModel

from app.config import settings
from app.models.project import Subtitle, SubtitleWord


@lru_cache(maxsize=1)
def get_whisper_model() -> WhisperModel:
    return WhisperModel(settings.whisper_model, device="cpu", compute_type="int8")


def transcribe_video(video_path: Path) -> list[Subtitle]:
    model = get_whisper_model()
    segments, _ = model.transcribe(
        str(video_path),
        word_timestamps=True,
        vad_filter=True,
    )

    subtitles: list[Subtitle] = []
    for segment in segments:
        text = segment.text.strip()
        if not text:
            continue

        words: list[SubtitleWord] = []
        if segment.words:
            for w in segment.words:
                word_text = w.word.strip()
                if not word_text:
                    continue
                words.append(
                    SubtitleWord(
                        word=word_text,
                        startMs=int(w.start * 1000),
                        endMs=int(w.end * 1000),
                    )
                )

        subtitles.append(
            Subtitle(
                id=str(uuid.uuid4()),
                startMs=int(segment.start * 1000),
                endMs=int(segment.end * 1000),
                text=text,
                words=words,
            )
        )
    return subtitles
