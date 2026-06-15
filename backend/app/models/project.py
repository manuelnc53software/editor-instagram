from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.config import settings

SubtitleStyleId = Literal[
    "classic",
    "word-pop",
    "karaoke",
    "bounce",
    "minimal",
    "neon",
]


class VideoFormat(BaseModel):
    width: int = 1080
    height: int = 1920
    fps: int = 30


class SubtitleWord(BaseModel):
    word: str
    startMs: int
    endMs: int


class Subtitle(BaseModel):
    id: str
    startMs: int
    endMs: int
    text: str
    words: list[SubtitleWord] = Field(default_factory=list)


class CutSegment(BaseModel):
    startMs: int
    endMs: int


class BackgroundAudio(BaseModel):
    file: str | None = None
    volume: float = 0.25
    loop: bool = True


class SilenceSettings(BaseModel):
    thresholdDb: float = -35
    minDurationMs: int = 400
    minGapMs: int = 300
    mode: str = "transcript"  # transcript | audio
    applied: bool = False
    segments: list[dict[str, float]] = Field(default_factory=list)


class ChatMessage(BaseModel):
    role: str
    content: str
    actions: list[str] = Field(default_factory=list)


class Project(BaseModel):
    id: str
    sourceVideo: str | None = None
    editedVideo: str | None = None
    format: VideoFormat = Field(default_factory=VideoFormat)
    subtitles: list[Subtitle] = Field(default_factory=list)
    subtitleStyle: SubtitleStyleId = "word-pop"
    backgroundAudio: BackgroundAudio = Field(default_factory=BackgroundAudio)
    originalAudioVolume: float = 1.0
    silence: SilenceSettings = Field(default_factory=SilenceSettings)
    cutSegments: list[CutSegment] = Field(default_factory=list)
    chatHistory: list[ChatMessage] = Field(default_factory=list)
    durationMs: int = 0
    sourceDurationMs: int = 0
    exportPath: str | None = None


class JobStatus(BaseModel):
    id: str
    type: str
    status: str
    progress: float = 0.0
    message: str = ""
    result: dict[str, Any] | None = None


def projects_root() -> Path:
    root = Path(settings.data_dir) / "projects"
    root.mkdir(parents=True, exist_ok=True)
    return root


def project_dir(project_id: str) -> Path:
    path = projects_root() / project_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def project_json_path(project_id: str) -> Path:
    return project_dir(project_id) / "project.json"


def create_project() -> Project:
    project_id = str(uuid.uuid4())
    project = Project(id=project_id)
    save_project(project)
    return project


def load_project(project_id: str) -> Project:
    path = project_json_path(project_id)
    if not path.exists():
        raise FileNotFoundError(f"Project {project_id} not found")
    data = json.loads(path.read_text(encoding="utf-8"))
    return Project.model_validate(data)


def save_project(project: Project) -> None:
    path = project_json_path(project.id)
    path.write_text(project.model_dump_json(indent=2), encoding="utf-8")


def list_projects() -> list[Project]:
    root = projects_root()
    projects: list[Project] = []
    for item in root.iterdir():
        if item.is_dir() and (item / "project.json").exists():
            projects.append(load_project(item.name))
    return sorted(projects, key=lambda p: p.id, reverse=True)


def active_video_path(project: Project) -> Path | None:
    directory = project_dir(project.id)
    if project.editedVideo:
        path = directory / project.editedVideo
        if path.exists():
            return path
    if project.sourceVideo:
        path = directory / project.sourceVideo
        if path.exists():
            return path
    return None


def source_video_path(project: Project) -> Path | None:
    """Original uploaded video (for re-cutting from source)."""
    if not project.sourceVideo:
        return None
    path = project_dir(project.id) / project.sourceVideo
    return path if path.exists() else None
