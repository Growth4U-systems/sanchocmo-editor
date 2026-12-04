/**
 * Identidad por defecto. Todo esto es configurable por el usuario en
 * ⚙ Ajustes → Marca (nombre, web, eslogan, logo) y se guarda en config.json.
 */
export const brand = {
  name: "AIEditor",
  tagline: "",
  logo: {
    white: "/assets/logo-white.svg",
    dark: "/assets/logo-dark.svg",
  },
  social: {
    web: "",
  },
} as const;

// Dimensiones estándar de vídeo
export const videoConfig = {
  width: 1920,
  height: 1080,
  fps: 30,
} as const;
