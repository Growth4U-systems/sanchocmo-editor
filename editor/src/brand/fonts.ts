// Tipografías por defecto (todas libres / Google Fonts).
// "Figtree" → titulares y cuerpo. Los bloques pueden elegir otra fuente con `fontFamily` (ver googleFonts.ts).

export const fonts = {
  display: '"Figtree", "Inter", "Helvetica Neue", Arial, sans-serif',
  body: '"Figtree", "Inter", sans-serif',
} as const;

export const fontWeights = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
} as const;

export const fontSizes = {
  xs: 14,
  sm: 16,
  base: 18,
  lg: 24,
  xl: 36,
  "2xl": 56,
  "3xl": 96,
} as const;
