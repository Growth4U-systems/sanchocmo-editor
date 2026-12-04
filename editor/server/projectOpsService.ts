/**
 * Operaciones sobre un proyecto guardado — la puerta de los agentes externos
 * (MCP / Claude Code en terminal). Ejecuta las mismas tools puras que el chat
 * del editor (`timelineTools.ts`) directamente sobre project.json, por escena
 * y por id de clip, para que el editor abierto solo tenga que recargar.
 */
import { z } from "zod";
import type { Clip } from "../src/compositions/DynamicSequence.js";
import { runTimelineTool, describeProject } from "../src/editor/actions/timelineTools.js";
import { resyncTransitions } from "../src/editor/utils/clipTransitions.js";
import { resyncCaptions } from "../src/editor/utils/captions.js";
import { resyncSeparatedAudio, clipsForRenderWithTrackState, parseTrackState } from "../src/editor/utils/timelineExtras.js";
import { resolveRenderPreset, DEFAULT_RENDER_PRESET_ID } from "../src/editor/utils/renderPresets.js";
import { calcTotal, FPS } from "../src/editor/utils/constants.js";
import { inspectTimeline, type QualityIssue } from "../src/registry/qualityChecks.js";
import { validateClipProps } from "../src/registry/clipSchema.js";
import { inspectCraft } from "../src/registry/craftRubric.js";
import { MOTION_STYLES, MOTION_STYLE_IDS, resolveMotionStyle } from "../src/registry/motionStyle.js";
import { CLIP_META } from "../src/registry/clipMeta.js";
import { findMissingMedia, resolveLocalMediaPath } from "./mediaCheck.js";
import { probeMediaDurationSec } from "./ffmpegUtils.js";
import { ensureSfx } from "./sfxService.js";
import { readProject, readProjectRevision, writeProject, type ProjectPayload, type ProjectSaveBody } from "./workspaceService.js";

export type ProjectOp = { name: string; args?: unknown };
export type OpResult = { name: string; summary: string; data?: unknown; readOnly?: boolean };

/** El proyecto cambió en disco desde la revisión que conocía quien escribe. */
export class RevisionConflictError extends Error {
  constructor(public revision: string | null) {
    super("El proyecto ha cambiado desde la revisión indicada. Vuelve a leerlo antes de escribir.");
  }
}

/** Una operación del lote falló: no se ha escrito nada. */
export class OpError extends Error {
  constructor(public index: number, public op: string, message: string) {
    super(`Operación ${index + 1} (${op}): ${message}`);
  }
}

const setMotionStyleSchema = z.object({
  preset: z.enum(MOTION_STYLE_IDS as [string, ...string[]]).describe(
    Object.values(MOTION_STYLES).map(s => `${s.id}: ${s.description}`).join(" · ")),
});

/** Operaciones que actúan sobre el proyecto, no sobre los clips de una escena. Se anuncian junto a las de timeline. */
export const PROJECT_OPS = [{
  name: "setMotionStyle",
  description: "Elige la dirección de arte del movimiento del proyecto: las curvas, duraciones y escalonado que usan POR DEFECTO las capas animadas que se creen después (no cambia las existentes). Elígela una vez, según el tono del vídeo, antes de animar.",
  input_schema: z.toJSONSchema(setMotionStyleSchema),
}] as const;

export type SceneRef = { id: string | null; name: string; clips: Clip[]; active: boolean };

/** Escenas del proyecto; los proyectos antiguos sin escenas se ven como una sola. */
export function projectScenes(project: ProjectPayload): SceneRef[] {
  const top = (Array.isArray(project.clips) ? project.clips : []) as Clip[];
  const scenes = Array.isArray(project.scenes) ? project.scenes : [];
  if (!scenes.length) return [{ id: null, name: "Principal", clips: top, active: true }];
  const activeId = scenes.some(s => s.id === project.activeSceneId) ? project.activeSceneId : scenes[0]!.id;
  return scenes.map(s => {
    const active = s.id === activeId;
    const clips = (Array.isArray(s.clips) ? s.clips : []) as Clip[];
    // Igual que el editor al abrir: la escena manda, salvo que esté vacía.
    return { id: s.id, name: s.name, active, clips: active && !clips.length ? top : clips };
  });
}

export function pickScene(project: ProjectPayload, sceneId?: string): SceneRef {
  const scenes = projectScenes(project);
  if (!sceneId) return scenes.find(s => s.active) ?? scenes[0]!;
  const scene = scenes.find(s => s.id === sceneId);
  if (!scene) throw new Error(`No existe la escena "${sceneId}". Escenas: ${scenes.map(s => `${s.id ?? "-"} (${s.name})`).join(", ")}`);
  return scene;
}

