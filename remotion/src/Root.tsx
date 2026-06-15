import React from "react";
import { Composition, registerRoot } from "remotion";
import { ReelsComposition } from "./Composition";
import {
  REELS_COMPOSITION_ID,
  defaultReelsProps,
  type ReelsCompositionProps,
} from "./types";

export const RemotionRoot: React.FC = () => {
  const durationInFrames = Math.max(
    1,
    Math.ceil((defaultReelsProps.durationMs / 1000) * defaultReelsProps.fps)
  );

  return (
    <>
      <Composition
        id={REELS_COMPOSITION_ID}
        component={
          ReelsComposition as unknown as React.FC<Record<string, unknown>>
        }
        durationInFrames={durationInFrames}
        fps={defaultReelsProps.fps}
        width={defaultReelsProps.width}
        height={defaultReelsProps.height}
        defaultProps={defaultReelsProps as unknown as Record<string, unknown>}
        calculateMetadata={({
          props,
        }: {
          props: Record<string, unknown>;
        }) => {
          const p = props as unknown as ReelsCompositionProps;
          return {
            durationInFrames: Math.max(
              1,
              Math.ceil((p.durationMs / 1000) * p.fps)
            ),
            fps: p.fps,
            width: p.width,
            height: p.height,
          };
        }}
      />
    </>
  );
};

registerRoot(RemotionRoot);
