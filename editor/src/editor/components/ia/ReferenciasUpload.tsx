import { useRef } from "react";
import { uid } from "../../utils/constants";

export type RefItem = {
  id: string;
  file: File;
  name: string;
  prompt: string;
  preview: string;
};

type Props = {
  refs: RefItem[];
  onChange: (refs: RefItem[]) => void;
  max?: number;
  accept?: string;
  label?: string;
  hint?: string;
  disabled?: boolean;
};

export function ReferenciasUpload({
  refs,
  onChange,
  max = 3,
  accept = "image/*,video/*",
  label = "Referencias de estilo",
  hint = "Opcional — la IA analiza colores y tipografía",
  disabled = false,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (files: FileList) => {
    const next = Array.from(files)
      .filter(f => f.type.startsWith("image/") || f.type.startsWith("video/"))
      .map(file => ({
        id: uid(),
        file,
        name: file.name,
        prompt: "Estilo visual para gráficos",
        preview: URL.createObjectURL(file),
      }));
    onChange([...refs, ...next].slice(0, max));
  };

  return (
    <>
      <div
        className="upload-zone montaje-ref-zone"
        style={{ padding: 10, opacity: disabled ? 0.6 : 1, pointerEvents: disabled ? "none" : "auto" }}
        onClick={() => inputRef.current?.click()}
      >
        <p className="upload-text" style={{ fontSize: 11 }}>
          🎨 <strong>{label}</strong> ({refs.length}/{max}) — {hint}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple={max > 1}
          accept={accept}
          hidden
          disabled={disabled}
          onChange={e => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {refs.length > 0 && (
        <div className="montaje-ref-previews">
          {refs.map(r => (
            <div key={r.id} className="montaje-ref-thumb">
              <img src={r.preview} alt="" />
              <button
                type="button"
                className="tpl-btn danger"
                disabled={disabled}
                onClick={() => onChange(refs.filter(x => x.id !== r.id))}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