function describeError(e: unknown): string {
  if (e instanceof z.ZodError) return e.issues.map(i => `${i.path.join(".") || "args"}: ${i.message}`).join("; ");
  return e instanceof Error ? e.message : String(e);
}

/** Completa lo que una tool pura no puede saber: que el archivo existe y cuánto dura. */
function prepareArgs(op: ProjectOp): unknown {
  if (op.name === "addSfx") ensureSfx();
  if (op.name !== "addMediaClip" || !op.args || typeof op.args !== "object") return op.args ?? {};
  const args = op.args as { kind?: string; url?: unknown; durationSec?: number; startAtSec?: number };
  if (typeof args.url !== "string") return args;
  const file = resolveLocalMediaPath(args.url);
  if (!file) throw new Error(`No existe ningún asset en ${args.url}. Usa una url de la lista de assets del proyecto.`);
  if (args.durationSec != null || args.kind === "image") return args;
  const sec = probeMediaDurationSec(file);
  return sec ? { ...args, durationSec: Math.max(1, sec - (args.startAtSec ?? 0)) } : args;
}

/**
 * Aplica un lote de operaciones a una escena. Todo o nada: si una falla, lanza
 * `OpError` con su posición y el proyecto original queda intacto.
 */
export function applyOpsToProject(project: ProjectPayload, ops: ProjectOp[], sceneId?: string): {
  project: ProjectPayload; sceneId: string | null; changed: boolean; results: OpResult[];
} {
  const scene = pickScene(project, sceneId);
  let clips = scene.clips;
  let motionStyle = project.motionStyle;
  const results: OpResult[] = [];
  ops.forEach((op, index) => {
    try {
      // Operación de proyecto (no de clips): la dirección de arte.
      if (op.name === PROJECT_OPS[0].name) {
        const { preset } = setMotionStyleSchema.parse(op.args ?? {});
        motionStyle = { preset };
        results.push({ name: op.name, summary: `Dirección de arte: ${resolveMotionStyle(preset).label}` });
        return;
      }
      const r = runTimelineTool(op.name, clips, prepareArgs(op), { motionStyle: resolveMotionStyle(motionStyle) });
      // Mismo resync que `applyClips` en el editor tras cada cambio.
      if (!r.readOnly) clips = resyncSeparatedAudio(resyncCaptions(resyncTransitions(r.clips)));
      results.push({ name: op.name, summary: r.summary, ...(r.data !== undefined ? { data: r.data } : {}), ...(r.readOnly ? { readOnly: true } : {}) });
    } catch (e) {
      throw new OpError(index, String(op?.name), describeError(e));
    }
  });
  const changed = clips !== scene.clips || motionStyle !== project.motionStyle;
  if (!changed) return { project, sceneId: scene.id, changed, results };
  const scenes = project.scenes?.length
    ? project.scenes.map(s => (s.id === scene.id ? { ...s, clips } : s))
    : project.scenes;
  return {
    project: { ...project, scenes, clips: scene.active ? clips : project.clips, motionStyle },
    sceneId: scene.id, changed, results,
  };
}

export function saveBodyOf(p: ProjectPayload): ProjectSaveBody {
  return {
    name: p.name, clips: p.clips, scenes: p.scenes, activeSceneId: p.activeSceneId,
    customElements: p.customElements, trackNames: p.trackNames, trackState: p.trackState,
    bookmarks: p.bookmarks, renderPresetId: p.renderPresetId, skills: p.skills,
    aiContext: p.aiContext, chat: p.chat, motionStyle: p.motionStyle,
  };
}

// Un lote a la vez por proyecto: leer-modificar-escribir no debe intercalarse.
const queues = new Map<string, Promise<unknown>>();
export function serialized<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const run = (queues.get(id) ?? Promise.resolve()).then(fn, fn);
  const tail = run.catch(() => {});
  queues.set(id, tail);
  void tail.then(() => { if (queues.get(id) === tail) queues.delete(id); });
  return run;
}

export function runProjectOps(id: string, input: { ops: ProjectOp[]; sceneId?: string; baseRevision?: string; dryRun?: boolean }) {
  return serialized(id, async () => {
    const project = await readProject(id);
    const revision = await readProjectRevision(project.dir);
    if (input.baseRevision && input.baseRevision !== revision) throw new RevisionConflictError(revision);
    const { dir, ...payload } = project;
    const applied = applyOpsToProject(payload, input.ops, input.sceneId);
    const sceneClips = pickScene(applied.project, applied.sceneId ?? undefined).clips;
    // Estructura (errores que impiden exportar) y oficio (avisos de calidad), por separado.
    const review = { issues: sceneIssues(sceneClips), craft: inspectCraft(sceneClips, sizeOf(applied.project)) };
    if (!applied.changed || input.dryRun) {
      return { revision, sceneId: applied.sceneId, changed: false, dryRun: !!input.dryRun, results: applied.results, ...review };
    }
    await writeProject(id, saveBodyOf(applied.project), dir, { keepAutosave: true });
    return { revision: await readProjectRevision(dir), sceneId: applied.sceneId, changed: true, dryRun: false, results: applied.results, ...review };
  });
}

