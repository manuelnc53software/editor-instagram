import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { SubtitleItem, SubtitleStyleId } from "../../types";
import {
  BounceStyle,
  ClassicStyle,
  KaraokeStyle,
  MinimalStyle,
  NeonStyle,
  WordPopStyle,
} from "./styles";

interface Props {
  subtitles: SubtitleItem[];
  style: SubtitleStyleId;
}

const StyleMap = {
  classic: ClassicStyle,
  "word-pop": WordPopStyle,
  karaoke: KaraokeStyle,
  bounce: BounceStyle,
  minimal: MinimalStyle,
  neon: NeonStyle,
} as const;

export const AnimatedSubtitles: React.FC<Props> = ({ subtitles, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentMs = (frame / fps) * 1000;

  const active = subtitles.find(
    (s) => currentMs >= s.startMs && currentMs <= s.endMs + 50
  );

  if (!active) return null;

  const Component = StyleMap[style] || WordPopStyle;
  return <Component sub={active} currentMs={currentMs} frame={frame} fps={fps} />;
};
