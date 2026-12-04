/**
 * Paleta por defecto de AIEditor (neutra). El usuario puede sobreescribirla en
 * ⚙ Ajustes → Marca; los componentes leen los colores efectivos vía `useBrand()`.
 */
export const colors = {
  primary: "#6366F1",    // Índigo principal
  secondary: "#A5B4FC",  // Lavanda claro
  accent: "#22D3EE",     // Cian acento (CTAs, detalles)
  text: "#0F172A",       // Texto sobre fondos claros

  // Colores extendidos
  amber: "#F59E0B",      // Ámbar
  coral: "#F43F5E",      // Coral
  teal: "#0F172A",       // Fondo oscuro principal
  charcoal: "#1E293B",   // Gris carbón (fondos oscuros)
  beige: "#E2E8F0",      // Gris claro cálido (fondos claros)
  cream: "#F8FAFC",      // Blanco roto (texto sobre oscuro / logo)
  white: "#FFFFFF",
} as const;

export type ColorKey = keyof typeof colors;
