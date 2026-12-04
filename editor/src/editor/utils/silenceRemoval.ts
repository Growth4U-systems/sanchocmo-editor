/**
 * Eliminación de silencios (Fase 5) — lógica pura, determinista, sin IA.
 *
 * Reconstruye el clip de vídeo principal como segmentos contiguos "a conservar"
 * (el complemento de los silencios), ajustando el punto de entrada de origen
 * (`props.startAt`) de cada segmento, y desplaza el resto de clips para mantener
 * la sincronía con el contenido del vídeo.
 */
import { shiftLayersInProps } from "../../compositions/motionLayers";
import type { Clip } from "../../compositions/DynamicSequence";
import { FPS, uid } from "./constants";

export type FrameRange = { fromF: number; toF: number };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Convierte silencios en segundos de origen a rangos de frames de la timeline. */
export function sourceSilencesToFrameRanges(
  videoClip: Clip,
  silencesSec: { start: number; end: number }[],
  fps = FPS,
): FrameRange[] {
  const Vs = videoClip.startFrame;
  const Ve = videoClip.startFrame + videoClip.durationFrames;
  const startAt = Number(videoClip.props.startAt) || 0;
  const frameForSource = (t: number) => Math.round(Vs + (t - startAt) * fps);
  return silencesSec
    .map(s => ({
      fromF: clamp(frameForSource(s.start), Vs, Ve),
      toF: clamp(frameForSource(s.end), Vs, Ve),
    }))
    .filter(r => r.toF - r.fromF >= 1);
}

/** Une rangos solapados/adyacentes y los ordena. */
function mergeRanges(ranges: FrameRange[]): FrameRange[] {
  const sorted = [...ranges].sort((a, b) => a.fromF - b.fromF);
  const out: FrameRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.fromF <= last.toF) {
      last.toF = Math.max(last.toF, r.toF);
    } else {
      out.push({ ...r });
    }
  }
  return out;
}

export type SilenceRemovalResult = {
  clips: Clip[];
  /** Frames eliminados en total. */
  removedFrames: number;
  /** Nº de silencios recortados. */
  cuts: number;
};

/**
 * Elimina los rangos de silencio del clip de vídeo indicado y cierra los huecos,
 * desplazando el resto de clips para conservar la sincronía.
 */
export function computeSilenceRemoval(
  clips: Clip[],
  videoId: string,
  ranges: FrameRange[],
  fps = FPS,
): SilenceRemovalResult {
  const V = clips.find(c => c.id === videoId);
  // Un vídeo bloqueado no se reestructura por un automatismo — mismo criterio que
  // el resto de mutaciones (auditoría de bloqueados, T01: "drag/ripple/Director/
  // imports y AUTOMATISMOS").
  if (!V || V.locked) return { clips, removedFrames: 0, cuts: 0 };

  const Vs = V.startFrame;
  const Ve = V.startFrame + V.durationFrames;
  const startAt = Number(V.props.startAt) || 0;

  const sil = mergeRanges(
    ranges
      .map(r => ({ fromF: clamp(r.fromF, Vs, Ve), toF: clamp(r.toF, Vs, Ve) }))
      .filter(r => r.toF - r.fromF >= 1),
  );
  if (!sil.length) return { clips, removedFrames: 0, cuts: 0 };

  // Segmentos a conservar (complemento de los silencios dentro del clip)
  const keeps: [number, number][] = [];
  let cursor = Vs;
  for (const r of sil) {
    if (r.fromF > cursor) keeps.push([cursor, r.fromF]);
    cursor = Math.max(cursor, r.toF);
  }
  if (cursor < Ve) keeps.push([cursor, Ve]);

  // Sub-clips de vídeo contiguos, con startAt de origen ajustado
  const videoSubs: Clip[] = [];
  let place = Vs;
  keeps.forEach(([ks, ke], i) => {
    const dur = ke - ks;
    videoSubs.push({
      ...V,
      id: i === 0 ? V.id : uid(),
      startFrame: place,
      durationFrames: dur,
      props: { ...shiftLayersInProps(V.props, -(ks - Vs), dur), startAt: startAt + (ks - Vs) / fps },
    });
    place += dur;
  });

  // Frames de silencio eliminados antes de un frame f (para desplazar otros clips)
  const removedBefore = (f: number): number =>
    sil.reduce((sum, r) => {
      if (f >= r.toF) return sum + (r.toF - r.fromF);
      if (f > r.fromF) return sum + (f - r.fromF);
      return sum;
    }, 0);

  const others = clips
    .filter(c => c.id !== videoId)
    .map(c => {
      if (c.locked) return c; // un clip bloqueado no se desplaza aunque el vídeo se recorte por silencios
      const shift = removedBefore(c.startFrame);
      return shift ? { ...c, startFrame: Math.max(0, c.startFrame - shift) } : c;
    });

  const removedFrames = sil.reduce((s, r) => s + (r.toF - r.fromF), 0);
  return { clips: [...videoSubs, ...others], removedFrames, cuts: sil.length };
}
