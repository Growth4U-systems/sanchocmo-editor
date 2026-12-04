import type { Clip } from "../../compositions/DynamicSequence";
import { uid, calcTotal } from "./constants";
import { cloneClips } from "../actions/commands";

export type ProjectScene = {
  id: string;
  name: string;
  clips: Clip[];
};

export const DEFAULT_SCENE_NAME = "Principal";

export function normalizeProjectScenes(data: {
  clips?: Clip[];
  scenes?: ProjectScene[];
  activeSceneId?: string;
}): { scenes: ProjectScene[]; activeSceneId: string; activeClips: Clip[] } {
  if (Array.isArray(data.scenes) && data.scenes.length > 0) {
    const scenes = data.scenes.map(s => ({
      id: s.id || uid(),
      name: s.name?.trim() || DEFAULT_SCENE_NAME,
      clips: Array.isArray(s.clips) ? s.clips : [],
    }));
    const activeSceneId = data.activeSceneId && scenes.some(s => s.id === data.activeSceneId)
      ? data.activeSceneId
      : scenes[0]!.id;
    const active = scenes.find(s => s.id === activeSceneId) ?? scenes[0]!;
    return { scenes, activeSceneId, activeClips: active.clips };
  }

  const id = uid();
  const clips = data.clips ?? [];
  return {
    scenes: [{ id, name: DEFAULT_SCENE_NAME, clips: cloneClips(clips) }],
    activeSceneId: id,
    activeClips: clips,
  };
}

export function syncSceneClips(
  scenes: ProjectScene[],
  activeSceneId: string,
  clips: Clip[],
): ProjectScene[] {
  return scenes.map(s => (s.id === activeSceneId ? { ...s, clips: cloneClips(clips) } : s));
}

export function createScene(name?: string, index = 0): ProjectScene {
  return {
    id: uid(),
    name: name?.trim() || `Escena ${index + 1}`,
    clips: [],
  };
}

/**
 * Clona los clips de una escena con IDs nuevos (evita colisiones con la
 * escena original) y revincula las referencias internas entre clips de la
 * misma escena (transición ↔ sus dos vecinos, vídeo ↔ audio separado) para
 * que la copia quede tan funcional como el original, no con vínculos
 * apuntando a IDs que ya no existen en la nueva escena.
 */
function cloneSceneClipsWithNewIds(clips: Clip[]): Clip[] {
  const idMap = new Map(clips.map(c => [c.id, uid()]));
  const remap = (value: unknown): unknown =>
    typeof value === "string" && idMap.has(value) ? idMap.get(value) : value;
  return clips.map(c => ({
    ...c,
    id: idMap.get(c.id)!,
    props: {
      ...c.props,
      ...(c.props._leftClipId !== undefined ? { _leftClipId: remap(c.props._leftClipId) } : {}),
      ...(c.props._rightClipId !== undefined ? { _rightClipId: remap(c.props._rightClipId) } : {}),
      ...(c.props._linkedAudioId !== undefined ? { _linkedAudioId: remap(c.props._linkedAudioId) } : {}),
      ...(c.props._fromVideoId !== undefined ? { _fromVideoId: remap(c.props._fromVideoId) } : {}),
    },
  }));
}

export function duplicateScene(scene: ProjectScene): ProjectScene {
  return {
    id: uid(),
    name: `${scene.name} (copia)`,
    clips: cloneSceneClipsWithNewIds(scene.clips),
  };
}

/**
 * Concatena los clips de todas las escenas en una sola timeline continua para
 * exportar "Todo el proyecto" (T08 item 4 / T11 item 2 — antes "Exportar MP4"
 * solo exportaba la escena activa, en silencio, sin ninguna opción de elegir
 * ni ninguna indicación de que las demás escenas quedaban fuera). Cada escena
 * se desplaza al frame donde termina la anterior (`calcTotal`, mismo cálculo
 * de duración que ya usa el resto del editor). Los ids se prefijan por escena
 * para no colisionar entre escenas, y las referencias internas entre clips de
 * la MISMA escena (transición↔vecinos, vídeo↔audio separado) se re-mapean a
 * los nuevos ids — mismo patrón ya usado en `cloneSceneClipsWithNewIds` para
 * que las relaciones sigan siendo válidas en el resultado combinado.
 */
export function flattenScenesForExport(scenes: ProjectScene[]): Clip[] {
  const result: Clip[] = [];
  let offset = 0;
  for (const scene of scenes) {
    const idMap = new Map(scene.clips.map(c => [c.id, `${scene.id}:${c.id}`]));
    const remap = (value: unknown): unknown =>
      typeof value === "string" && idMap.has(value) ? idMap.get(value) : value;
    for (const c of scene.clips) {
      result.push({
        ...c,
        id: idMap.get(c.id)!,
        startFrame: c.startFrame + offset,
        props: {
          ...c.props,
          ...(c.props._leftClipId !== undefined ? { _leftClipId: remap(c.props._leftClipId) } : {}),
          ...(c.props._rightClipId !== undefined ? { _rightClipId: remap(c.props._rightClipId) } : {}),
          ...(c.props._linkedAudioId !== undefined ? { _linkedAudioId: remap(c.props._linkedAudioId) } : {}),
          ...(c.props._fromVideoId !== undefined ? { _fromVideoId: remap(c.props._fromVideoId) } : {}),
        },
      });
    }
    offset += calcTotal(scene.clips);
  }
  return result;
}

/** Escenas sugeridas para plantilla lección */
export const LESSON_SCENE_NAMES = ["Intro", "Teoría", "Ejercicio", "Outro"] as const;

export function createLessonScenes(): ProjectScene[] {
  return LESSON_SCENE_NAMES.map((name, i) => createScene(name, i));
}
