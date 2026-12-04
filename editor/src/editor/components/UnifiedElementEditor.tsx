import { validateClipProps } from "../../registry/clipSchema";
import { EditableDesignFields } from "./EditableDesignFields";
import { useEffect, useState } from "react";
import type { Clip, ClipTransform, ClipType } from "../../compositions/DynamicSequence";
import type { ClipMeta } from "../../registry";
import { supportsTransform } from "../../registry";
import {
  clipEffectiveCssDisplay,
  clipEffectiveCssProp,
  clipEffectiveHtml,
  hasIntentionalHtmlOverride,
  hasStoredHtml,
} from "../../registry/clipHtmlPreview";
import { CLIP_COMPONENT_REF } from "../../registry/clipComponents";
import { InspectorFields } from "./EditorFields";
import { PropsCodeEditor, TransformEditor, type FieldHint } from "../DesignEditor";

type Props = {
  clip: Clip;
  meta: ClipMeta;
  transform?: ClipTransform | null;
  hasTransform?: boolean;
  defaultTransform?: ClipTransform;
  onChangeProp: (key: string, value: unknown) => void;
  onChangeProps?: (patch: Record<string, unknown>) => void;
  onChangeTransform?: (patch: Partial<ClipTransform>) => void;
  onResetTransform?: () => void;
  onApplyDesignCode?: (props: Record<string, unknown>, transform?: ClipTransform) => void;
  showJson?: boolean;
  /** false en inspector lateral (usa sección Posición en pantalla) */
  showTransformEditor?: boolean;
};

function str(v: unknown): string {
  return String(v ?? "");
}

function patchProps(
  onChangeProp: (key: string, value: unknown) => void,
  onChangeProps: Props["onChangeProps"],
  patch: Record<string, unknown>,
) {
  if (onChangeProps) {
    onChangeProps(patch);
    return;
  }
  for (const [k, v] of Object.entries(patch)) {
    onChangeProp(k, v);
  }
}

function HtmlCssSection({
  clipId,
  clipType,
  props,
  onChangeProp,
  onChangeProps,
}: {
  clipId: string;
  clipType: ClipType;
  props: Record<string, unknown>;
  onChangeProp: (key: string, value: unknown) => void;
  onChangeProps?: (patch: Record<string, unknown>) => void;
}) {
  const ref = CLIP_COMPONENT_REF[clipType];
  const isFreeblock = clipType === "freeblock";
  const htmlOverride = isFreeblock ? hasStoredHtml(props) : hasIntentionalHtmlOverride(clipType, props);
  const storedCss = clipEffectiveCssProp(props);
  const previewHtml = clipEffectiveHtml(clipType, props);
  const previewCss = clipEffectiveCssDisplay(clipType, props);
  const [htmlEditMode, setHtmlEditMode] = useState(htmlOverride || isFreeblock);

  useEffect(() => {
    setHtmlEditMode(htmlOverride || isFreeblock);
  }, [clipId, htmlOverride, isFreeblock]);

  const startHtmlCustomize = () => {
    patchProps(onChangeProp, onChangeProps, {
      html: previewHtml,
      css: storedCss || previewCss,
    });
    setHtmlEditMode(true);
  };

  const setHtml = (value: string) => onChangeProp("html", value);

  const clearHtmlOverride = () => {
    patchProps(onChangeProp, onChangeProps, { html: "", css: "", customCss: "" });
    setHtmlEditMode(false);
  };

  const setCss = (value: string) => {
    if (isFreeblock) {
      onChangeProp("css", value);
      return;
    }
    patchProps(onChangeProp, onChangeProps, { css: value, customCss: "" });
  };

  const showHtmlEditor = isFreeblock || htmlOverride || htmlEditMode;

  return (
    <div className="element-styles-panel">
      <p className="element-styles-intro">
        {htmlOverride
          ? "Modo HTML activo — el componente React está sustituido por tu markup."
          : isFreeblock
            ? "Diseño libre: edita HTML y CSS directamente."
            : `Componente ${ref?.component ?? clipType}. El vídeo usa el render React; abajo ves el HTML equivalente.`}
      </p>

      {htmlOverride && !isFreeblock && (
        <button type="button" className="tpl-btn" style={{ alignSelf: "flex-start" }} onClick={clearHtmlOverride}>
          ↩ Volver al componente
        </button>
      )}

      {!isFreeblock && hasStoredHtml(props) && !htmlOverride && (
        <span className="field-hint">
          HTML guardado por error (igual al preview) — no afecta al vídeo. Usa <strong>Personalizar HTML</strong> si quieres override real.
        </span>
      )}

      <div className="field">
        <label>HTML</label>
        {showHtmlEditor ? (
          <textarea
            className="field-textarea props-code-textarea"
            rows={9}
            spellCheck={false}
            value={htmlOverride || isFreeblock ? (String(props.html ?? "").trim() || previewHtml) : previewHtml}
            onChange={e => setHtml(e.target.value)}
          />
        ) : (
          <>
            <pre className="html-css-preview">{previewHtml}</pre>
            <button type="button" className="tpl-btn" onClick={startHtmlCustomize}>
              ✎ Personalizar HTML
            </button>
            <span className="field-hint">
              Vista generada desde <strong>Contenido</strong> — no afecta al vídeo hasta personalizar.
            </span>
          </>
        )}
      </div>

      <div className="field">
        <label>CSS</label>
        <textarea
          className="field-textarea props-code-textarea"
          rows={10}
          spellCheck={false}
          value={storedCss || (isFreeblock ? previewCss : "")}
          placeholder={!storedCss && !isFreeblock ? previewCss : undefined}
          onChange={e => setCss(e.target.value)}
        />
        {!storedCss && !isFreeblock && (
          <span className="field-hint">
            Sugerencia arriba (placeholder). Escribe para aplicar CSS sobre el componente (h2, p, .title…).
          </span>
        )}
        {isFreeblock && (
          <span className="field-hint">
            Usa los colores de tu marca (⚙ Ajustes → Marca) para mantener coherencia.
          </span>
        )}
      </div>

      {isFreeblock && (
        <details className="r-section inspector-details">
          <summary>CSS extra (capa adicional)</summary>
          <div className="field">
            <textarea
              className="field-textarea props-code-textarea"
              rows={5}
              spellCheck={false}
              value={str(props.customCss)}
              onChange={e => onChangeProp("customCss", e.target.value)}
            />
          </div>
        </details>
      )}
    </div>
  );
}

