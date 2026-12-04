import fs from "fs";
import path from "path";
import { renderMedia, selectComposition } from "@remotion/renderer";
import type { Clip } from "../src/compositions/DynamicSequence.js";
import { prepareClipsForExport } from "../src/compositions/normalizeClipsForRender.js";
import { calcTotal } from "../src/editor/utils/constants.js";
import { inspectTimeline } from "../src/registry/qualityChecks.js";
import { findMissingMedia, formatMissingMediaError } from "./mediaCheck.js";
import { cleanupPartialRender } from "./ffmpegUtils.js";
import {
  clipsForRenderWithTrackState,
  parseTrackState,
} from "../src/editor/utils/timelineExtras.js";
import {
  DEFAULT_RENDER_PRESET_ID,
  resolveRenderPreset,
} from "../src/editor/utils/renderPresets.js";
import { readProject } from "./workspaceService.js";

export type BatchRenderResult = {
  projectId: string;
  name?: string;
  filename?: string;
  downloadUrl?: string;
  error?: string;
};

export type BatchProgress = {
  projectId: string;
  projectIndex: number;
  projectTotal: number;
  pct: number;
};

import { prepareClipsForRender } from "./videoSpeedService.js";

function prepareExportClips(clips: Clip[], mediaBaseUrl?: string): Clip[] {
  return prepareClipsForExport(clips, mediaBaseUrl);
}

export async function prepareExportClipsForRender(clips: Clip[], mediaBaseUrl?: string): Promise<Clip[]> {
  const speedAdjusted = await prepareClipsForRender(prepareExportClips(clips, mediaBaseUrl));
  return speedAdjusted as Clip[];
}

export async function renderProjectBatch(
  serveUrl: string,
  projectIds: string[],
  renderDir: string,
  renderUrlFor: (filename: string) => string,
  onProgress?: (info: BatchProgress) => void,
  options?: { presetOverrideId?: string; mediaBaseUrl?: string },
): Promise<BatchRenderResult[]> {
  const results: BatchRenderResult[] = [];

  for (let i = 0; i < projectIds.length; i++) {
    const projectId = projectIds[i]!.trim();
    if (!projectId) continue;

    let outputLocation: string | undefined;
    try {
      const project = await readProject(projectId);
      const trackState = parseTrackState(project.trackState);
      const exportClips = await prepareExportClipsForRender(
        clipsForRenderWithTrackState((project.clips ?? []) as Clip[], trackState),
        options?.mediaBaseUrl,
      );
      const qualityErrors = inspectTimeline(exportClips).filter(i => i.level === "error");
      if (qualityErrors.length) {
        throw new Error(qualityErrors.map(i => `${i.clipId}: ${i.message}`).join(" "));
      }
      const missingMedia = findMissingMedia(exportClips);
      if (missingMedia.length) throw new Error(formatMissingMediaError(missingMedia));

      const totalFrames = calcTotal(exportClips);
      const preset = resolveRenderPreset(
        options?.presetOverrideId ?? project.renderPresetId ?? DEFAULT_RENDER_PRESET_ID,
      );
      const inputProps = { clips: exportClips, totalFrames };

      const composition = await selectComposition({
        serveUrl,
        id: "DynamicSequence",
        inputProps,
      });
      const compositionForRender = {
        ...composition,
        width: preset.width,
        height: preset.height,
      };

      const safeName = (project.name ?? projectId).replace(/[^\w-]+/g, "_").slice(0, 40);
      const filename = `${safeName}_${preset.width}x${preset.height}_${Date.now()}.mp4`;
      fs.mkdirSync(renderDir, { recursive: true });
      outputLocation = path.join(renderDir, filename);

      await renderMedia({
        composition: compositionForRender,
        serveUrl,
        codec: "h264",
        outputLocation,
        inputProps,
        onProgress: ({ progress }) => {
          onProgress?.({
            projectId,
            projectIndex: i,
            projectTotal: projectIds.length,
            pct: Math.round(progress * 100),
          });
        },
      });

      results.push({
        projectId,
        name: project.name,
        filename,
        downloadUrl: renderUrlFor(filename),
      });
      console.log(`\n✅ Batch render: ${project.name ?? projectId} → ${filename}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`\n[render-batch] ${projectId}:`, message);
      if (outputLocation) await cleanupPartialRender(outputLocation);
      results.push({ projectId, error: message });
    }
  }

  return results;
}
