export interface SubtitleWord {
  word: string;
  startMs: number;
  endMs: number;
}

export interface SubtitleItem {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  words?: SubtitleWord[];
}

export type SubtitleStyleId =
  | "classic"
  | "word-pop"
  | "karaoke"
  | "bounce"
  | "minimal"
  | "neon";

export interface ReelsCompositionProps {
  videoSrc: string;
  subtitles: SubtitleItem[];
  subtitleStyle: SubtitleStyleId;
  backgroundAudioSrc: string | null;
  backgroundAudioVolume: number;
  backgroundAudioLoop: boolean;
  originalAudioVolume: number;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
}

export const defaultReelsProps: ReelsCompositionProps = {
  videoSrc: "",
  subtitles: [],
  subtitleStyle: "word-pop",
  backgroundAudioSrc: null,
  backgroundAudioVolume: 0.25,
  backgroundAudioLoop: true,
  originalAudioVolume: 1,
  width: 1080,
  height: 1920,
  fps: 30,
  durationMs: 30000,
};

export const REELS_COMPOSITION_ID = "ReelsVideo";

export const SUBTITLE_STYLES: {
  id: SubtitleStyleId;
  name: string;
  description: string;
}[] = [
  { id: "word-pop", name: "Word Pop", description: "Cada palabra aparece con pop" },
  { id: "karaoke", name: "Karaoke", description: "Resalta palabra por palabra" },
  { id: "bounce", name: "Bounce", description: "Entrada con rebote elástico" },
  { id: "classic", name: "Classic", description: "Caja oscura estilo Reels" },
  { id: "minimal", name: "Minimal", description: "Texto limpio con borde" },
  { id: "neon", name: "Neon", description: "Brillo neón pulsante" },
];
