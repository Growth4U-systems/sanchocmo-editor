import { useRef, useState } from "react";

type LibraryAsset = { name: string; url: string };

type Props = {
  preview: string | null;
  libraryImages: LibraryAsset[];
  loadingLibrary?: boolean;
  disabled?: boolean;
  onPickFile: (file: File) => void;
  onPickUrl: (url: string) => void;
  onClear: () => void;
};

export function MediaUploadZone({
  preview,
  libraryImages,
  loadingLibrary,
  disabled,
  onPickFile,
  onPickUrl,
  onClear,
}: Props) {
  const imgRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file?.type.startsWith("image/")) onPickFile(file);
  };

  return (
    <div className="ia-media-upload-block">
      <div className="ia-media-upload-header">
        <span className="ia-field-label">Imagen base</span>
        {preview && (
          <button type="button" className="ia-media-upload-clear" disabled={disabled} onClick={onClear}>
            Quitar
          </button>
        )}
      </div>

      <div
        className={`ia-media-upload${preview ? " has-image" : ""}${dragOver ? " drag-over" : ""}`}
        onClick={() => !disabled && imgRef.current?.click()}
        onKeyDown={e => { if (e.key === "Enter" && !disabled) imgRef.current?.click(); }}
        onDragOver={e => { e.preventDefault(); if (!disabled) setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        role="button"
        tabIndex={0}
      >
        {preview
          ? <img src={preview} alt="Imagen base" className="ia-media-upload-preview" />
          : (
            <div className="ia-media-upload-placeholder">
              <span className="ia-media-upload-icon">🖼</span>
              <strong>Arrastra o haz clic</strong>
              <span>PNG, JPG o WebP</span>
            </div>
          )}
        <input ref={imgRef} type="file" accept="image/*" hidden disabled={disabled}
          onChange={e => { const f = e.target.files?.[0]; if (f) onPickFile(f); e.target.value = ""; }} />
      </div>

      {(loadingLibrary || libraryImages.length > 0) && (
        <div className="ia-media-library">
          <span className="ia-media-library-label">Desde tu biblioteca</span>
          <div className="ia-media-library-scroll">
            {loadingLibrary && <span className="ia-media-library-loading">Cargando…</span>}
            {libraryImages.map(img => (
              <button
                key={img.name}
                type="button"
                className={`ia-media-library-thumb${preview === img.url ? " active" : ""}`}
                disabled={disabled}
                title={img.name}
                onClick={() => onPickUrl(img.url)}
              >
                <img
                  src={`/api/assets/thumbnail/image/${encodeURIComponent(img.name)}`}
                  alt=""
                  onError={e => { (e.target as HTMLImageElement).src = img.url; }}
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
