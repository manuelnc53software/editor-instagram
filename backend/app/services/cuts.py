from __future__ import annotations

from app.models.project import Subtitle


def detect_transcript_gaps(
    subtitles: list[Subtitle],
    total_duration_ms: int,
    min_gap_ms: int = 300,
    padding_ms: int = 80,
) -> list[tuple[float, float]]:
    """Return silence ranges (sec) between subtitle segments."""
    if not subtitles:
        return []

    sorted_subs = sorted(subtitles, key=lambda s: s.startMs)
    silences: list[tuple[float, float]] = []

    first_start = sorted_subs[0].startMs
    if first_start > min_gap_ms:
        silences.append((0.0, max(0, (first_start - padding_ms) / 1000)))

    for i in range(len(sorted_subs) - 1):
        gap_start = sorted_subs[i].endMs
        gap_end = sorted_subs[i + 1].startMs
        gap_ms = gap_end - gap_start
        if gap_ms >= min_gap_ms:
            silences.append(
                (
                    (gap_start + padding_ms) / 1000,
                    (gap_end - padding_ms) / 1000,
                )
            )

    last_end = sorted_subs[-1].endMs
    if total_duration_ms - last_end > min_gap_ms:
        silences.append(
            (
                (last_end + padding_ms) / 1000,
                total_duration_ms / 1000,
            )
        )

    return [(s, e) for s, e in silences if e - s > 0.05]


def build_keep_segments_from_subtitles(
    subtitles: list[Subtitle],
    total_duration_ms: int,
    padding_ms: int = 120,
    merge_gap_ms: int = 250,
) -> list[tuple[float, float]]:
    """Build keep segments from speech timestamps (words or subtitle blocks)."""
    if not subtitles:
        return [(0.0, total_duration_ms / 1000)]

    ranges_ms: list[tuple[int, int]] = []

    for sub in subtitles:
        if sub.words:
            for w in sub.words:
                ranges_ms.append(
                    (
                        max(0, w.startMs - padding_ms // 2),
                        min(total_duration_ms, w.endMs + padding_ms // 2),
                    )
                )
        else:
            ranges_ms.append(
                (
                    max(0, sub.startMs - padding_ms),
                    min(total_duration_ms, sub.endMs + padding_ms),
                )
            )

    ranges_ms.sort(key=lambda r: r[0])
    merged: list[tuple[int, int]] = []
    for start, end in ranges_ms:
        if end - start < 80:
            continue
        if merged and start <= merged[-1][1] + merge_gap_ms:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))

    if not merged:
        return [(0.0, total_duration_ms / 1000)]

    return [(s / 1000, e / 1000) for s, e in merged]


def build_keep_segments_from_silences(
    silences: list[tuple[float, float]],
    total_duration_sec: float,
    padding_sec: float = 0.04,
) -> list[tuple[float, float]]:
    if not silences:
        return [(0.0, total_duration_sec)]

    keep: list[tuple[float, float]] = []
    cursor = 0.0
    for start, end in sorted(silences):
        if start > cursor + 0.05:
            keep.append((max(0.0, cursor), min(start, total_duration_sec)))
        cursor = max(cursor, end)

    if cursor < total_duration_sec - 0.05:
        keep.append((cursor, total_duration_sec))

    merged: list[tuple[float, float]] = []
    for start, end in keep:
        if end - start < 0.08:
            continue
        if merged and start <= merged[-1][1] + padding_sec:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))

    return merged or [(0.0, total_duration_sec)]


def build_keep_segments_from_ms(
    segments_ms: list[tuple[int, int]],
    total_duration_ms: int,
) -> list[tuple[float, float]]:
    if not segments_ms:
        return [(0.0, total_duration_ms / 1000)]

    cleaned: list[tuple[float, float]] = []
    for start_ms, end_ms in sorted(segments_ms):
        start = max(0, start_ms) / 1000
        end = min(total_duration_ms, end_ms) / 1000
        if end - start >= 0.08:
            cleaned.append((start, end))

    return cleaned or [(0.0, total_duration_ms / 1000)]


def remap_subtitles(
    subtitles: list[Subtitle],
    kept_segments: list[tuple[float, float]],
) -> list[Subtitle]:
    """Remap subtitle timestamps after cuts."""
    if not kept_segments:
        return subtitles

    segment_starts_ms = [int(s * 1000) for s, _ in kept_segments]
    segment_ends_ms = [int(e * 1000) for _, e in kept_segments]
    cumulative_ms = [0]
    for start, end in kept_segments:
        cumulative_ms.append(cumulative_ms[-1] + int((end - start) * 1000))

    def map_time(old_ms: int) -> int | None:
        for i, (seg_start, seg_end) in enumerate(zip(segment_starts_ms, segment_ends_ms)):
            if seg_start <= old_ms <= seg_end:
                return cumulative_ms[i] + (old_ms - seg_start)
        return None

    remapped: list[Subtitle] = []
    for sub in subtitles:
        new_start = map_time(sub.startMs)
        new_end = map_time(sub.endMs)
        if new_start is None or new_end is None:
            mid = (sub.startMs + sub.endMs) // 2
            new_start = map_time(mid)
            if new_start is None:
                continue
            new_end = new_start + max(200, sub.endMs - sub.startMs)

        new_words = []
        for word in sub.words:
            ws = map_time(word.startMs)
            we = map_time(word.endMs)
            if ws is not None and we is not None:
                new_words.append(
                    word.model_copy(update={"startMs": ws, "endMs": we})
                )

        remapped.append(
            sub.model_copy(
                update={
                    "startMs": new_start,
                    "endMs": max(new_end, new_start + 100),
                    "words": new_words,
                }
            )
        )

    return remapped
