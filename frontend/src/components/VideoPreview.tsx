import { useMemo } from "react";
import { Player, PlayerRef } from "@remotion/player";
import { ReelsComposition } from "@remotion-compositions/Composition";
import { REELS_COMPOSITION_ID } from "@remotion-compositions/types";
import type { Project } from "../api/client";
import { api } from "../api/client";
import { subtitlesFingerprint } from "../utils/subtitles";
import { ProcessingOverlay, ProcessingStep } from "./ProcessingOverlay";

interface Props {
  project: Project;
  playerRef: React.RefObject<PlayerRef>;
  processing?: {
    active: boolean;
    step: ProcessingStep;
    progress: number;
    message: string;
    fileName?: string;
  };
}

export function VideoPreview({ project, playerRef, processing }: Props) {
  const hasVideo = !!(project.sourceVideo || project.editedVideo);

  const videoCacheKey = project.editedVideo || project.sourceVideo || "";

  const inputProps = useMemo(
    () => ({
      videoSrc: hasVideo
        ? `${api.videoUrl(project.id)}?v=${encodeURIComponent(videoCacheKey)}`
        : "",
      subtitles: project.subtitles,
      subtitleStyle: project.subtitleStyle || "word-pop",
      backgroundAudioSrc: project.backgroundAudio.file
        ? api.backgroundAudioUrl(project.id)
        : null,
      backgroundAudioVolume: project.backgroundAudio.volume,
      backgroundAudioLoop: project.backgroundAudio.loop,
      originalAudioVolume: project.originalAudioVolume,
      width: project.format.width,
      height: project.format.height,
      fps: project.format.fps,
      durationMs: project.durationMs || 30000,
    }),
    [project, hasVideo, videoCacheKey]
  );

  const durationInFrames = Math.max(
    1,
    Math.ceil((inputProps.durationMs / 1000) * inputProps.fps)
  );

  const playerKey = `${project.id}-${videoCacheKey}-${subtitlesFingerprint(project.subtitles)}-${project.durationMs}-${project.subtitleStyle}`;

  if (!hasVideo) {
    return (
      <div className="relative flex h-full min-h-[480px] items-center justify-center rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/50">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-zinc-800/80">
            <svg className="h-10 w-10 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </div>
          <p className="text-zinc-400">Arrastra un video o haz clic en Subir</p>
          <p className="mt-1 text-xs text-zinc-600">MP4 · MOV · WebM</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto w-full max-w-[360px]">
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl">
        <Player
          key={playerKey}
          ref={playerRef}
          component={ReelsComposition}
          inputProps={inputProps}
          durationInFrames={durationInFrames}
          compositionWidth={project.format.width}
          compositionHeight={project.format.height}
          fps={project.format.fps}
          style={{ width: "100%", aspectRatio: "9/16" }}
          controls
          acknowledgeRemotionLicense
          id={REELS_COMPOSITION_ID}
          initiallyMuted={false}
        />
      </div>

      {processing?.active && (
        <ProcessingOverlay
          step={processing.step}
          progress={processing.progress}
          message={processing.message}
          fileName={processing.fileName}
        />
      )}
    </div>
  );
}
