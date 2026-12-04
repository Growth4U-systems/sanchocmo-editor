import React, { useCallback, useMemo, useRef, useState } from "react";
import type { ProposalOverlay } from "../actions/proposalView";
import type { Clip } from "../../compositions/DynamicSequence";
import type { CustomElement } from "../customElements";
import type { DragZone } from "./types";
import { CLIP_META } from "../../registry";
import { MIN_CLIP_FRAMES, getTrackNames } from "../utils/constants";
import { TimelineThumb } from "./TimelineThumb";
import { TimelineWaveform } from "./TimelineWaveform";
import { waveformCacheKey } from "../utils/videoWaveform";
import {
  buildDisplayTracks,
  clipTrackToDisplayRow,
  displayRowToClipTrack,
  isVideoAudioDisplayRow,
} from "../utils/timelineDisplayTracks";
import type { TimelineBookmark, TrackStateMap } from "../utils/timelineExtras";
import { listKeyframeMarkers, moveKeyframesAt, shiftAnimations } from "../utils/keyframes";
import { shiftLayersInProps } from "../../compositions/motionLayers";
import { findStickerPreset } from "../../elements/stickerCatalog";
import type { ProjectScene } from "../utils/scenes";
import { TimelineSceneStrip } from "./TimelineSceneStrip";

const SNAP_PX = 8;
const PX_MIN = 1;
const PX_MAX = 20;
const DEFAULT_PX_PER_FRAME = 3;
const TRACK_H = 36;
const LABEL_W = 72;

type Props = {
  clips: Clip[];
  totalFrames: number;
  currentFrame: number;
  isPlaying: boolean;
  onSeek: (f: number) => void;
  selectedIds: Set<string>;
  onSelectSingle: (id: string) => void;
  onSelectToggle: (id: string) => void;
  onClearSelection: () => void;
  onUpdateClip: (id: string, patch: Partial<Clip>) => void;
  onApplyDragPatches?: (
    patches: Record<string, Partial<Clip>>,
    mode: "move" | "trim",
    clipId?: string,
  ) => void;
  rippleEditing?: boolean;
  onAddClip: (type: never, atFrame: number, trackIndex?: number) => void;
  onAddStickerPreset?: (preset: import("../../elements/stickerCatalog").StickerPreset, atFrame: number, trackIndex?: number) => void;
  onAddAssetClip: (assetType: "video" | "image" | "audio", url: string, atFrame: number, trackIndex?: number, options?: { asBackgroundMusic?: boolean }) => void;
  onAddCustomElement: (element: CustomElement, atFrame: number, trackIndex?: number) => void;
  customElements: CustomElement[];
  onCommitDrag: () => void;
  onDragStart: () => void;
  onContextMenu: (e: React.MouseEvent, clip: Clip) => void;
  onUploadVideo: (file: File) => void;
  fps: number;
  trackNames: Record<number, string>;
  onRenameTrack: (track: number, name: string) => void;
  trackState: TrackStateMap;
  onToggleTrackMute: (track: number) => void;
  onToggleTrackHidden: (track: number) => void;
  bookmarks: TimelineBookmark[];
  onBookmarkSeek: (frame: number) => void;
  onBookmarkRemove: (id: string) => void;
  onBookmarkEdit?: (id: string, patch: Partial<Pick<TimelineBookmark, "label" | "color" | "note">>) => void;
  waveformCache: Record<string, number[]>;
  scenes?: ProjectScene[];
  activeSceneId?: string;
  onSceneSwitch?: (id: string) => void;
  onSceneAdd?: () => void;
  onSceneRename?: (id: string, name: string) => void;
  onSceneDelete?: (id: string) => void;
  onSceneDuplicate?: (id: string) => void;
  /** Propuesta pendiente de la IA: marca los clips que cambian y pinta como fantasmas los que aún no existen. */
  proposalOverlay?: ProposalOverlay | null;
  onProposalGhostClick?: (clipId: string, frame: number) => void;
};

