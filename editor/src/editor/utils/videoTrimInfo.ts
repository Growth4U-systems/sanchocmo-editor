import type { Clip } from "../../compositions/DynamicSequence";
import { FPS } from "./constants";

export type VideoTrimInfo = {
  sourceDurationSec: number | null;
  startAtSec: number;
  timelineDurationSec: number;
  sourceEndSec: number | null;
  playbackRate: number;
  sourceUsedSec: number;
};

export function computeVideoTrimInfo(clip: Clip, sourceDurationSec: number | null): VideoTrimInfo {
  const startAtSec = Number(clip.props.startAt) || 0;
  const timelineDurationSec = clip.durationFrames / FPS;
  const playbackRate = Math.min(4, Math.max(0.25, Number(clip.props.playbackRate) || 1));
  const sourceUsedSec = timelineDurationSec * playbackRate;
  const sourceEndSec = sourceDurationSec != null
    ? Math.min(sourceDurationSec, startAtSec + sourceUsedSec)
    : startAtSec + sourceUsedSec;

  return {
    sourceDurationSec,
    startAtSec,
    timelineDurationSec,
    sourceEndSec,
    playbackRate,
    sourceUsedSec,
  };
}

export function formatSec(sec: number): string {
  return `${sec.toFixed(2)}s`;
}
