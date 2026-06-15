import React from "react";
import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  Video,
  getRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import { AnimatedSubtitles } from "./components/subtitle-styles";
import type { ReelsCompositionProps } from "./types";

export const ReelsComposition: React.FC<ReelsCompositionProps> = ({
  videoSrc,
  subtitles,
  subtitleStyle,
  backgroundAudioSrc,
  backgroundAudioVolume,
  backgroundAudioLoop,
  originalAudioVolume,
}) => {
  const { width, height } = useVideoConfig();
  const { isRendering } = getRemotionEnvironment();
  const VideoComponent = isRendering ? OffthreadVideo : Video;

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          overflow: "hidden",
        }}
      >
        {videoSrc ? (
          <VideoComponent
            src={videoSrc}
            style={{
              width,
              height,
              objectFit: "cover",
            }}
            volume={originalAudioVolume}
          />
        ) : null}
      </AbsoluteFill>

      <AbsoluteFill style={{ zIndex: 10, pointerEvents: "none" }}>
        <AnimatedSubtitles subtitles={subtitles} style={subtitleStyle} />
      </AbsoluteFill>

      {backgroundAudioSrc ? (
        <Audio
          src={backgroundAudioSrc}
          volume={backgroundAudioVolume}
          loop={backgroundAudioLoop}
        />
      ) : null}
    </AbsoluteFill>
  );
};
