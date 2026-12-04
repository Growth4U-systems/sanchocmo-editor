import type { ClipTransform } from "../compositions/DynamicSequence";

export type StickerPreset = {
  id: string;
  label: string;
  emoji: string;
  animacion?: "none" | "bounce" | "spin" | "pulse" | "shake";
  colorFondo?: string;
  transform?: Partial<ClipTransform>;
};

export type StickerCategory = {
  id: string;
  label: string;
  icon: string;
  presets: StickerPreset[];
};

const T = (partial: Partial<ClipTransform>): Partial<ClipTransform> => partial;

export const STICKER_CATALOG: StickerCategory[] = [
  {
    id: "educacion",
    label: "Educación",
    icon: "📚",
    presets: [
      { id: "libro", label: "Libro", emoji: "📚", animacion: "bounce" },
      { id: "graduacion", label: "Graduación", emoji: "🎓", animacion: "pulse" },
      { id: "lapiz", label: "Lápiz", emoji: "✏️", animacion: "shake" },
      { id: "nota", label: "Nota", emoji: "📝", colorFondo: "rgba(34,211,238,0.15)" },
      { id: "bombilla", label: "Idea", emoji: "💡", animacion: "pulse" },
      { id: "micro", label: "Clase", emoji: "🎤", animacion: "bounce" },
      { id: "pizarra", label: "Pizarra", emoji: "📋" },
      { id: "trofeo", label: "Logro", emoji: "🏆", animacion: "bounce", colorFondo: "rgba(255,215,0,0.12)" },
    ],
  },
  {
    id: "impacto",
    label: "Impacto",
    icon: "🔥",
    presets: [
      { id: "cohete", label: "Lanzamiento", emoji: "🚀", animacion: "bounce" },
      { id: "fuego", label: "Trending", emoji: "🔥", animacion: "pulse" },
      { id: "rayo", label: "Rápido", emoji: "⚡", animacion: "shake" },
      { id: "estrella", label: "Destacado", emoji: "⭐", animacion: "spin" },
      { id: "objetivo", label: "Meta", emoji: "🎯", animacion: "pulse" },
      { id: "check", label: "Hecho", emoji: "✅", colorFondo: "rgba(34,211,238,0.2)" },
      { id: "pin", label: "Clave", emoji: "📌" },
      { id: "nuevo", label: "Nuevo", emoji: "✨", animacion: "pulse" },
    ],
  },
  {
    id: "comunicacion",
    label: "Comunicación",
    icon: "💬",
    presets: [
      { id: "chat", label: "Diálogo", emoji: "💬", animacion: "bounce" },
      { id: "megafono", label: "Anuncio", emoji: "📣", animacion: "shake" },
      { id: "corazon", label: "Gracias", emoji: "❤️", animacion: "pulse" },
      { id: "aplausos", label: "Bravo", emoji: "👏", animacion: "shake" },
      { id: "mano", label: "Hola", emoji: "👋", animacion: "bounce" },
      { id: "pulgar", label: "Like", emoji: "👍" },
    ],
  },
  {
    id: "flags",
    label: "Banderas",
    icon: "🌍",
    presets: [
      { id: "es", label: "España", emoji: "🇪🇸" },
      { id: "mx", label: "México", emoji: "🇲🇽" },
      { id: "ar", label: "Argentina", emoji: "🇦🇷" },
      { id: "co", label: "Colombia", emoji: "🇨🇴" },
      { id: "us", label: "EE.UU.", emoji: "🇺🇸" },
      { id: "gb", label: "Reino Unido", emoji: "🇬🇧" },
      { id: "fr", label: "Francia", emoji: "🇫🇷" },
      { id: "de", label: "Alemania", emoji: "🇩🇪" },
      { id: "br", label: "Brasil", emoji: "🇧🇷" },
      { id: "eu", label: "Unión Europea", emoji: "🇪🇺" },
    ],
  },
  {
    id: "brand",
    label: "Marca",
    icon: "🌱",
    presets: [
      { id: "brand-accent", label: "Acento de marca", emoji: "🌱", animacion: "pulse", colorFondo: "#22D3EE", transform: T({ w: 18, h: 18 }) },
      { id: "school", label: "Empresa", emoji: "🏢", colorFondo: "rgba(15,23,42,0.85)" },
      { id: "online", label: "Online", emoji: "💻", animacion: "bounce" },
      { id: "cert", label: "Certificado", emoji: "📜", animacion: "bounce" },
      { id: "chart-up", label: "Progreso", emoji: "📈", animacion: "pulse" },
    ],
  },
  {
    id: "tech",
    label: "Tech",
    icon: "💾",
    presets: [
      { id: "code", label: "Código", emoji: "💻", animacion: "pulse" },
      { id: "robot", label: "IA", emoji: "🤖", animacion: "bounce" },
      { id: "gear", label: "Config", emoji: "⚙️", animacion: "spin" },
      { id: "link", label: "Enlace", emoji: "🔗" },
      { id: "lock", label: "Seguro", emoji: "🔒", colorFondo: "rgba(107,203,255,0.15)" },
      { id: "cloud", label: "Cloud", emoji: "☁️", animacion: "pulse" },
      { id: "bug", label: "Debug", emoji: "🐛", animacion: "shake" },
      { id: "database", label: "Datos", emoji: "🗄️" },
    ],
  },
  {
    id: "emociones",
    label: "Emociones",
    icon: "😊",
    presets: [
      { id: "smile", label: "Feliz", emoji: "😊", animacion: "bounce" },
      { id: "think", label: "Pensando", emoji: "🤔", animacion: "pulse" },
      { id: "wow", label: "Wow", emoji: "😮", animacion: "shake" },
      { id: "party", label: "Celebrar", emoji: "🎉", animacion: "bounce" },
      { id: "cool", label: "Genial", emoji: "😎" },
      { id: "eyes", label: "Atención", emoji: "👀", animacion: "pulse" },
    ],
  },
  {
    id: "flechas",
    label: "Flechas",
    icon: "➡️",
    presets: [
      { id: "arr-r", label: "Derecha", emoji: "➡️", transform: T({ w: 14, h: 14 }) },
      { id: "arr-l", label: "Izquierda", emoji: "⬅️", transform: T({ w: 14, h: 14 }) },
      { id: "arr-u", label: "Arriba", emoji: "⬆️", transform: T({ w: 14, h: 14 }) },
      { id: "arr-d", label: "Abajo", emoji: "⬇️", transform: T({ w: 14, h: 14 }) },
      { id: "arr-curve", label: "Siguiente", emoji: "↪️", animacion: "bounce" },
      { id: "point", label: "Señalar", emoji: "👉", animacion: "shake" },
    ],
  },
  {
    id: "social",
    label: "Social",
    icon: "📱",
    presets: [
      { id: "bell", label: "Notificación", emoji: "🔔", animacion: "shake" },
      { id: "share", label: "Compartir", emoji: "📤", animacion: "bounce" },
      { id: "subscribe", label: "Suscríbete", emoji: "📺", colorFondo: "rgba(255,107,107,0.15)" },
      { id: "comment", label: "Comenta", emoji: "💭" },
      { id: "gift", label: "Regalo", emoji: "🎁", animacion: "pulse" },
    ],
  },
];

export function findStickerPreset(id: string): StickerPreset | undefined {
  for (const cat of STICKER_CATALOG) {
    const p = cat.presets.find(x => x.id === id);
    if (p) return p;
  }
  return undefined;
}
