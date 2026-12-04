/**
 * Operaciones de proyecto que necesitan analizar el archivo de vídeo
 * (transcribir, detectar silencios): no pueden ser tools puras de timeline,
 * pero acaban igual — clips nuevos escritos en project.json por escena.
 */
import fsp from "fs/promises";
import path from "path";
import { createHash } from "crypto";
import type { Clip } from "../src/compositions/DynamicSequence.js";
import { generateWordCaptionClips } from "../src/editor/utils/captions.js";
import { computeSilenceRemoval, sourceSilencesToFrameRanges } from "../src/editor/utils/silenceRemoval.js";
import { FPS } from "../src/editor/utils/constants.js";
import { estimateWords, markEmphasis, type TimedWord } from "../src/utils/wordTiming.js";
import { validateClipProps } from "../src/registry/clipSchema.js";
import { detectSilences } from "./ffmpegUtils.js";
import { resolveLocalMediaPath } from "./mediaCheck.js";
import { transcribeLocal, type TranscribePayload } from "./transcribeService.js";
import { readProject } from "./workspaceService.js";
import { pickScene, serialized, writeSceneClips } from "./projectOpsService.js";

const sourceOf = (clip: Clip): string => String(clip.props.serverSrc || clip.props.src || "");

function videoClips(clips: Clip[], clipIds?: string[]): Clip[] {
  return clips.filter(c => c.type === "video" && sourceOf(c) && (!clipIds?.length || clipIds.includes(c.id)));
}

/**
 * Transcripción de un archivo, guardada junto al proyecto: volver a subtitular
 * tras recortar o cortar silencios no vuelve a pasar por Whisper.
 */
async function cachedTranscript(projectDir: string, file: string): Promise<TranscribePayload> {
  const stat = await fsp.stat(file);
  const key = createHash("sha1").update(`${file}|${stat.size}|${stat.mtimeMs}`).digest("hex").slice(0, 20);
  const cacheFile = path.join(projectDir, ".cache", "transcripts", `${key}.json`);
  try {
    const cached = JSON.parse(await fsp.readFile(cacheFile, "utf-8")) as TranscribePayload;
    if (Array.isArray(cached.segmentos)) return cached;
  } catch { /* sin caché todavía */ }
  const transcript = await transcribeLocal(file);
  await fsp.mkdir(path.dirname(cacheFile), { recursive: true });
  await fsp.writeFile(cacheFile, JSON.stringify(transcript));
  return transcript;
}

/** Subtítulos palabra a palabra para los vídeos de una escena (sustituye los que ya tuvieran). */
export function captionProject(id: string, input: { sceneId?: string; clipIds?: string[]; style?: Record<string, unknown>; track?: number }) {
  return serialized(id, async () => {
    const project = await readProject(id);
    const scene = pickScene(project, input.sceneId);
    const videos = videoClips(scene.clips, input.clipIds);
    if (!videos.length) throw new Error("La escena no tiene clips de vídeo que subtitular.");
    const style = input.style ? validateClipProps("wordcaptions", input.style) : {};

    const wordsByFile = new Map<string, TimedWord[]>();
    const captions: Clip[] = [];
    for (const video of videos) {
      const file = resolveLocalMediaPath(sourceOf(video));
      if (!file) throw new Error(`El vídeo del clip "${video.id}" no está en disco (${sourceOf(video)}).`);
      if (!wordsByFile.has(file)) {
        const transcript = await cachedTranscript(project.dir, file);
        wordsByFile.set(file, markEmphasis(transcript.palabras?.length ? transcript.palabras : estimateWords(transcript.segmentos)));
      }
      captions.push(...generateWordCaptionClips([video], wordsByFile.get(file)!, input.track ?? 3, style));
    }
    if (!captions.length) throw new Error("No se detectó habla en los tramos de vídeo de la escena.");

    const replaced = new Set(videos.map(v => v.id));
    const kept = scene.clips.filter(c => !(c.type === "wordcaptions" && replaced.has(String(c.props._captionOfClipId))));
    const revision = await writeSceneClips(project, scene, [...kept, ...captions]);
    return {
      revision, sceneId: scene.id,
      captions: captions.map(c => ({ clipId: c.id, videoClipId: c.props._captionOfClipId, words: (c.props.words as TimedWord[]).length })),
      text: [...wordsByFile.values()].flat().map(w => w.text).join(" ").slice(0, 4000),
    };
  });
}

/** Quita los silencios de los vídeos de una escena, desplazando el resto de clips para que sigan en su sitio. */
export function removeProjectSilences(id: string, input: { sceneId?: string; clipIds?: string[]; noiseDb?: number; minSilenceSec?: number }) {
  return serialized(id, async () => {
    const project = await readProject(id);
    const scene = pickScene(project, input.sceneId);
    const videos = videoClips(scene.clips, input.clipIds).filter(c => !c.locked);
    if (!videos.length) throw new Error("La escena no tiene clips de vídeo desbloqueados.");

    let clips = scene.clips;
    let cuts = 0;
    let removedFrames = 0;
    for (const original of videos) {
      const video = clips.find(c => c.id === original.id);
      const file = video && resolveLocalMediaPath(sourceOf(video));
      if (!video || !file) continue;
      const silences = await detectSilences(file, { noiseDb: input.noiseDb, minSilenceSec: input.minSilenceSec });
      const result = computeSilenceRemoval(clips, video.id, sourceSilencesToFrameRanges(video, silences, FPS), FPS);
      if (!result.cuts) continue;
      clips = result.clips;
      cuts += result.cuts;
      removedFrames += result.removedFrames;
    }
    if (!cuts) return { revision: null, sceneId: scene.id, changed: false, cuts: 0, removedSec: 0 };
    const revision = await writeSceneClips(project, scene, clips);
    return { revision, sceneId: scene.id, changed: true, cuts, removedSec: Math.round((removedFrames / FPS) * 100) / 100 };
  });
}
