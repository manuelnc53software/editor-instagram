import type { Subtitle } from "../api/client";

function wordsMatchText(sub: Subtitle): boolean {
  if (!sub.words?.length) return false;
  const stored = sub.words.map((w) => w.word).join(" ").trim();
  return stored === sub.text.trim();
}

export function syncWordsFromText(sub: Subtitle): Subtitle {
  if (wordsMatchText(sub)) return sub;

  const tokens = sub.text.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { ...sub, words: [] };

  const duration = Math.max(sub.endMs - sub.startMs, 1);
  const slice = duration / tokens.length;
  return {
    ...sub,
    words: tokens.map((word, i) => ({
      word,
      startMs: Math.round(sub.startMs + i * slice),
      endMs: Math.round(sub.startMs + (i + 1) * slice),
    })),
  };
}

export function syncTextFromWords(sub: Subtitle): Subtitle {
  if (!sub.words?.length) return sub;
  return { ...sub, text: sub.words.map((w) => w.word).join(" ").trim() };
}

export function syncSubtitle(sub: Subtitle): Subtitle {
  if (sub.words?.length) return syncTextFromWords(sub);
  return syncWordsFromText(sub);
}

export function syncAllSubtitles(subtitles: Subtitle[]): Subtitle[] {
  return subtitles.map(syncSubtitle);
}

export function subtitlesFingerprint(subtitles: Subtitle[]): string {
  return subtitles
    .map((s) => {
      const words = s.words?.map((w) => w.word).join(" ") ?? "";
      return `${s.id}:${s.text}:${words}:${s.startMs}:${s.endMs}`;
    })
    .join("|");
}
