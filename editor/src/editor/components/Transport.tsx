import React, { useState } from "react";
import type { PlayerRef } from "@remotion/player";
import { fmtTime, modShortcut } from "../utils/constants";

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2];

type Props = {
  playerRef: React.RefObject<PlayerRef | null>;
  currentFrame: number;
  totalFrames: number;
  isPlaying: boolean;
  onSeek: (f: number) => void;
  onTogglePlay: () => void;
  speed: number;
  onSpeed: (s: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onShowShortcuts: () => void;
  onSplit: () => void;
  onDuplicate: () => void;
  onDeleteSelected: () => void;
  canSplit: boolean;
  hasSelection: boolean;
  canDelete: boolean;
  rippleEditing?: boolean;
  onToggleRipple?: () => void;
  timelineHidden?: boolean;
  onShowTimeline?: () => void;
};

export function Transport({
  playerRef, currentFrame, totalFrames, isPlaying, onSeek, onTogglePlay,
  speed, onSpeed, onUndo, onRedo, canUndo, canRedo, onShowShortcuts,
  onSplit, onDuplicate, onDeleteSelected, canSplit, hasSelection, canDelete,
  rippleEditing = false, onToggleRipple,
  timelineHidden, onShowTimeline,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState("");

  const commitSeek = () => {
    setEditing(false);
    const n = parseInt(input, 10);
    if (!isNaN(n)) onSeek(n);
  };

  return (
    <div className="transport">
      <div className="transport-btns">
        <button className="tbtn" title={`Deshacer (${modShortcut("Ctrl+Z")})`} onClick={onUndo} disabled={!canUndo}>↩</button>
        <button className="tbtn" title={`Rehacer (${modShortcut("Ctrl+Shift+Z")})`} onClick={onRedo} disabled={!canRedo}>↪</button>
        <span style={{ width: 1, height: 18, background: "var(--border-soft)", margin: "0 6px" }} />
        <button className="tbtn" title="Frame anterior (←)" onClick={() => onSeek(currentFrame - 1)}>‹</button>
        <button className="tbtn play" title="Play / Pausa (Espacio o K)" onClick={onTogglePlay}>
          {isPlaying ? "⏸" : "▶"}
        </button>
        <button className="tbtn" title="Frame siguiente (→)" onClick={() => onSeek(currentFrame + 1)}>›</button>
        <span style={{ width: 1, height: 18, background: "var(--border-soft)", margin: "0 6px" }} />
        <button className="tbtn" title="Dividir en playhead (S)" onClick={onSplit} disabled={!canSplit}>✂</button>
        <button className="tbtn" title={`Duplicar (${modShortcut("Ctrl+D")})`} onClick={onDuplicate} disabled={!hasSelection}>⧉</button>
        <button className="tbtn" title="Eliminar (Supr)" onClick={onDeleteSelected} disabled={!canDelete}>✕</button>
        {onToggleRipple && (
          <>
            <span style={{ width: 1, height: 18, background: "var(--border-soft)", margin: "0 6px" }} />
            <button
              type="button"
              className={`tbtn${rippleEditing ? " tbtn--active" : ""}`}
              title="Edición ripple — al borrar o mover, ajusta clips posteriores en la pista (N)"
              onClick={onToggleRipple}
            >
              ⟲
            </button>
          </>
        )}
      </div>

      <div className="transport-time">
        {editing ? (
          <input autoFocus className="frame-input" value={input}
            onChange={e => setInput(e.target.value)}
            onBlur={commitSeek}
            onKeyDown={e => {
              if (e.key === "Enter") commitSeek();
              if (e.key === "Escape") setEditing(false);
            }} />
        ) : (
          <span className="time-code" onClick={() => { setEditing(true); setInput(String(currentFrame)); }} title="Clic para ir a un frame">
            <span className="tc-current">{fmtTime(currentFrame)}</span>
            <span className="tc-sep"> / </span>
            <span className="tc-total">{fmtTime(totalFrames)}</span>
          </span>
        )}
      </div>

      <div className="transport-spacer" />

      {timelineHidden && onShowTimeline && (
        <button
          type="button"
          className="transport-timeline-toggle"
          onClick={onShowTimeline}
          title={`Mostrar timeline (${modShortcut("Ctrl+J")})`}
        >
          ▲ Timeline
        </button>
      )}

      <div className="transport-speed">
        <select
          value={speed}
          onChange={e => { onSpeed(+e.target.value); if (isPlaying) playerRef.current?.play(); }}
          title="Velocidad de reproducción"
        >
          {SPEED_OPTIONS.map(s => (
            <option key={s} value={s}>{s}×</option>
          ))}
        </select>
      </div>
      <button type="button" className="transport-hint-btn" onClick={onShowShortcuts} title="Atajos de teclado (?)">⌨</button>
    </div>
  );
}
