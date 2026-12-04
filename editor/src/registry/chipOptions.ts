import type { ChipOption } from "./types";
export const POS_V: ChipOption[] = [
  { value: "top", label: "Arriba" }, { value: "center", label: "Centro" }, { value: "bottom", label: "Abajo" },
];
export const TEMA: ChipOption[] = [
  { value: "dark", label: "Oscuro" }, { value: "light", label: "Claro" },
];
export const TRANS: ChipOption[] = [
  { value: "fade", label: "Fundido" }, { value: "glitch", label: "Glitch" },
  { value: "slide", label: "Deslizar" }, { value: "zoom", label: "Zoom" },
  { value: "blur", label: "Blur" }, { value: "wipe", label: "Barrido" },
  { value: "pixel", label: "Píxeles" }, { value: "blinds", label: "Persianas" },
  { value: "clock", label: "Reloj" }, { value: "iris", label: "Iris" },
  { value: "push", label: "Empuje" }, { value: "dipblack", label: "Negro" },
  // Mezclan de verdad los dos planos (entre dos clips de vídeo).
  { value: "crossfade", label: "Disolvencia" }, { value: "slideover", label: "Deslizar encima" },
  { value: "zoomthrough", label: "Zoom entre planos" },
];
export const IMG_POS: ChipOption[] = [
  { value: "top-left", label: "↖" }, { value: "top-right", label: "↗" },
  { value: "bottom-left", label: "↙" }, { value: "bottom-right", label: "↘" },
  { value: "center", label: "◎" },
];
export const ANIM: ChipOption[] = [
  { value: "ninguna", label: "Ninguna" },
  { value: "fade", label: "Fundido" },
  { value: "slide-up", label: "Subir" },
  { value: "kenburns", label: "Ken Burns" },
  { value: "zoom-in", label: "Zoom in" },
];
export const LOGO_REVEAL: ChipOption[] = [
  { value: "fade", label: "Fade" },
  { value: "bounce", label: "Bounce" },
  { value: "glitch", label: "Glitch" },
  { value: "spin", label: "Spin" },
];
/** Animaciones de entrada del freeblock (ids = switch en FreeBlock.tsx) */
export const FREEBLOCK_ANIM: ChipOption[] = [
  { value: "fade-up", label: "Subida" },
  { value: "fade", label: "Fundido" },
  { value: "scale-in", label: "Escala" },
  { value: "pop", label: "Pop" },
  { value: "slide-right", label: "Desde izq." },
  { value: "slide-left", label: "Desde der." },
  { value: "fade-down", label: "Bajada" },
  { value: "none", label: "Ninguna" },
];
export const OBJECT_FIT: ChipOption[] = [
  { value: "contain", label: "Contener" }, { value: "cover", label: "Cubrir" }, { value: "fill", label: "Estirar" },
];
export const BAR_ANIM: ChipOption[] = [
  { value: "fill", label: "Rellenar" }, { value: "grow", label: "Crecer" },
];
export const CTA_ESTILO: ChipOption[] = [
  { value: "pill", label: "Pill" }, { value: "rectangle", label: "Rectángulo" }, { value: "outline", label: "Outline" },
];
export const BADGE_ESTILO: ChipOption[] = [
  { value: "solid", label: "Neón sólido" }, { value: "outline", label: "Neón outline" }, { value: "ghost", label: "Neón suave" },
];
export const BADGE_TAMANO: ChipOption[] = [
  { value: "sm", label: "S" }, { value: "md", label: "M" }, { value: "lg", label: "L" },
];
export const BULLET_ICONOS: ChipOption[] = [
  { value: "✓", label: "✓" }, { value: "•", label: "•" }, { value: "→", label: "→" },
  { value: "★", label: "★" }, { value: "1", label: "1" },
];
export const ICONROW_ANIM: ChipOption[] = [
  { value: "pop", label: "Pop" }, { value: "bounce", label: "Rebote" },
  { value: "pulse", label: "Pulso" }, { value: "none", label: "Ninguna" },
];
export const ICONROW_LAYOUT: ChipOption[] = [
  { value: "row", label: "Fila" }, { value: "grid", label: "Columna" },
];
export const PROFILE_LAYOUT: ChipOption[] = [
  { value: "horizontal", label: "Horizontal" }, { value: "vertical", label: "Vertical" },
];
export const ALERT_TIPO: ChipOption[] = [
  { value: "info", label: "Info" }, { value: "success", label: "Éxito" },
  { value: "warning", label: "Aviso" }, { value: "error", label: "Urgente" },
];
export const ALERT_ANCHO: ChipOption[] = [
  { value: "compact", label: "Compacto" }, { value: "full", label: "Ancho" },
];
export const AUDIO_ROL: ChipOption[] = [
  { value: "normal", label: "Normal" },
  { value: "voz", label: "Voz" },
  { value: "musica", label: "Música fondo" },
  { value: "efecto", label: "Efecto" },
];
export const ALIGN: ChipOption[] = [
  { value: "left", label: "Izq" }, { value: "center", label: "Centro" }, { value: "right", label: "Der" },
];
export const SHAPE_TYPES: ChipOption[] = [
  { value: "rectangle", label: "Rectángulo" }, { value: "circle", label: "Círculo" }, { value: "line", label: "Línea" },
];
export const LINE_ORIENT: ChipOption[] = [
  { value: "horizontal", label: "—" }, { value: "vertical", label: "|" },
  { value: "diagonal45", label: "╱" }, { value: "diagonal135", label: "╲" },
];
export const STICKER_ANIM: ChipOption[] = [
  { value: "bounce", label: "Rebote" }, { value: "pulse", label: "Pulso" },
  { value: "spin", label: "Giro" }, { value: "shake", label: "Vibrar" }, { value: "none", label: "Ninguna" },
];
export const STICKER_EMOJIS: ChipOption[] = [
  { value: "🚀", label: "🚀" }, { value: "✨", label: "✨" }, { value: "💡", label: "💡" },
  { value: "🔥", label: "🔥" }, { value: "✅", label: "✅" }, { value: "⚡", label: "⚡" },
  { value: "🎯", label: "🎯" }, { value: "💬", label: "💬" }, { value: "📌", label: "📌" },
  { value: "⭐", label: "⭐" }, { value: "❤️", label: "❤️" }, { value: "👏", label: "👏" },
];

export { GOOGLE_FONT_OPTIONS } from "../brand/googleFonts";
