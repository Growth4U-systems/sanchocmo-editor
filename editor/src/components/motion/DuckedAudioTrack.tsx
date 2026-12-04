import React from "react";
import { useCurrentFrame } from "remotion";
import type { Clip } from "../../compositions/DynamicSequence";
import { effectiveMusicVolume, getAudioRole } from "../../compositions/audioMix";
import { AudioTrack, type AudioTrackProps } from "./AudioTrack";

type Props = AudioTrackProps & {
  clip: Clip;
  allClips: Clip[];
};

export const DuckedAudioTrack: React.FC<Props> = ({
  clip,
  allClips,
  volume = 1,
  ...rest
}) => {
  const localFrame = useCurrentFrame();
  const compositionFrame = clip.startFrame + localFrame;
  const role = getAudioRole(clip.props);
  const duckLevel = typeof clip.props.duckLevel === "number" ? clip.props.duckLevel : 0.3;

  const effectiveVol = role === "musica"
    ? effectiveMusicVolume(volume, allClips, compositionFrame, duckLevel)
    : volume;

  return <AudioTrack {...rest} volume={effectiveVol} />;
};
