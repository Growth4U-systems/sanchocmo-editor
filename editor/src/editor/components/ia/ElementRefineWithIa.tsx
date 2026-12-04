import { useState } from "react";
import type { CustomElement } from "../../customElements";
import { elementPackToLegacy } from "../../../registry/elementPack";
import type { ElementPack } from "../../../registry/elementPack";
import { formatAiError } from "./formatAiError";
import { IaTaskBanner } from "./IaTaskBanner";
import { ReferenciasUpload, type RefItem } from "./ReferenciasUpload";
import { uploadAssetFile } from "./uploadAsset";
import { useIaTaskStatus } from "./useIaTextStatus";

type Props = {
  element: CustomElement;
  onRefined: (el: CustomElement) => void;
  compact?: boolean;
};

export function ElementRefineWithIa({ element, onRefined, compact }: Props) {
  const iaStatus = useIaTaskStatus("elementos");
  const [brief, setBrief] = useState("");
  const [refs, setRefs] = useState<RefItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refine = async () => {
    if (!brief.trim()) return;
    setBusy(true);
    setError("");
    try {
      const referencias = [];
      for (const r of refs.slice(0, 1)) {
        const url = await uploadAssetFile(r.file, "image");
        referencias.push({ url, type: "image" as const, name: r.file.name, prompt: r.prompt });
      }

      const res = await fetch("/api/refinar-elemento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: brief.trim(),
          elemento: {
            id: element.id,
            name: element.name,
            icon: element.icon,
            clipType: element.clipType,
            props: element.props,
            transform: element.transform,
            durationSec: element.durationSec,
            description: element.description,
            createdAt: element.createdAt,
          },
          referencias: referencias.length ? referencias : undefined,
        }),
      });
      const data = await res.json() as { error?: string; elemento?: ElementPack };
      if (!res.ok) throw new Error(data.error ?? "Error");
      if (!data.elemento) throw new Error("Sin resultado");
      const legacy = elementPackToLegacy({ ...data.elemento, source: "user" });
      onRefined({
        ...legacy,
        id: element.id,
        createdAt: element.createdAt,
      });
      setBrief("");
      setRefs([]);
    } catch (e) {
      setError(formatAiError(e instanceof Error ? e.message : "Error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`ia-refine-block${compact ? " ia-refine-block--compact" : ""}`}>
      {!compact && <IaTaskBanner task="elementos" />}
      <div className="ia-field-label">✨ Refinar con IA</div>
      <p className="ia-field-hint">
        Describe qué cambiar: textos, colores, tamaño, estilo… La IA parte del elemento actual.
      </p>
      <textarea
        className="ia-textarea"
        rows={compact ? 2 : 3}
        value={brief}
        onChange={e => setBrief(e.target.value)}
        placeholder="Ej: Texto más grande, color de acento de la marca, estilo neón más intenso"
        disabled={busy}
      />
      {!compact && (
        <ReferenciasUpload
          refs={refs}
          onChange={setRefs}
          max={1}
          accept="image/*"
          label="Referencia de estilo"
          hint="opcional"
          disabled={busy}
        />
      )}
      <button
        type="button"
        className="btn-ia btn-ia-compact"
        disabled={busy || !brief.trim() || iaStatus?.keyReady === false}
        onClick={() => void refine()}
      >
        {busy ? <span className="spin">⟳</span> : "✨"} Aplicar cambios IA
      </button>
      {error && <div className="ia-error">{error}</div>}
    </div>
  );
}