export function UnifiedElementEditor({
  clip,
  meta,
  transform,
  hasTransform = false,
  defaultTransform,
  onChangeProp,
  onChangeProps,
  onChangeTransform,
  onResetTransform,
  onApplyDesignCode,
  showJson = true,
  showTransformEditor = true,
}: Props) {
  const fieldHints: FieldHint[] = meta.fields.map(f => ({
    key: f.key,
    label: f.label,
    type: f.type,
    hint: f.hint,
  }));

  return (
    <div className="unified-element-editor">
      <details className="r-section inspector-details" open>
        <summary>Contenido · {meta.label}</summary>
        {meta.description && <p className="inspector-desc">{meta.description}</p>}
        <EditableDesignFields props={clip.props} onChange={patch => patchProps(onChangeProp, onChangeProps, patch)} />
        {!(typeof clip.props.html === "string" && clip.props.html.trim()) && <InspectorFields
          clip={clip}
          meta={meta}
          onChangeProp={onChangeProp}
          hideCssFields
        />}
      </details>

      {supportsTransform(clip.type) && (
        <details className="r-section inspector-details" open>
          <summary>HTML y CSS</summary>
          <HtmlCssSection
            clipId={clip.id}
            clipType={clip.type}
            props={clip.props}
            onChangeProp={onChangeProp}
            onChangeProps={onChangeProps}
          />
        </details>
      )}

      {showTransformEditor && hasTransform && transform && onChangeTransform && onResetTransform && defaultTransform && (
        <TransformEditor
          transform={transform}
          clipType={clip.type}
          onChange={onChangeTransform}
          onReset={onResetTransform}
        />
      )}

      {showJson && onApplyDesignCode && (
        <details className="r-section inspector-details">
          <summary>JSON avanzado (opcional)</summary>
          <PropsCodeEditor
            key={clip.id}
            props={clip.props}
            transform={transform}
            showTransform={hasTransform}
            fieldHints={fieldHints}
            onApply={({ props: p, transform: t }) => {
              const patch = Object.fromEntries(Object.entries(p).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(clip.props[k])));
              validateClipProps(clip.type, patch);
              if (t && (![t.x, t.y, t.w, t.h, t.rotation, t.opacity].every(Number.isFinite) || t.w <= 0 || t.h <= 0 || t.opacity < 0 || t.opacity > 1)) throw new Error("Transformación inválida.");
              onApplyDesignCode(p, t);
            }}
          />
        </details>
      )}
    </div>
  );
}
