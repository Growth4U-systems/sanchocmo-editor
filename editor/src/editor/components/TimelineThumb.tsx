import type { Clip } from "../../compositions/DynamicSequence";

type Props = {
  clip: Clip;
};

/**
 * Renderiza el contenido visual del clip dentro del segmento de la timeline:
 *  - colorbg: fondo sólido o gradiente
 *  - imageoverlay / video: imagen de fondo
 *  - text / lowerthird / overlay / typewriter / countup: texto truncado
 *  - resto: nada (solo el icono del meta)
 */
export function TimelineThumb({ clip }: Props) {
  const p = clip.props as Record<string, unknown>;

  if (clip.type === "colorbg" && p.color) {
    const bg = p.color2
      ? `linear-gradient(${p.angulo ?? 180}deg, ${p.color}, ${p.color2})`
      : (p.color as string);
    return (
      <div style={{
        position: "absolute", inset: 0,
        background: bg, opacity: 0.7,
      }} />
    );
  }

  if ((clip.type === "imageoverlay" || clip.type === "video") && (p.src || p.serverSrc)) {
    const url = (p.serverSrc ?? p.src) as string;
    return (
      <div style={{
        position: "absolute", inset: 0,
        backgroundImage: `url(${url})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        opacity: 0.45,
      }} />
    );
  }

  const textByType: Record<string, unknown> = {
    text: p.titulo,
    lowerthird: p.nombre,
    overlay: p.texto,
    typewriter: p.text,
    countup: `${p.from ?? 0}…${p.to ?? 0}`,
  };
  const raw = textByType[clip.type];
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const text = String(raw).slice(0, 20);
  if (!text) return null;

  return (
    <div style={{
      position: "absolute", inset: 0,
      display: "flex", alignItems: "center", justifyContent: "center",
      color: "rgba(255,255,255,0.85)",
      fontSize: 11, fontWeight: 600,
      padding: "0 8px",
      textAlign: "center",
      whiteSpace: "nowrap",
      overflow: "hidden",
      pointerEvents: "none",
    }}>
      {text}
    </div>
  );
}
