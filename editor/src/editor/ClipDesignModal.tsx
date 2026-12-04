import { useEffect, useMemo, useState } from "react";
import { Clip, ClipTransform } from "../compositions/DynamicSequence";
import { CLIP_META } from "../registry/clipMeta";
import { ClipLivePreview } from "./DesignEditor";
import { UnifiedElementEditor } from "./components/UnifiedElementEditor";

type ClipDesignModalProps = {
  clip: Clip;
  meta: typeof CLIP_META[keyof typeof CLIP_META];
  fps: number;
  hasTransform: boolean;
  defaultTransform: ClipTransform;
  getTransform: (clip: Clip) => ClipTransform | null;
  withDefaultTransform: (clip: Clip) => Clip;
  onApply: (clip: Clip) => void;
  onClose: () => void;
};

export function ClipDesignModal({
  clip,
  meta,
  fps,
  hasTransform,
  defaultTransform,
  getTransform,
  withDefaultTransform,
  onApply,
  onClose,
}: ClipDesignModalProps) {
  const [draft, setDraft] = useState<Clip>(() => withDefaultTransform({
    ...clip,
    props: { ...clip.props },
    transform: getTransform(clip) ? { ...getTransform(clip)! } : undefined,
  } as Clip));

  const previewClip = useMemo(() => withDefaultTransform(draft), [draft, withDefaultTransform]);
  const transform = getTransform(previewClip);

  const setProp = (k: string, v: unknown) => {
    setDraft(c => ({ ...c, props: { ...c.props, [k]: v } }));
  };

  const setProps = (patch: Record<string, unknown>) => {
    setDraft(c => ({ ...c, props: { ...c.props, ...patch } }));
  };

  const setTransform = (patch: Partial<ClipTransform>) => {
    const current = transform ?? defaultTransform;
    setDraft(c => ({ ...c, transform: { ...current, ...patch } } as Clip));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        onApply(previewClip);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewClip, onApply, onClose]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel element-editor-modal clip-design-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{meta.icon} Diseñar · {meta.label}</h3>
          <button type="button" className="tpl-btn" onClick={onClose}>✕</button>
        </div>

        <div className="element-editor-layout">
          <ClipLivePreview clip={previewClip} fps={fps} variant="editor" />

          <div className="element-editor-fields">
            <UnifiedElementEditor
              clip={previewClip}
              meta={meta}
              transform={transform}
              hasTransform={hasTransform}
              defaultTransform={defaultTransform}
              onChangeProp={setProp}
              onChangeProps={setProps}
              onChangeTransform={setTransform}
              onResetTransform={() => setTransform(defaultTransform)}
              onApplyDesignCode={(p, t) => {
                setDraft(c => ({
                  ...c,
                  props: p,
                  ...(hasTransform && t ? { transform: t } : {}),
                } as Clip));
              }}
            />
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-export" onClick={() => onApply(previewClip)}>
            Aplicar al clip
          </button>
          <button type="button" className="tpl-btn" onClick={onClose}>Cancelar</button>
          <span className="modal-shortcut-hint">⌘S guardar · Esc cerrar</span>
        </div>
      </div>
    </div>
  );
}
