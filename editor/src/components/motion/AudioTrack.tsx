import { Audio, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export type AudioTrackProps = {
  src: string;
  volume?: number;
  startFrom?: number;
  fadeIn?: number;
  fadeOut?: number;
};

const FPS = 30;

export const AudioTrack: React.FC<AudioTrackProps> = ({
  src,
  volume = 1,
  startFrom = 0,
  fadeIn = 0,
  fadeOut = 0,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  let vol = volume;

  if (fadeIn > 0) {
    vol = Math.min(
      vol,
      interpolate(frame, [0, fadeIn], [0, volume], { extrapolateRight: "clamp" }),
    );
  }

  if (fadeOut > 0) {
    const fadeStart = Math.max(0, durationInFrames - fadeOut);
    vol = Math.min(
      vol,
      interpolate(frame, [fadeStart, durationInFrames], [volume, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }),
    );
  }

  return (
    <Audio
      src={src}
      volume={vol}
      startFrom={Math.round(startFrom * FPS)}
    />
  );
};
