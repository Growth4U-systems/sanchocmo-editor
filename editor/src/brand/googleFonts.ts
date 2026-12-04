import type { ChipOption } from "../registry/types";

export type GoogleFontId =
  | "figtree"
  | "inter"
  | "poppins"
  | "roboto"
  | "open-sans"
  | "montserrat"
  | "lora"
  | "hanken-grotesk";

const LOADED: Record<GoogleFontId, string> = {
  figtree: '"Figtree"', inter: '"Inter"', poppins: '"Poppins"', roboto: '"Roboto"',
  "open-sans": '"Open Sans"', montserrat: '"Montserrat"', lora: '"Lora"',
  "hanken-grotesk": '"Hanken Grotesk"',
};

export const GOOGLE_FONT_OPTIONS: ChipOption[] = [
  { value: "figtree", label: "Figtree (marca)" },
  { value: "inter", label: "Inter" },
  { value: "poppins", label: "Poppins" },
  { value: "roboto", label: "Roboto" },
  { value: "open-sans", label: "Open Sans" },
  { value: "montserrat", label: "Montserrat" },
  { value: "lora", label: "Lora" },
  { value: "hanken-grotesk", label: "Hanken Grotesk" },
];

export function resolveFontFamily(fontId?: string): string {
  if (!fontId || fontId === "figtree") return LOADED.figtree;
  return LOADED[fontId as GoogleFontId] ?? LOADED.figtree;
}
