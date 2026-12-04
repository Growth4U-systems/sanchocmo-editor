import { formatHistoryAge, type IaHistoryEntry } from "../../hooks/useIaHistory";

type MediaHistoryData = { assetUrl: string; assetType: "video" | "image" };

type Props = {
  items: IaHistoryEntry<MediaHistoryData>[];
  activeUrl?: string | null;
  onSelect: (item: IaHistoryEntry<MediaHistoryData>) => void;
  onClear: () => void;
};

export function MediaHistoryStrip({ items, activeUrl, onSelect, onClear }: Props) {
  if (items.length === 0) return null;

  return (
    <div className="ia-media-history">
      <div className="ia-media-history-head">
        <span className="ia-media-history-title">Esta sesión</span>
        <button type="button" className="ia-media-history-clear" onClick={onClear}>Limpiar</button>
      </div>
      <div className="ia-media-history-scroll">
        {items.map(item => (
          <button
            key={item.id}
            type="button"
            className={`ia-media-history-item${activeUrl === item.data.assetUrl ? " active" : ""}`}
            onClick={() => onSelect(item)}
            title={item.briefLabel}
          >
            <div className="ia-media-history-thumb">
              {item.data.assetType === "image"
                ? <img src={item.data.assetUrl} alt="" />
                : <video src={item.data.assetUrl} muted playsInline />}
            </div>
            <span className="ia-media-history-meta">
              {item.data.assetType === "image" ? "🎨" : "🎬"} {formatHistoryAge(item.timestamp)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