/** Sustituye los clips de una escena y guarda (conservando el autoguardado del editor). */
export async function writeSceneClips(project: ProjectPayload & { dir: string }, scene: SceneRef, clips: Clip[]): Promise<string | null> {
  const { dir, ...payload } = project;
  const synced = resyncSeparatedAudio(resyncCaptions(resyncTransitions(clips)));
  const scenes = payload.scenes?.length ? payload.scenes.map(s => (s.id === scene.id ? { ...s, clips: synced } : s)) : payload.scenes;
  await writeProject(payload.id, saveBodyOf({ ...payload, scenes, clips: scene.active ? synced : payload.clips }), dir, { keepAutosave: true });
  return readProjectRevision(dir);
}

/** Comprobaciones deterministas de una escena: estructura, media en disco y contrato de props. */
export function sceneIssues(clips: Clip[]): QualityIssue[] {
  const issues = inspectTimeline(clips);
  for (const m of findMissingMedia(clips)) {
    issues.push({ clipId: m.clipId, level: "error", message: `El archivo ${m.url} no existe en disco.` });
  }
  for (const c of clips) {
    if (!c || !CLIP_META[c.type] || !c.props || typeof c.props !== "object") continue;
    // Las claves `_…` son vínculos internos entre clips, no parte del contrato.
    const props = Object.fromEntries(Object.entries(c.props).filter(([k]) => !k.startsWith("_")));
    try { validateClipProps(c.type, props); } catch (e) {
      issues.push({ clipId: c.id, level: "warning", message: `Props fuera del contrato del tipo: ${describeError(e).slice(0, 300)}` });
    }
  }
  return issues;
}

export async function lintProject(id: string, sceneId?: string) {
  const { dir, ...project } = await readProject(id);
  const scenes = sceneId ? [pickScene(project, sceneId)] : projectScenes(project);
  const size = sizeOf(project);
  const report = scenes.map(s => ({ sceneId: s.id, name: s.name, issues: sceneIssues(s.clips), craft: inspectCraft(s.clips, size) }));
  const all = report.flatMap(s => s.issues);
  return {
    revision: await readProjectRevision(dir),
    errors: all.filter(i => i.level === "error").length,
    warnings: all.filter(i => i.level === "warning").length,
    craftWarnings: report.reduce((n, s) => n + s.craft.length, 0),
    scenes: report,
  };
}

function sizeOf(project: ProjectPayload) {
  const preset = resolveRenderPreset(project.renderPresetId ?? DEFAULT_RENDER_PRESET_ID);
  return { id: preset.id, width: preset.width, height: preset.height, aspect: preset.aspect };
}

/** Vista compacta para un agente: formato, escenas y los clips de una escena (en segundos). */
export async function projectState(id: string, sceneId?: string) {
  const { dir, ...project } = await readProject(id);
  const scene = pickScene(project, sceneId);
  return {
    id: project.id, name: project.name, dir,
    revision: await readProjectRevision(dir),
    fps: FPS,
    format: sizeOf(project),
    motionStyle: resolveMotionStyle(project.motionStyle).id,
    aiContext: project.aiContext || undefined,
    trackNames: project.trackNames,
    bookmarks: project.bookmarks?.length ? project.bookmarks : undefined,
    scenes: projectScenes(project).map(s => ({
      id: s.id, name: s.name, active: s.active, clipCount: s.clips.length,
      totalSec: s.clips.length ? Math.round((calcTotal(s.clips) / FPS) * 100) / 100 : 0,
    })),
    scene: { id: scene.id, name: scene.name, ...describeProject(scene.clips) },
  };
}

/** Clips y tamaño con los que renderizar fotogramas de una escena, tal como se exportaría. */
export async function stillsInput(id: string, sceneId?: string) {
  const { dir, ...project } = await readProject(id);
  const scene = pickScene(project, sceneId);
  const { width, height } = sizeOf(project);
  return {
    revision: await readProjectRevision(dir),
    sceneId: scene.id,
    sceneClips: scene.clips,
    clips: clipsForRenderWithTrackState(scene.clips, parseTrackState(project.trackState)),
    totalFrames: calcTotal(scene.clips),
    width, height,
  };
}
