/** Guía de capacidades IA — texto orientado al usuario del editor */

export type IaNeed =
  | "text"
  | "vision"
  | "whisper"
  | "minimax-video"
  | "higgsfield-image"
  | "higgsfield-video"
  | "heygen-avatar";

export type IaCapability = {
  id: string;
  icon: string;
  title: string;
  where: string;
  what: string;
  needs: IaNeed[];
  optionalNeeds?: IaNeed[];
};

export const IA_CAPABILITIES: IaCapability[] = [
  {
    id: "montaje",
    icon: "🎬",
    title: "Montar vídeo completo",
    where: "IA → Montar proyecto",
    what: "Subes vídeos, logos y música con un brief → la IA arma el timeline.",
    needs: ["text"],
    optionalNeeds: ["vision"],
  },
  {
    id: "graficos",
    icon: "✨",
    title: "Gráficos sobre tu vídeo",
    where: "IA → Añadir a la escena",
    what: "Títulos, badges, listas y CTAs encima del vídeo existente.",
    needs: ["text"],
    optionalNeeds: ["vision"],
  },
  {
    id: "elementos",
    icon: "🧩",
    title: "Elementos para biblioteca",
    where: "Añadir → Mis elementos",
    what: "Presets reutilizables (stickers, tarjetas…) que guardas y reutilizas.",
    needs: ["text"],
    optionalNeeds: ["vision"],
  },
  {
    id: "transcribe",
    icon: "🎙",
    title: "Transcripción",
    where: "Subtítulos",
    what: "Whisper en tu equipo. Gratis, sin API. Primera vez ~465 MB.",
    needs: ["whisper"],
  },
  {
    id: "t2v",
    icon: "🎬",
    title: "Texto → Vídeo",
    where: "IA → Media IA",
    what: "Genera un clip de vídeo nuevo desde un prompt.",
    needs: ["minimax-video"],
  },
  {
    id: "i2v-mm",
    icon: "🖼",
    title: "Imagen → Vídeo (MiniMax)",
    where: "IA → Media IA",
    what: "Anima una imagen con movimiento cinematográfico.",
    needs: ["minimax-video"],
  },
  {
    id: "t2i",
    icon: "🎨",
    title: "Texto → Imagen",
    where: "IA → Media IA",
    what: "Genera una imagen desde descripción (Flux).",
    needs: ["higgsfield-image"],
  },
  {
    id: "i2v-hf",
    icon: "✨",
    title: "Imagen → Vídeo (Higgsfield)",
    where: "IA → Media IA",
    what: "Anima una imagen con DoP.",
    needs: ["higgsfield-video"],
  },
  {
    id: "avatar",
    icon: "🧑‍💼",
    title: "Avatar que habla",
    where: "IA → Media IA → Avatar que habla",
    what: "Escribes el guion y un avatar de tu cuenta de HeyGen lo dice a cámara.",
    needs: ["heygen-avatar"],
  },
];

export const NEED_LABELS: Record<IaNeed, { label: string; keyName: string }> = {
  text: { label: "Texto / montaje", keyName: "Configurable por función en Ajustes → IA" },
  vision: { label: "Visión (referencias)", keyName: "Proveedor propio en Ajustes → IA" },
  whisper: { label: "Transcripción", keyName: "Ninguna (local)" },
  "minimax-video": { label: "Vídeo MiniMax", keyName: "MINIMAX_API_KEY" },
  "higgsfield-image": { label: "Imagen Higgsfield", keyName: "Higgsfield KEY_ID:SECRET" },
  "higgsfield-video": { label: "Vídeo Higgsfield", keyName: "Higgsfield KEY_ID:SECRET" },
  "heygen-avatar": { label: "Avatar HeyGen", keyName: "HEYGEN_API_KEY" },
};

export const TEXT_PROVIDERS = [
  {
    id: "claude" as const,
    label: "Claude",
    vendor: "Anthropic",
    desc: "Recomendado para montaje y JSON fiable.",
    keyField: "hasAnthropic" as const,
  },
  {
    id: "openai" as const,
    label: "OpenAI",
    vendor: "GPT-4.1",
    desc: "Alternativa para texto y visión.",
    keyField: "hasOpenAI" as const,
  },
  {
    id: "minimax" as const,
    label: "MiniMax M3",
    vendor: "M3 / M2.7",
    desc: "Una sola key para texto, visión y vídeo.",
    keyField: "hasMinimax" as const,
  },
  {
    id: "custom" as const,
    label: "Personalizado",
    vendor: "OpenAI-compatible",
    desc: "Ollama, LM Studio, OpenRouter, Groq, DeepSeek, Gemini…",
    keyField: "hasCustom" as const,
  },
];

export const MEDIA_PROVIDERS = [
  {
    id: "minimax" as const,
    label: "MiniMax",
    desc: "Texto→vídeo e imagen→vídeo (Hailuo 2.3).",
    modes: ["Texto → Vídeo", "Imagen → Vídeo"],
    keyField: "hasMinimax" as const,
  },
  {
    id: "higgsfield" as const,
    label: "Higgsfield",
    desc: "Texto→imagen e imagen→vídeo (Flux / DoP).",
    modes: ["Texto → Imagen", "Imagen → Vídeo"],
    keyField: "hasHiggsfield" as const,
  },
];
