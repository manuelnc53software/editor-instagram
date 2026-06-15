import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
} from "remotion";
import type { SubtitleItem } from "../../types";

export interface StyleProps {
  sub: SubtitleItem;
  currentMs: number;
  frame: number;
  fps: number;
}

/** Palabras visibles por frame — estilo Reels (pocas, grandes) */
const MAX_WORDS_ON_SCREEN = 3;
const FONT_POP = 72;
const FONT_LINE = 68;
const FONT_KARAOKE = 62;

const containerStyle: React.CSSProperties = {
  justifyContent: "flex-end",
  alignItems: "center",
  paddingBottom: 200,
  paddingLeft: 40,
  paddingRight: 40,
  zIndex: 20,
};

const fontFamily = '"Poppins", system-ui, sans-serif';

function getWords(sub: SubtitleItem): { word: string; startMs: number; endMs: number }[] {
  const tokens = sub.text.split(/\s+/).filter(Boolean);
  const stored = sub.words ?? [];
  const storedText = stored.map((w) => w.word).join(" ").trim();

  if (stored.length > 0 && storedText === sub.text.trim()) {
    return stored;
  }

  if (tokens.length === 0) return [];

  const dur = sub.endMs - sub.startMs;
  const slice = dur / tokens.length;
  return tokens.map((word, i) => ({
    word,
    startMs: sub.startMs + i * slice,
    endMs: sub.startMs + (i + 1) * slice,
  }));
}

function getActiveWordIndex(words: { startMs: number; endMs: number }[], currentMs: number): number {
  const exact = words.findIndex((w) => currentMs >= w.startMs && currentMs <= w.endMs + 80);
  if (exact >= 0) return exact;
  const next = words.findIndex((w) => w.startMs > currentMs);
  if (next <= 0) return 0;
  return next - 1;
}

/** Ventana corta centrada en la palabra activa (máx. MAX_WORDS_ON_SCREEN) */
function getVisibleWords(
  sub: SubtitleItem,
  currentMs: number,
  maxWords: number = MAX_WORDS_ON_SCREEN
) {
  const words = getWords(sub);
  if (words.length === 0) return [];

  const activeIdx = getActiveWordIndex(words, currentMs);
  const half = Math.floor(maxWords / 2);
  let start = Math.max(0, activeIdx - half);
  let end = start + maxWords;
  if (end > words.length) {
    end = words.length;
    start = Math.max(0, end - maxWords);
  }
  return words.slice(start, end);
}

/** Solo la palabra que se está diciendo ahora */
function getCurrentWord(sub: SubtitleItem, currentMs: number) {
  const words = getWords(sub);
  const active = words.find((w) => currentMs >= w.startMs && currentMs <= w.endMs + 120);
  if (active) return active;
  const idx = getActiveWordIndex(words, currentMs);
  return words[idx] ?? null;
}

/** Texto corto: hasta maxWords palabras del bloque activo */
function getShortText(sub: SubtitleItem, currentMs: number, maxWords: number = MAX_WORDS_ON_SCREEN): string {
  const visible = getVisibleWords(sub, currentMs, maxWords);
  return visible.map((w) => w.word).join(" ");
}

export const ClassicStyle: React.FC<StyleProps> = ({ sub, currentMs }) => {
  const opacity = interpolate(
    currentMs,
    [sub.startMs, sub.startMs + 150, sub.endMs - 150, sub.endMs],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <AbsoluteFill style={containerStyle}>
      <div
        style={{
          opacity,
          backgroundColor: "rgba(0,0,0,0.7)",
          color: "#fff",
          fontSize: FONT_LINE,
          fontWeight: 800,
          textAlign: "center",
          lineHeight: 1.15,
          padding: "20px 32px",
          borderRadius: 14,
          maxWidth: "92%",
          fontFamily,
        }}
      >
        {getShortText(sub, currentMs)}
      </div>
    </AbsoluteFill>
  );
};

export const WordPopStyle: React.FC<StyleProps> = ({ sub, currentMs, frame, fps }) => {
  const current = getCurrentWord(sub, currentMs);
  if (!current) return null;

  const wordFrame = (current.startMs / 1000) * fps;
  const scale = spring({
    frame: frame - wordFrame,
    fps,
    config: { damping: 14, stiffness: 180, mass: 0.5 },
  });

  return (
    <AbsoluteFill style={containerStyle}>
      <span
        style={{
          transform: `scale(${Math.min(1, scale)})`,
          display: "inline-block",
          backgroundColor: "#EF7A1E",
          color: "#fff",
          fontSize: FONT_POP,
          fontWeight: 900,
          padding: "14px 28px",
          borderRadius: 14,
          fontFamily,
          textAlign: "center",
          maxWidth: "92%",
          lineHeight: 1.1,
          boxShadow: "0 10px 30px rgba(239,122,30,0.4)",
        }}
      >
        {current.word}
      </span>
    </AbsoluteFill>
  );
};