export function Timeline(props: Props) {
  const {
    clips, totalFrames, currentFrame,
    onSeek, selectedIds, onSelectSingle, onSelectToggle, onClearSelection,
    onUpdateClip, onApplyDragPatches, rippleEditing = false,
    onAddClip, onAddStickerPreset, onAddAssetClip, onAddCustomElement,
    customElements, onCommitDrag, onDragStart, onContextMenu,
    fps, trackNames: trackNamesProp, onRenameTrack, trackState,
    onToggleTrackMute, onToggleTrackHidden,
    bookmarks, onBookmarkSeek, onBookmarkRemove, onBookmarkEdit,
    waveformCache,
    scenes, activeSceneId, onSceneSwitch, onSceneAdd, onSceneRename, onSceneDelete, onSceneDuplicate,
  } = props;

  const scrollRef = useRef<HTMLDivElement>(null);
  const labelsScrollRef = useRef<HTMLDivElement>(null);
  const rulerScrollRef = useRef<HTMLDivElement>(null);
  const tracksRef = useRef<HTMLDivElement>(null);

  const [pxPerFrame, setPxPerFrame] = useState(DEFAULT_PX_PER_FRAME);
  const [dropFrame, setDropFrame] = useState<number | null>(null);
  const [snapLineFrame, setSnapLineFrame] = useState<number | null>(null);
  const [editingTrack, setEditingTrack] = useState<number | null>(null);
  const [trackEditValue, setTrackEditValue] = useState("");

  // Combinar nombres del estado con los derivados de los clips
  const { proposalOverlay, onProposalGhostClick } = props;
  // Las pistas se calculan contando también lo que la propuesta añadiría, para que su fantasma tenga fila.
  const layoutClips = useMemo(
    () => proposalOverlay?.ghosts.length ? [...clips, ...proposalOverlay.ghosts.map(g => g.clip)] : clips,
    [clips, proposalOverlay],
  );
  const defaultTrackNames = useMemo(() => getTrackNames(layoutClips), [layoutClips]);
  const trackNames = useMemo(
    () => ({ ...defaultTrackNames, ...trackNamesProp }),
    [defaultTrackNames, trackNamesProp],
  );
  const displayRows = useMemo(
    () => buildDisplayTracks(trackNames, layoutClips),
    [trackNames, layoutClips],
  );
  const displayRowCount = displayRows.length;
  const videoAudioRow = displayRows.findIndex(r => r.kind === "videoAudio");

  const totalW = Math.max(totalFrames * pxPerFrame, 600);

  // ─── Regla (ruler) ────────────────────────────────────────────────────────
  const totalSec = totalFrames / fps;
  const step = totalSec <= 10 ? 0.5 : totalSec <= 30 ? 1 : totalSec <= 90 ? 5 : totalSec <= 300 ? 10 : 30;
  const ticks: number[] = [];
  for (let s = 0; s <= totalSec; s += step) ticks.push(Math.round(s * fps));

  const px = useCallback((f: number) => f * pxPerFrame, [pxPerFrame]);
  const fpx = useCallback((x: number) => Math.round(x / pxPerFrame), [pxPerFrame]);

  const frameFromClientX = useCallback((clientX: number) => {
    const el = scrollRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft - LABEL_W;
    return Math.max(0, Math.min(totalFrames - 1, fpx(x)));
  }, [fpx, totalFrames]);

  const displayRowFromClientY = useCallback((clientY: number) => {
    const tracksEl = tracksRef.current;
    if (!tracksEl) return 0;
    const rect = tracksEl.getBoundingClientRect();
    const y = clientY - rect.top;
    return Math.max(0, Math.min(displayRowCount - 1, Math.floor(y / TRACK_H)));
  }, [displayRowCount]);

  const clipTrackFromClientY = useCallback((clientY: number) => {
    const row = displayRowFromClientY(clientY);
    return displayRowToClipTrack(row, displayRows) ?? 0;
  }, [displayRowFromClientY, displayRows]);

  // ─── Snap ────────────────────────────────────────────────────────────────
  const snapPoints = useMemo(() => {
    const pts = new Set<number>([0, currentFrame, totalFrames]);
    clips.forEach(c => {
      pts.add(c.startFrame);
      pts.add(c.startFrame + c.durationFrames);
    });
    // Los marcadores también imantan: así se corta y se coloca sobre los golpes de la música.
    bookmarks.forEach(b => pts.add(b.frame));
    return [...pts];
  }, [clips, currentFrame, totalFrames, bookmarks]);

  const snapWithLine = useCallback((frame: number): { frame: number; snapped: boolean } => {
    const threshold = SNAP_PX / pxPerFrame;
    let best = frame;
    let bestDist = threshold;
    for (const s of snapPoints) {
      const d = Math.abs(s - frame);
      if (d < bestDist) { bestDist = d; best = s; }
    }
    return { frame: best, snapped: best !== frame };
  }, [snapPoints, pxPerFrame]);

  // ─── Sync scroll vertical entre labels y body ───────────────────────────
  const onBodyScroll = useCallback(() => {
    const top = scrollRef.current?.scrollTop ?? 0;
    const left = scrollRef.current?.scrollLeft ?? 0;
    if (labelsScrollRef.current) labelsScrollRef.current.scrollTop = top;
    if (rulerScrollRef.current) rulerScrollRef.current.scrollLeft = left;
  }, []);

  // ─── Zoom Ctrl+Rueda (mantiene frame bajo cursor) ────────────────────────
  const onWheel = useCallback((e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const el = scrollRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cursorX = e.clientX - rect.left + el.scrollLeft - LABEL_W;
    const frameUnderCursor = cursorX / pxPerFrame;
    const dir = e.deltaY > 0 ? -1 : 1;
    setPxPerFrame(prev => {
      const next = Math.max(PX_MIN, Math.min(PX_MAX, Math.round((prev + dir * 0.5) * 2) / 2));
      if (next === prev) return prev;
      const newScrollLeft = frameUnderCursor * next + LABEL_W - (e.clientX - rect.left);
      requestAnimationFrame(() => { if (el) el.scrollLeft = Math.max(0, newScrollLeft); });
      return next;
    });
  }, [pxPerFrame]);

  const setZoom = (next: number) => setPxPerFrame(Math.max(PX_MIN, Math.min(PX_MAX, Math.round(next * 2) / 2)));

  // ─── Click / drag en regla o pista vacía: seek ─────────────────────────────
  const onSeekPointerDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    onSeek(frameFromClientX(e.clientX));
    const move = (me: MouseEvent) => onSeek(frameFromClientX(me.clientX));
    const up = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }, [frameFromClientX, onSeek]);

  const onTrackAreaClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest(".tl-segment")) return;
    onSeek(frameFromClientX(e.clientX));
    onClearSelection();
  }, [frameFromClientX, onSeek, onClearSelection]);

  // ─── Drag del playhead ──────────────────────────────────────────────────
  const onPlayheadDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    onSeek(frameFromClientX(e.clientX));
    const move = (me: MouseEvent) => onSeek(frameFromClientX(me.clientX));
    const up = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }, [frameFromClientX, onSeek]);

  // ─── Drag de segmentos (move / trimL / trimR) ──────────────────────────
  const onSegDown = useCallback((e: React.MouseEvent, clip: Clip, zone: DragZone) => {
    // Un clip bloqueado no se mueve ni se recorta — antes solo se bloqueaba el
    // recorte (los handles trimL/trimR ya estaban ocultos para clips bloqueados,
    // por eso no se notaba en la UI normal), pero el cuerpo arrastrable seguía
    // teniendo el listener de "move" sin comprobar `locked` en absoluto: se podía
    // arrastrar un clip bloqueado igual (auditoría de bloqueados, T01).
    if (clip.locked) return;
    e.preventDefault(); e.stopPropagation();
    onDragStart();
    if (!e.shiftKey && !selectedIds.has(clip.id)) onSelectSingle(clip.id);

    const startX = e.clientX;
    const origStart = clip.startFrame;
    const origDur = clip.durationFrames;
    const origTracks = new Map<string, number>();

    // Arrastrar un clip DESBLOQUEADO que forma parte de una selección múltiple no
    // debe arrastrar consigo a los clips bloqueados de esa misma selección.
    const moveIds = zone === "move" && selectedIds.has(clip.id)
      ? [...selectedIds].filter(id => !clips.find(c => c.id === id)?.locked)
      : [clip.id];
    moveIds.forEach(id => {
      const c = clips.find(x => x.id === id);
      if (c) origTracks.set(id, c.track);
    });
    const origStarts = new Map(
      moveIds.map(id => {
        const c = clips.find(x => x.id === id);
        return [id, c?.startFrame ?? 0] as const;
      }),
    );

    const move = (me: MouseEvent) => {
      const dx = me.clientX - startX;
      const df = Math.round(dx / pxPerFrame);

      const applyMove = (patches: Record<string, Partial<Clip>>) => {
        if (rippleEditing && onApplyDragPatches) {
          onApplyDragPatches(patches, "move");
        } else {
          for (const [id, patch] of Object.entries(patches)) {
            onUpdateClip(id, patch);
          }
        }
      };

      const applyTrim = (id: string, patch: Partial<Clip>) => {
        if (rippleEditing && onApplyDragPatches) {
          onApplyDragPatches({ [id]: patch }, "trim", id);
        } else {
          onUpdateClip(id, patch);
        }
      };

      if (zone === "move") {
        const nsInfo = snapWithLine(Math.max(0, origStart + df));
        const ns = nsInfo.frame;
        const delta = ns - origStart;
        setSnapLineFrame(nsInfo.snapped ? ns : null);

        const newDisplayRow = displayRowFromClientY(me.clientY);
        const origClipTrack = origTracks.get(clip.id) ?? clip.track;
        const newClipTrack = isVideoAudioDisplayRow(newDisplayRow, displayRows)
          ? null
          : displayRowToClipTrack(newDisplayRow, displayRows);
        const trackDelta = newClipTrack !== null ? newClipTrack - origClipTrack : 0;

        if (moveIds.length > 1) {
          const patches: Record<string, Partial<Clip>> = {};
          moveIds.forEach(id => {
            const os = origStarts.get(id) ?? 0;
            const sub = snapWithLine(Math.max(0, os + delta));
            const ot = origTracks.get(id) ?? 0;
            const patch: Partial<Clip> = { startFrame: sub.frame };
            if (trackDelta !== 0) patch.track = Math.max(0, ot + trackDelta);
            patches[id] = patch;
          });
          applyMove(patches);
        } else {
          const patch: Partial<Clip> = { startFrame: ns };
          if (newClipTrack !== null && newClipTrack !== origClipTrack) patch.track = newClipTrack;
          applyMove({ [clip.id]: patch });
        }
      } else if (zone === "trimL") {
        const nsInfo = snapWithLine(Math.max(0, Math.min(origStart + origDur - MIN_CLIP_FRAMES, origStart + df)));
        setSnapLineFrame(nsInfo.snapped ? nsInfo.frame : null);
        const trimDelta = nsInfo.frame - origStart;
        const patch: Partial<Clip> = {
          startFrame: nsInfo.frame,
          durationFrames: origDur - trimDelta,
        };
        // Igual que computeSplitClip (retainSide "right"): vídeo y audio avanzan
        // startAt según los frames recortados a la velocidad de reproducción del
        // clip, en ambos sentidos (acortar o alargar por la izquierda).
        const media = clip.type === "video" || clip.type === "audio";
        if (media && trimDelta !== 0) {
          const rate = clip.type === "video" ? Math.min(4, Math.max(0.25, Number(clip.props.playbackRate) || 1)) : 1;
          patch.props = {
            ...clip.props,
            startAt: Math.max(0, (Number(clip.props.startAt) || 0) + (trimDelta / fps) * rate),
          };
        }
        // El clip ahora empieza `trimDelta` frames más tarde/temprano — sus keyframes
        // (relativos al inicio del clip) tienen que desplazarse lo mismo para seguir
        // cayendo en el mismo instante visual de la animación (T01, mismo fix que
        // computeSplitClip retainSide "right").
        if (trimDelta !== 0 && clip.animations) {
          patch.animations = shiftAnimations(clip.animations, -trimDelta);
        }
        if (trimDelta !== 0 && (clip.props.layers || clip.props.zooms)) {
          patch.props = shiftLayersInProps(patch.props ?? clip.props, -trimDelta);
        }
        applyTrim(clip.id, patch);
      } else {
        const end = Math.max(MIN_CLIP_FRAMES, origDur + df);
        const endSnap = snapWithLine(origStart + end);
        setSnapLineFrame(endSnap.snapped ? endSnap.frame : null);
        const nd = endSnap.frame - origStart;
        applyTrim(clip.id, { durationFrames: Math.max(MIN_CLIP_FRAMES, nd) });
      }
    };
    const up = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      setSnapLineFrame(null);
      onCommitDrag();
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }, [pxPerFrame, snapWithLine, selectedIds, clips, onSelectSingle, onUpdateClip, onApplyDragPatches, rippleEditing, onCommitDrag, onDragStart, displayRowFromClientY, displayRows, fps]);

  // ─── Keyframes: clic = ir a ese instante; arrastrar = moverlo en el tiempo ──
  const onKeyframeDown = useCallback((e: React.MouseEvent, clip: Clip, fromFrame: number) => {
    e.preventDefault(); e.stopPropagation();
    if (!selectedIds.has(clip.id)) onSelectSingle(clip.id);
    const startX = e.clientX;
    let moved = false;
    let current = fromFrame;
    const move = (me: MouseEvent) => {
      if (clip.locked) return;
      const target = Math.max(0, Math.min(clip.durationFrames, fromFrame + Math.round((me.clientX - startX) / pxPerFrame)));
      if (target === current) return;
      if (!moved) { moved = true; onDragStart(); }
      current = target;
      // Siempre desde el clip original: si se vuelve al punto de partida, queda como estaba.
      onUpdateClip(clip.id, moveKeyframesAt(clip, fromFrame, target));
      onSeek(clip.startFrame + target);
    };
    const up = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      if (moved) onCommitDrag();
      else onSeek(clip.startFrame + fromFrame);
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }, [pxPerFrame, selectedIds, onSelectSingle, onDragStart, onUpdateClip, onCommitDrag, onSeek]);

  // ─── Drag-and-drop desde el panel izquierdo ───────────────────────────
  const frameFromEvent = useCallback((e: React.DragEvent | React.MouseEvent) => {
    return frameFromClientX(e.clientX);
  }, [frameFromClientX]);

  const onTracksDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (
      !e.dataTransfer.types.includes("clipType")
      && !e.dataTransfer.types.includes("assetType")
      && !e.dataTransfer.types.includes("customElementId")
      && !e.dataTransfer.types.includes("template")
      && !e.dataTransfer.types.includes("stickerpresetid")
    ) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setDropFrame(frameFromEvent(e));
  }, [frameFromEvent]);

  const onTracksDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const clipType = e.dataTransfer.getData("clipType") as Clip["type"] | "";
    const assetType = e.dataTransfer.getData("assetType") as "video" | "image" | "audio" | "";
    const assetUrl = e.dataTransfer.getData("assetUrl");
    const templateId = e.dataTransfer.getData("template");
    const customElementId = e.dataTransfer.getData("customElementId");
    const stickerPresetId = e.dataTransfer.getData("stickerPresetId");
    const trackIndex = clipTrackFromClientY(e.clientY);
    const startFrame = frameFromEvent(e);

    if (stickerPresetId && onAddStickerPreset) {
      const preset = findStickerPreset(stickerPresetId);
      if (preset) onAddStickerPreset(preset, startFrame, trackIndex);
    } else if (assetType && assetUrl) {
      onAddAssetClip(assetType, assetUrl, startFrame, trackIndex);
    } else if (customElementId) {
      const el = customElements.find(e => e.id === customElementId);
      if (el) onAddCustomElement(el, startFrame, trackIndex);
    } else if (templateId) {
      // Templates: handled at app level (loadTemplate)
      onAddClip("text" as never, startFrame); // no-op fallback
    } else if (clipType && CLIP_META[clipType]) {
      onAddClip(clipType as never, startFrame, trackIndex);
    }
    setDropFrame(null);
  }, [frameFromEvent, clipTrackFromClientY, onAddClip, onAddStickerPreset, onAddAssetClip, onAddCustomElement, customElements]);

  const onTracksDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setDropFrame(null);
    }
  }, []);

  // ─── Inline rename de pista ─────────────────────────────────────────────
  const beginEditTrack = (track: number) => {
    setEditingTrack(track);
    setTrackEditValue(trackNames[track] ?? "");
  };
  const commitEditTrack = () => {
    if (editingTrack === null) return;
    const v = trackEditValue.trim();
    if (v) onRenameTrack(editingTrack, v);
    setEditingTrack(null);
  };

  return (
    <div className="tl-root">
      {scenes && scenes.length > 0 && activeSceneId && onSceneSwitch && onSceneAdd && onSceneRename && onSceneDelete && onSceneDuplicate && (
        <TimelineSceneStrip
          scenes={scenes}
          activeSceneId={activeSceneId}
          onSwitch={onSceneSwitch}
          onAdd={onSceneAdd}
          onRename={onSceneRename}
          onDelete={onSceneDelete}
          onDuplicate={onSceneDuplicate}
        />
      )}
      {/* ── Cabecera de la regla ── */}
      <div className="tl-ruler-row">
        <div className="tl-ruler-corner" />
        <div
          className="tl-ruler-viewport tl-ruler-interactive"
          ref={rulerScrollRef}
          style={{ overflow: "hidden", cursor: "pointer" }}
          onMouseDown={onSeekPointerDown}
        >
          <div style={{ width: totalW, position: "relative" }}>
            <div className="tl-ruler" style={{ width: "100%" }}>
              {ticks.map(f => (
                <div key={f} className="tl-tick" style={{ left: px(f) }}>
                  <span className="tl-tick-label">{Math.round((f / fps) * 10) / 10}s</span>
                </div>
              ))}
              {bookmarks.map(bm => (
                <button
                  key={bm.id}
                  type="button"
                  className="tl-bookmark"
                  style={{ left: px(bm.frame), ["--bm-color" as string]: bm.color ?? "var(--accent)" }}
                  title={[
                    bm.label,
                    bm.note,
                    "Clic → ir · Shift+clic → quitar · Doble clic → nota · Alt+clic → color",
                  ].filter(Boolean).join(" · ")}
                  onMouseDown={e => e.stopPropagation()}
                  onClick={e => {
                    e.stopPropagation();
                    if (e.altKey && onBookmarkEdit) {
                      const colors = ["#00E0C6", "#FFD54A", "#FF6B6B", "#6BCBFF", "#C084FC", "#FF9F43"];
                      const idx = colors.indexOf(bm.color ?? "");
                      onBookmarkEdit(bm.id, { color: colors[(idx + 1) % colors.length] });
                    } else if (e.shiftKey) onBookmarkRemove(bm.id);
                    else onBookmarkSeek(bm.frame);
                  }}
                  onDoubleClick={e => {
                    e.stopPropagation();
                    if (!onBookmarkEdit) return;
                    const note = window.prompt("Nota del marcador:", bm.note ?? "");
                    if (note !== null) onBookmarkEdit(bm.id, { note: note.trim() || undefined });
                  }}
                >
                  <span className="tl-bookmark-flag" />
                  {bm.label && <span className="tl-bookmark-label">{bm.label}</span>}
                </button>
              ))}
            </div>
            <div
              className="tl-playhead tl-playhead-ruler"
              style={{ left: px(currentFrame) }}
              onMouseDown={onPlayheadDown}
            >
              <div className="tl-playhead-head" />
            </div>
          </div>
        </div>
      </div>

      {/* ── Cuerpo: labels a la izquierda + scroll horizontal ── */}
      <div className="tl-body">
        <div className="tl-labels" ref={labelsScrollRef} style={{ overflowY: "hidden" }}>
          <div style={{ height: displayRowCount * TRACK_H }}>
            {displayRows.map((row) => (
              <div
                key={row.kind === "videoAudio" ? "video-audio" : `track-${row.clipTrack}`}
                className={`tl-label ${row.kind === "videoAudio" ? "tl-label--video-audio" : ""}`}
                style={{ height: TRACK_H, cursor: row.kind === "clip" ? "text" : "default" }}
                onDoubleClick={() => row.kind === "clip" && beginEditTrack(row.clipTrack)}
                title={row.kind === "clip" ? "Doble clic para renombrar la pista" : "Audio enlazado al clip de vídeo"}
              >
                {row.kind === "clip" && editingTrack === row.clipTrack ? (
                  <input
                    autoFocus
                    value={trackEditValue}
                    onChange={e => setTrackEditValue(e.target.value)}
                    onBlur={commitEditTrack}
                    onKeyDown={e => {
                      if (e.key === "Enter") commitEditTrack();
                      if (e.key === "Escape") setEditingTrack(null);
                      e.stopPropagation();
                    }}
                    onClick={e => e.stopPropagation()}
                    style={{
                      background: "var(--surface)",
                      border: "1px solid var(--primary)",
                      borderRadius: 3,
                      color: "var(--text)",
                      padding: "2px 4px",
                      fontFamily: "inherit",
                      fontSize: 9,
                      width: "calc(100% - 12px)",
                      outline: "none",
                    }}
                  />
                ) : (
                  <>
                    <span className="tl-label-text">{row.label}</span>
                    {row.kind === "clip" && (
                      <span className="tl-label-actions">
                        <button
                          type="button"
                          className={`tl-track-btn${trackState[row.clipTrack]?.muted ? " active" : ""}`}
                          title={trackState[row.clipTrack]?.muted ? "Activar audio de pista" : "Silenciar pista"}
                          onClick={e => { e.stopPropagation(); onToggleTrackMute(row.clipTrack); }}
                        >
                          {trackState[row.clipTrack]?.muted ? "🔇" : "🔊"}
                        </button>
                        <button
                          type="button"
                          className={`tl-track-btn${trackState[row.clipTrack]?.hidden ? " active" : ""}`}
                          title={trackState[row.clipTrack]?.hidden ? "Mostrar pista" : "Ocultar pista en preview"}
                          onClick={e => { e.stopPropagation(); onToggleTrackHidden(row.clipTrack); }}
                        >
                          {trackState[row.clipTrack]?.hidden ? "🚫" : "👁"}
                        </button>
                      </span>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        <div
          className="tl-scroll"
          ref={scrollRef}
          onScroll={onBodyScroll}
          onWheel={onWheel}
        >
          <div style={{ width: totalW, minWidth: "100%", position: "relative" }}>
            <div
              className="tl-tracks"
              ref={tracksRef}
              style={{ position: "relative", height: displayRowCount * TRACK_H }}
              onClick={onTrackAreaClick}
              onDragOver={onTracksDragOver}
              onDrop={onTracksDrop}
              onDragLeave={onTracksDragLeave}
            >
              {/* Fondo de pistas */}
              {displayRows.map((row, ri) => (
                <div
                  key={row.kind === "videoAudio" ? "video-audio-bg" : `track-bg-${row.clipTrack}`}
                  className={`tl-track ${row.kind === "videoAudio" ? "tl-track--video-audio" : ""}${row.kind === "clip" && trackState[row.clipTrack]?.hidden ? " tl-track--hidden" : ""}`}
                  style={{ top: ri * TRACK_H, height: TRACK_H, left: 0, right: 0, position: "absolute" }}
                />
              ))}

              {/* Drop indicator */}
              {dropFrame !== null && (
                <div
                  style={{
                    position: "absolute",
                    left: px(dropFrame),
                    top: 0,
                    height: displayRowCount * TRACK_H,
                    width: 2,
                    background: "var(--accent)",
                    pointerEvents: "none",
                    zIndex: 15,
                    opacity: 0.85,
                  }}
                />
              )}

              {/* Snap line */}
              {snapLineFrame !== null && (
                <div
                  style={{
                    position: "absolute",
                    left: px(snapLineFrame),
                    top: 0,
                    height: displayRowCount * TRACK_H,
                    width: 2,
                    background: "#FF8A3D",
                    pointerEvents: "none",
                    zIndex: 18,
                    boxShadow: "0 0 8px rgba(255,138,61,0.7)",
                  }}
                />
              )}

              {/* Playhead */}
              <div
                className="tl-playhead"
                style={{ left: px(currentFrame) }}
                onMouseDown={onPlayheadDown}
              >
                <div className="tl-playhead-head" />
              </div>

              {/* Clips */}
              {clips.map(clip => {
                const meta = CLIP_META[clip.type] ?? {
                  label: clip.type, icon: "?", cssClass: "seg-overlay",
                  defaultDuration: 90, defaultProps: {}, fields: [],
                };
                const left = px(clip.startFrame);
                const width = Math.max(4, px(clip.durationFrames));
                const top = clipTrackToDisplayRow(clip.track, displayRows) * TRACK_H;
                const sel = selectedIds.has(clip.id);
                const multi = selectedIds.size > 1 && sel;
                const segHeight = TRACK_H - 4;
                const isAudio = clip.type === "audio";
                const src = clip.props.src as string | undefined;
                const samples = isAudio && src
                  ? waveformCache[waveformCacheKey(src)]
                  : undefined;

                const trackFlags = trackState[clip.track];
                const segOpacity = trackFlags?.hidden ? 0.35 : trackFlags?.muted ? 0.78 : 1;
                const kfMarkers = listKeyframeMarkers(clip);

                return (
                  <div
                    key={clip.id}
                    className={`tl-segment ${meta.cssClass} ${sel ? "selected" : ""} ${multi ? "selected-multi" : ""}${trackFlags?.hidden ? " tl-segment--track-hidden" : ""}${proposalOverlay?.marks[clip.id] ? ` tl-segment--ai-${proposalOverlay.marks[clip.id]}` : ""}`}
                    style={{
                      left, width, top, height: segHeight, marginTop: 2,
                      position: "absolute", overflow: "hidden",
                      opacity: segOpacity,
                    }}
                    onClick={e => {
                      e.stopPropagation();
                      if (e.shiftKey) onSelectToggle(clip.id);
                      else onSelectSingle(clip.id);
                      onSeek(clip.startFrame);
                    }}
                    onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onContextMenu(e, clip); }}
                    title={`${meta.icon} ${meta.label} — ${(clip.durationFrames / fps).toFixed(1)}s`}
                  >
                    {/* Contenido visual del clip */}
                    {isAudio && samples ? (
                      <TimelineWaveform samples={samples} />
                    ) : (
                      <TimelineThumb clip={clip} />
                    )}

                    {/* Trim handle izquierdo */}
                    {!clip.locked && (
                      <div
                        className="tl-trim-handle tl-trim-l"
                        onMouseDown={e => onSegDown(e, clip, "trimL")}
                      />
                    )}

                    {/* Cuerpo draggable */}
                    <div
                      className="tl-seg-body"
                      onMouseDown={e => onSegDown(e, clip, "move")}
                      style={{ cursor: clip.locked ? "default" : "grab", position: "relative", zIndex: 2 }}
                    >
                      <span className="tl-seg-icon">{meta.icon}</span>
                      <span className="tl-seg-label">{meta.label}</span>
                      {clip.locked && <span className="tl-seg-lock">🔒</span>}
                    </div>

                    {kfMarkers.length > 0 && (
                      <div className="tl-kf-layer" aria-hidden>
                        {kfMarkers.map(marker => (
                          <button
                            key={marker.frame}
                            type="button"
                            className={`tl-kf-marker tl-kf-marker--${marker.kind}${sel ? " tl-kf-marker--selected" : ""}`}
                            style={{ left: px(marker.frame), cursor: clip.locked ? "pointer" : "ew-resize" }}
                            title={`Keyframe · ${(marker.frame / fps).toFixed(2)} s del clip${marker.kind === "box" ? "" : " · capas animadas"}${clip.locked ? "" : " · arrastra para moverlo en el tiempo"}`}
                            onMouseDown={e => onKeyframeDown(e, clip, marker.frame)}
                          />
                        ))}
                      </div>
                    )}

                    {/* Trim handle derecho */}
                    {!clip.locked && (
                      <div
                        className="tl-trim-handle tl-trim-r"
                        onMouseDown={e => onSegDown(e, clip, "trimR")}
                      />
                    )}
                  </div>
                );
              })}

              {/* Audio enlazado al vídeo (pista separada, no draggable) */}
              {videoAudioRow >= 0 && clips
                .filter(c => c.type === "video" && (c.props.src || c.props.serverSrc))
                .map(clip => {
                  const src = String(clip.props.src || clip.props.serverSrc);
                  const samples = waveformCache[waveformCacheKey(src)];
                  const left = px(clip.startFrame);
                  const width = Math.max(4, px(clip.durationFrames));
                  const top = videoAudioRow * TRACK_H;
                  const sel = selectedIds.has(clip.id);
                  const muted = !!clip.props.muted;
                  return (
                    <div
                      key={`va-${clip.id}`}
                      className={`tl-segment tl-video-audio ${sel ? "selected" : ""}`}
                      style={{
                        left, width, top: top + 2, height: TRACK_H - 4,
                        position: "absolute", overflow: "hidden",
                      }}
                      onClick={e => {
                        e.stopPropagation();
                        onSelectSingle(clip.id);
                        onSeek(clip.startFrame);
                      }}
                      onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onContextMenu(e, clip); }}
                      title={`Audio del vídeo · ${(clip.durationFrames / fps).toFixed(1)}s · enlazado`}
                    >
                      {samples ? (
                        <TimelineWaveform samples={samples} />
                      ) : (
                        <div className="tl-video-audio-loading">♪</div>
                      )}
                      <span className="tl-video-audio-badge">🔗</span>
                      {muted && <span className="tl-video-audio-muted">🔇</span>}
                    </div>
                  );
                })}

              {/* Fantasmas de la propuesta de la IA: lo que se añadiría y dónde quedaría lo que se mueve */}
              {proposalOverlay?.ghosts.map(({ clip, kind, labeled }) => {
                const meta = CLIP_META[clip.type];
                return (
                  <button
                    key={`ai-ghost-${kind}-${clip.id}`}
                    type="button"
                    className={`tl-ai-ghost tl-ai-ghost--${kind}`}
                    style={{
                      left: px(clip.startFrame),
                      width: Math.max(4, px(clip.durationFrames)),
                      top: clipTrackToDisplayRow(clip.track, displayRows) * TRACK_H + 2,
                      height: TRACK_H - 4,
                    }}
                    title={kind === "added"
                      ? `La IA propone añadir: ${meta?.label ?? clip.type}`
                      : `La IA propone dejarlo aquí: ${meta?.label ?? clip.type}`}
                    onClick={e => { e.stopPropagation(); onProposalGhostClick?.(clip.id, clip.startFrame); }}
                  >
                    {labeled && <span>{kind === "added" ? "＋" : "→"} {meta?.icon} {meta?.label ?? clip.type}</span>}
                  </button>
                );
              })}

              {clips.length === 0 && !proposalOverlay?.ghosts.length && (
                <div className="tl-empty-hint">
                  Arrastra clips desde el panel izquierdo o suelta un vídeo aquí
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Zoom controls */}
      <div className="tl-zoom">
        <button className="tl-zoom-btn" title="Zoom − (Ctrl+Rueda)" onClick={() => setZoom(pxPerFrame - 0.5)}>−</button>
        <span className="tl-zoom-label">{Math.round((pxPerFrame / DEFAULT_PX_PER_FRAME) * 10) / 10}×</span>
        <button className="tl-zoom-btn" title="Zoom + (Ctrl+Rueda)" onClick={() => setZoom(pxPerFrame + 0.5)}>+</button>
        <button className="tl-zoom-btn" title="Ajustar" onClick={() => setZoom(Math.max(PX_MIN, 600 / Math.max(1, totalFrames)))}>⊡</button>
      </div>
    </div>
  );
}
