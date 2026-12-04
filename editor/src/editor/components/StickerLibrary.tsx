import { useMemo, useState } from "react";
import { STICKER_CATALOG, type StickerPreset } from "../../elements/stickerCatalog";

type Props = {
  onAddSticker: (preset: StickerPreset) => void;
};

export function StickerLibrary({ onAddSticker }: Props) {
  const [categoryId, setCategoryId] = useState(STICKER_CATALOG[0]?.id ?? "educacion");
  const [search, setSearch] = useState("");

  const category = STICKER_CATALOG.find(c => c.id === categoryId) ?? STICKER_CATALOG[0]!;

  const presets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = category.presets;
    if (!q) return base;
    return base.filter(p =>
      p.label.toLowerCase().includes(q) || p.emoji.includes(q),
    );
  }, [category, search]);

  return (
    <div className="sticker-library">
      <input
        className="panel-search"
        placeholder="Buscar sticker…"
        value={search}
        onChange={e => setSearch(e.target.value)}
      />
      <div className="sticker-cat-row">
        {STICKER_CATALOG.map(cat => (
          <button
            key={cat.id}
            type="button"
            className={`sticker-cat-btn${cat.id === categoryId ? " active" : ""}`}
            title={cat.label}
            onClick={() => { setCategoryId(cat.id); setSearch(""); }}
          >
            {cat.icon}
          </button>
        ))}
      </div>
      <div className="sticker-cat-label">{category.label}</div>
      <div className="sticker-grid">
        {presets.map(preset => (
          <button
            key={preset.id}
            type="button"
            className="sticker-preset"
            title={`${preset.label} — clic o arrastra`}
            draggable
            onDragStart={e => {
              e.dataTransfer.setData("stickerPresetId", preset.id);
              e.dataTransfer.effectAllowed = "copy";
            }}
            onClick={() => onAddSticker(preset)}
          >
            <span className="sticker-preset-emoji">{preset.emoji}</span>
            <span className="sticker-preset-label">{preset.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