export const KaraokeStyle: React.FC<StyleProps> = ({ sub, currentMs }) => {
  const visible = getVisibleWords(sub, currentMs, 3);

  return (
    <AbsoluteFill style={containerStyle}>
      <div
        style={{
          backgroundColor: "rgba(0,0,0,0.78)",
          padding: "22px 36px",
          borderRadius: 18,
          maxWidth: "92%",
          display: "flex",
          flexWrap: "nowrap",
          justifyContent: "center",
          gap: 14,
        }}
      >
        {visible.map((w, i) => {
          const active = currentMs >= w.startMs && currentMs <= w.endMs + 80;
          const past = currentMs > w.endMs;
          return (
            <span
              key={i}
              style={{
                fontSize: FONT_KARAOKE,
                fontWeight: 900,
                fontFamily,
                color: active ? (past ? "#fff" : "#FFE066") : "rgba(255,255,255,0.3)",
                transform: active && !past ? "scale(1.06)" : "scale(1)",
                textShadow: active && !past ? "0 0 24px rgba(255,224,102,0.85)" : "none",
                whiteSpace: "nowrap",
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const BounceStyle: React.FC<StyleProps> = ({ sub, currentMs, frame, fps }) => {
  const startFrame = (sub.startMs / 1000) * fps;
  const scale = spring({
    frame: frame - startFrame,
    fps,
    config: { damping: 10, stiffness: 120 },
  });
  const translateY = interpolate(scale, [0, 1], [80, 0]);

  return (
    <AbsoluteFill style={containerStyle}>
      <div
        style={{
          transform: `translateY(${translateY}px) scale(${scale})`,
          background: "linear-gradient(135deg, #203E7F, #EF7A1E)",
          color: "#fff",
          fontSize: FONT_LINE,
          fontWeight: 900,
          textAlign: "center",
          padding: "20px 36px",
          borderRadius: 18,
          maxWidth: "92%",
          fontFamily,
          boxShadow: "0 10px 30px rgba(32,62,127,0.45)",
          lineHeight: 1.15,
        }}
      >
        {getShortText(sub, currentMs)}
      </div>
    </AbsoluteFill>
  );
};

export const MinimalStyle: React.FC<StyleProps> = ({ sub, currentMs, frame, fps }) => {
  const startFrame = (sub.startMs / 1000) * fps;
  const slide = spring({ frame: frame - startFrame, fps, config: { damping: 20, stiffness: 100 } });
  const translateY = interpolate(slide, [0, 1], [40, 0]);

  return (
    <AbsoluteFill style={containerStyle}>
      <div
        style={{
          opacity: slide,
          transform: `translateY(${translateY}px)`,
          color: "#fff",
          fontSize: FONT_LINE + 4,
          fontWeight: 800,
          textAlign: "center",
          maxWidth: "92%",
          fontFamily,
          WebkitTextStroke: "3px rgba(0,0,0,0.85)",
          paintOrder: "stroke fill",
          lineHeight: 1.15,
        }}
      >
        {getShortText(sub, currentMs)}
      </div>
    </AbsoluteFill>
  );
};

export const NeonStyle: React.FC<StyleProps> = ({ sub, currentMs }) => {
  const pulse = Math.sin((currentMs - sub.startMs) / 120) * 0.12 + 1;
  const opacity = interpolate(
    currentMs,
    [sub.startMs, sub.startMs + 100, sub.endMs - 100, sub.endMs],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <AbsoluteFill style={containerStyle}>
      <div
        style={{
          opacity,
          transform: `scale(${pulse})`,
          color: "#0ff",
          fontSize: FONT_LINE,
          fontWeight: 900,
          textAlign: "center",
          maxWidth: "92%",
          fontFamily,
          lineHeight: 1.15,
          textShadow:
            "0 0 12px #0ff, 0 0 24px #0ff, 0 0 48px #0ff, 0 0 80px #00f",
        }}
      >
        {getShortText(sub, currentMs)}
      </div>
    </AbsoluteFill>
  );
};
