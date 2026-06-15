const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export interface SubtitleWord {
  word: string;
  startMs: number;
  endMs: number;
}

export interface Subtitle {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  words?: SubtitleWord[];
}

export interface CutSegment {
  startMs: number;
  endMs: number;
}

export type SubtitleStyleId =
  | "classic"
  | "word-pop"
  | "karaoke"
  | "bounce"
  | "minimal"
  | "neon";

export interface Project {
  id: string;
  sourceVideo: string | null;
  editedVideo: string | null;
  format: { width: number; height: number; fps: number };
  subtitles: Subtitle[];
  subtitleStyle: SubtitleStyleId;
  backgroundAudio: { file: string | null; volume: number; loop: boolean };
  originalAudioVolume: number;
  silence: {
    thresholdDb: number;
    minDurationMs: number;
    minGapMs: number;
    mode: string;
    applied: boolean;
    segments: { startSec: number; endSec: number }[];
  };
  cutSegments: CutSegment[];
  chatHistory: { role: string; content: string; actions?: string[] }[];
  durationMs: number;
  sourceDurationMs: number;
  exportPath: string | null;
}

export const SUBTITLE_STYLES: {
  id: SubtitleStyleId;
  name: string;
  description: string;
  preview: string;
}[] = [
  { id: "word-pop", name: "Word Pop", description: "Palabra por palabra", preview: "POP" },
  { id: "karaoke", name: "Karaoke", description: "Resalta al hablar", preview: "♪" },
  { id: "bounce", name: "Bounce", description: "Rebote elástico", preview: "↑" },
  { id: "classic", name: "Classic", description: "Caja Reels", preview: "Aa" },
  { id: "minimal", name: "Minimal", description: "Texto limpio", preview: "—" },
  { id: "neon", name: "Neon", description: "Brillo neón", preview: "✦" },
];

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Error de API");
  }
  return res.json();
}

export const api = {
  createProject: () => request<Project>("/projects", { method: "POST" }),
  getProject: (id: string) => request<Project>(`/projects/${id}`),
  uploadVideo: (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<Project>(`/projects/${id}/upload`, { method: "POST", body: form });
  },
  removeSilence: (
    id: string,
    opts: {
      thresholdDb: number;
      minDurationMs: number;
      minGapMs: number;
      mode: "transcript" | "audio";
    }
  ) =>
    request<Project>(`/projects/${id}/remove-silence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(opts),
    }),
  processVideo: (
    id: string,
    opts?: { minGapMs?: number; thresholdDb?: number; minDurationMs?: number }
  ) =>
    request<{ jobId: string }>(`/projects/${id}/process`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        minGapMs: opts?.minGapMs ?? 300,
        thresholdDb: opts?.thresholdDb ?? -35,
        minDurationMs: opts?.minDurationMs ?? 400,
        mode: "transcript",
      }),
    }),
  transcribe: (id: string) =>
    request<Project>(`/projects/${id}/transcribe`, { method: "POST" }),
  updateSubtitles: (id: string, subtitles: Subtitle[]) =>
    request<Project>(`/projects/${id}/subtitles`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subtitles }),
    }),
  updateCutSegments: (id: string, segments: CutSegment[]) =>
    request<Project>(`/projects/${id}/cut-segments`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ segments }),
    }),
  applyCuts: (id: string) =>
    request<Project>(`/projects/${id}/apply-cuts`, { method: "POST" }),
  setSubtitleStyle: (id: string, style: SubtitleStyleId) =>
    request<Project>(`/projects/${id}/subtitle-style`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ style }),
    }),
  uploadBackgroundAudio: (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<Project>(`/projects/${id}/background-audio`, {
      method: "POST",
      body: form,
    });
  },
  patchBackgroundAudio: (id: string, data: { volume?: number; loop?: boolean }) =>
    request<Project>(`/projects/${id}/background-audio`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  patchOriginalVolume: (id: string, volume: number) =>
    request<Project>(`/projects/${id}/original-audio-volume`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ volume }),
    }),
  chat: (id: string, message: string) =>
    request<{ project: Project; reply: string; actions: string[] }>(
      `/projects/${id}/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      }
    ),
  export: (id: string) =>
    request<{ jobId: string }>(`/projects/${id}/export`, { method: "POST" }),
  videoUrl: (id: string) => `${API_URL}/projects/${id}/video`,
  backgroundAudioUrl: (id: string) => `${API_URL}/projects/${id}/background-audio`,
  exportUrl: (id: string) => `${API_URL}/projects/${id}/export-file`,
};

export function subscribeJob(
  jobId: string,
  onUpdate: (data: { status: string; progress: number; message: string }) => void
): () => void {
  const source = new EventSource(`${API_URL}/jobs/${jobId}/stream`);
  source.onmessage = (event) => {
    const data = JSON.parse(event.data);
    onUpdate(data);
    if (data.status === "completed" || data.status === "failed") {
      source.close();
    }
  };
  return () => source.close();
}

export function msToTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  const millis = Math.floor((ms % 1000) / 10);
  return `${m}:${sec.toString().padStart(2, "0")}.${millis.toString().padStart(2, "0")}`;
}

export function timeToMs(value: string): number {
  const [minSec, centis = "0"] = value.split(".");
  const [min, sec] = minSec.split(":").map(Number);
  return (min * 60 + sec) * 1000 + Number(centis) * 10;
}

export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}
