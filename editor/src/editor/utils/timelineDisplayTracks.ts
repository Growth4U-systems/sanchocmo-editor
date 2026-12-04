import type { Clip } from "../../compositions/DynamicSequence";

export type DisplayTrack =
  | { kind: "clip"; clipTrack: number; label: string }
  | { kind: "videoAudio"; label: string };

export function hasVideoAudioLane(clips: Clip[]): boolean {
  return clips.some(c => {
    if (c.type !== "video") return false;
    return Boolean(c.props.src || c.props.serverSrc);
  });
}

/** Filas visuales de la timeline (inserta «Audio · vídeo» justo debajo de la pista Vídeo). */
export function buildDisplayTracks(
  trackNames: Record<number, string>,
  clips: Clip[],
): DisplayTrack[] {
  const withAudio = hasVideoAudioLane(clips);
  const indices = Object.keys(trackNames)
    .map(Number)
    .filter(n => Number.isFinite(n))
    .sort((a, b) => a - b);
  const maxTrack = indices.length ? Math.max(...indices) : 0;

  const rows: DisplayTrack[] = [];
  for (let t = 0; t <= maxTrack; t++) {
    rows.push({
      kind: "clip",
      clipTrack: t,
      label: trackNames[t] ?? (t === 0 ? "Vídeo" : t === 1 ? "Marca" : `Gráfico ${t - 1}`),
    });
    if (t === 0 && withAudio) {
      rows.push({ kind: "videoAudio", label: "Audio · vídeo" });
    }
  }
  return rows;
}

export function clipTrackToDisplayRow(clipTrack: number, rows: DisplayTrack[]): number {
  const idx = rows.findIndex(r => r.kind === "clip" && r.clipTrack === clipTrack);
  return idx >= 0 ? idx : 0;
}

export function displayRowToClipTrack(row: number, rows: DisplayTrack[]): number | null {
  const entry = rows[row];
  if (!entry || entry.kind === "videoAudio") return null;
  return entry.clipTrack;
}

export function isVideoAudioDisplayRow(row: number, rows: DisplayTrack[]): boolean {
  return rows[row]?.kind === "videoAudio";
}
