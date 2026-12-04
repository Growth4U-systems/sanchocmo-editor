import React, { useMemo, useState } from "react";
import { Player, Thumbnail } from "@remotion/player";
import { DynamicSequence } from "../compositions/DynamicSequence";
import { useEditorBrand } from "./brandStore";
import type { Clip } from "../compositions/DynamicSequence";
import {
  clipsForEditorPreview,
  clipsForIaPanelPreview,
  EDITOR_PREVIEW_HEIGHT,
  EDITOR_PREVIEW_WIDTH,
  getPreviewFrame,
  IA_PREVIEW_HEIGHT,
  IA_PREVIEW_WIDTH,
} from "./utils/iaPreviewClip";

type PreviewVariant = "default" | "ia-panel" | "editor";

function resolvePreviewClips(clip: Clip, variant: PreviewVariant): Clip[] {
  if (variant === "default") return [clip];
  if (variant === "editor") return clipsForEditorPreview(clip);
  return clipsForIaPanelPreview(clip);
}

function resolveSize(variant: PreviewVariant, w?: number, h?: number) {
  if (variant === "ia-panel") return { width: IA_PREVIEW_WIDTH, height: IA_PREVIEW_HEIGHT };
  if (variant === "editor") return { width: EDITOR_PREVIEW_WIDTH, height: EDITOR_PREVIEW_HEIGHT };
  return { width: w ?? 1920, height: h ?? 1080 };
}

export function ClipLivePreview({
  clip,
  fps,
  compositionWidth = 1920,
  compositionHeight = 1080,
  label = "Vista previa",
  variant = "default",
}: {
  clip: Clip;
  fps: number;
  compositionWidth?: number;
  compositionHeight?: number;
  label?: string;
  variant?: PreviewVariant;
}) {
  const [live, setLive] = useState(false);
  const embedded = variant !== "default";
  const previewClips = useMemo(() => resolvePreviewClips(clip, variant), [clip, variant]);
  const totalFrames = Math.max(1, clip.durationFrames);
  const frameToDisplay = getPreviewFrame(totalFrames);
  const { width, height } = resolveSize(variant, compositionWidth, compositionHeight);
  const brand = useEditorBrand();
  const inputProps = useMemo(() => ({ clips: previewClips, totalFrames, brand }), [previewClips, totalFrames, brand]);
  const previewKey = previewClips.map(c =>
    `${c.id}-${c.type}-${JSON.stringify(c.props)}-${JSON.stringify(c.transform ?? "")}`,
  ).join("|");

  const frameStyle: React.CSSProperties = {
    width: "100%",
    aspectRatio: `${width} / ${height}`,
    borderRadius: 8,
    overflow: "hidden",
    background: embedded ? "#17363C" : "#000",
  };

  return (
    <div className={`element-editor-preview${embedded ? " element-editor-preview--embedded" : ""}`}>
      {live ? (
        <Player
          key={`live-${previewKey}`}
          component={DynamicSequence as React.FC}
          inputProps={inputProps}
          durationInFrames={totalFrames}
          fps={fps}
          compositionWidth={width}
          compositionHeight={height}
          style={frameStyle}
          controls={false}
          loop
          autoPlay
          initialFrame={frameToDisplay}
          acknowledgeRemotionLicense
          errorFallback={({ error }) => (
            <div className="preview-error-fallback">Preview: {error.message}</div>
          )}
        />
      ) : (
        <Thumbnail
          key={`thumb-${previewKey}`}
          component={DynamicSequence as React.FC}
          inputProps={inputProps}
          durationInFrames={totalFrames}
          fps={fps}
          compositionWidth={width}
          compositionHeight={height}
          frameToDisplay={frameToDisplay}
          style={frameStyle}
          noSuspense
          errorFallback={({ error }) => (
            <div className="preview-error-fallback">Preview: {error.message}</div>
          )}
        />
      )}
      <div className="element-editor-preview-bar">
        {embedded ? (
          <button type="button" className="preview-mode-toggle" onClick={() => setLive(v => !v)}>
            {live ? "⏸ Foto" : "▶ Animar"}
          </button>
        ) : (
          label && <span className="element-editor-preview-label">{label}</span>
        )}
      </div>
    </div>
  );
}
