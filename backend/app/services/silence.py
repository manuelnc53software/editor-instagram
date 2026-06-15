from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

from app.models.project import Subtitle
from app.services.cuts import (
    build_keep_segments_from_ms,
    build_keep_segments_from_silences,
    build_keep_segments_from_subtitles,
    detect_transcript_gaps,
    remap_subtitles,
)


def _run_ffmpeg(args: list[str]) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(
        ["ffmpeg", "-y", *args],
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr or "FFmpeg failed")
    return result


def _has_audio_stream(video_path: Path) -> bool:
    result = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "a",
            "-show_entries",
            "stream=index",
            "-of",
            "csv=p=0",
            str(video_path),
        ],
        capture_output=True,
        text=True,
    )
    return bool(result.stdout.strip())


def get_video_duration_ms(video_path: Path) -> int:
    result = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(video_path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    return int(float(result.stdout.strip()) * 1000)


def detect_audio_silences(
    video_path: Path,
    threshold_db: float = -35,
    min_duration_ms: int = 400,
) -> list[tuple[float, float]]:
    result = subprocess.run(
        [
            "ffmpeg",
            "-i",
            str(video_path),
            "-af",
            f"silencedetect=noise={threshold_db}dB:d={min_duration_ms / 1000}",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    )
    output = result.stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", output)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", output)]

    silences: list[tuple[float, float]] = []
    for i, start in enumerate(starts):
        end = ends[i] if i < len(ends) else start
        if end - start > 0.05:
            silences.append((start, end))
    return silences


def apply_cuts(
    input_path: Path,
    output_path: Path,
    segments: list[tuple[float, float]],
    subtitles: list[Subtitle] | None = None,
) -> dict:
    total_duration_sec = get_video_duration_ms(input_path) / 1000
    has_audio = _has_audio_stream(input_path)

    write_path = output_path
    temp_output: Path | None = None
    if input_path.resolve() == output_path.resolve():
        temp_output = output_path.with_name(f"{output_path.stem}._tmp{output_path.suffix}")
        write_path = temp_output

    def finish(result: dict) -> dict:
        if temp_output and temp_output.exists():
            temp_output.replace(output_path)
        return result

    if (
        len(segments) == 1
        and abs(segments[0][0]) < 0.01
        and abs(segments[0][1] - total_duration_sec) < 0.05
    ):
        _run_ffmpeg(
            [
                "-i",
                str(input_path),
                "-c:v",
                "libx264",
                "-preset",
                "fast",
                "-crf",
                "23",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                str(write_path),
            ]
        )
        duration_after_ms = get_video_duration_ms(write_path)
        return finish(
            {
                "segmentsRemoved": 0,
                "durationBeforeMs": int(total_duration_sec * 1000),
                "durationAfterMs": duration_after_ms,
                "segments": [{"startSec": s[0], "endSec": s[1]} for s in segments],
                "subtitles": subtitles or [],
            }
        )

    filter_parts: list[str] = []
    concat_inputs: list[str] = []
    for i, (start, end) in enumerate(segments):
        filter_parts.append(
            f"[0:v]trim=start={start}:end={end},setpts=PTS-STARTPTS[v{i}]"
        )
        concat_inputs.append(f"[v{i}]")
        if has_audio:
            filter_parts.append(
                f"[0:a]atrim=start={start}:end={end},asetpts=PTS-STARTPTS[a{i}]"
            )
            concat_inputs[-1] = f"[v{i}][a{i}]"

    if has_audio:
        concat_filter = (
            f"{''.join(concat_inputs)}concat=n={len(segments)}:v=1:a=1[outv][outa]"
        )
        maps = ["-map", "[outv]", "-map", "[outa]"]
    else:
        concat_filter = f"{''.join(concat_inputs)}concat=n={len(segments)}:v=1:a=0[outv]"
        maps = ["-map", "[outv]"]

    filter_complex = ";".join(filter_parts) + ";" + concat_filter

    _run_ffmpeg(
        [
            "-i",
            str(input_path),
            "-filter_complex",
            filter_complex,
            *maps,
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "23",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            str(write_path),
        ]
    )

    duration_after_ms = get_video_duration_ms(write_path)
    remapped = remap_subtitles(subtitles or [], segments) if subtitles else []

    return finish(
        {
            "segmentsRemoved": max(0, len(segments) - 1),
            "durationBeforeMs": int(total_duration_sec * 1000),
            "durationAfterMs": duration_after_ms,
            "segments": [{"startSec": s[0], "endSec": s[1]} for s in segments],
            "subtitles": remapped,
        }
    )


def remove_silences_from_transcript(
    input_path: Path,
    output_path: Path,
    subtitles: list[Subtitle],
    min_gap_ms: int = 300,
) -> dict:
    total_ms = get_video_duration_ms(input_path)
    segments = build_keep_segments_from_subtitles(
        subtitles,
        total_ms,
        padding_ms=100,
        merge_gap_ms=min_gap_ms,
    )
    return apply_cuts(input_path, output_path, segments, subtitles)


def remove_silences_from_audio(
    input_path: Path,
    output_path: Path,
    threshold_db: float = -35,
    min_duration_ms: int = 400,
    subtitles: list[Subtitle] | None = None,
) -> dict:
    total_sec = get_video_duration_ms(input_path) / 1000
    silences = detect_audio_silences(input_path, threshold_db, min_duration_ms)
    segments = build_keep_segments_from_silences(silences, total_sec)
    return apply_cuts(input_path, output_path, segments, subtitles)


def apply_manual_cuts(
    input_path: Path,
    output_path: Path,
    segments_ms: list[tuple[int, int]],
    subtitles: list[Subtitle] | None = None,
) -> dict:
    total_ms = get_video_duration_ms(input_path)
    segments = build_keep_segments_from_ms(segments_ms, total_ms)
    return apply_cuts(input_path, output_path, segments, subtitles)
