import { colors } from "../brand/colors";

export type BrandChip = { label: string; hex: string };

export const BRAND_CHIPS: BrandChip[] = [
  { label: "Morado", hex: colors.primary },
  { label: "Lavanda", hex: colors.secondary },
  { label: "Lima", hex: colors.accent },
  { label: "Ámbar", hex: colors.amber },
  { label: "Coral", hex: colors.coral },
  { label: "Petróleo", hex: colors.teal },
  { label: "Carbón", hex: colors.charcoal },
  { label: "Beige", hex: colors.beige },
  { label: "Crema", hex: colors.cream },
  { label: "Blanco", hex: colors.white },
];

export type ParsedColor = {
  hex: string;
  opacity: number;
  transparent: boolean;
  display: string;
};

const HEX6 = /^#[0-9A-Fa-f]{6}$/;
const HEX8 = /^#([0-9A-Fa-f]{6})([0-9A-Fa-f]{2})$/;
const RGBA =
  /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|0?\.\d+|1(?:\.0)?))?\s*\)$/i;

export function isValidHex6(value: string): boolean {
  return HEX6.test(value);
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function byteToHex(n: number): string {
  return clampByte(n).toString(16).padStart(2, "0");
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return null;
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
}

export function parseColor(value: string | null | undefined): ParsedColor {
  const raw = (value ?? "").trim();

  if (!raw || raw === "transparent") {
    return { hex: "#000000", opacity: 0, transparent: true, display: "transparent" };
  }

  const hex8 = raw.match(HEX8);
  if (hex8) {
    const hex = `#${hex8[1]}`;
    const alpha = parseInt(hex8[2], 16) / 255;
    if (alpha <= 0) {
      return { hex, opacity: 0, transparent: true, display: "transparent" };
    }
    return {
      hex,
      opacity: Math.round(alpha * 100),
      transparent: false,
      display: alpha < 1 ? `${hex}${hex8[2]}` : hex,
    };
  }

  if (isValidHex6(raw)) {
    return { hex: raw, opacity: 100, transparent: false, display: raw };
  }

  const rgba = raw.match(RGBA);
  if (rgba) {
    const hex = `#${byteToHex(+rgba[1])}${byteToHex(+rgba[2])}${byteToHex(+rgba[3])}`;
    const alpha = rgba[4] === undefined ? 1 : +rgba[4];
    if (alpha <= 0) {
      return { hex, opacity: 0, transparent: true, display: "transparent" };
    }
    return {
      hex,
      opacity: Math.round(alpha * 100),
      transparent: false,
      display: alpha < 1 ? `rgba(${rgba[1]},${rgba[2]},${rgba[3]},${alpha})` : hex,
    };
  }

  return { hex: "#888888", opacity: 100, transparent: false, display: raw };
}

export function formatColor(hex: string, opacity: number, transparent: boolean): string {
  if (transparent || opacity <= 0) return "transparent";
  if (!isValidHex6(hex)) return hex;

  if (opacity < 100) {
    const alpha = Math.round((opacity / 100) * 255)
      .toString(16)
      .padStart(2, "0");
    return `${hex}${alpha}`;
  }

  return hex;
}

export function formatColorLabel(parsed: ParsedColor): string {
  if (parsed.transparent) return "transp.";
  if (parsed.opacity < 100 && parsed.display.startsWith("#")) {
    return parsed.display.toUpperCase();
  }
  return parsed.hex.toUpperCase();
}

export function swatchBackground(value: string | null | undefined): string {
  const parsed = parseColor(value);
  if (parsed.transparent) return "transparent";
  if (parsed.opacity < 100) {
    const rgb = hexToRgb(parsed.hex);
    if (rgb) return `rgba(${rgb.r},${rgb.g},${rgb.b},${parsed.opacity / 100})`;
  }
  return parsed.hex;
}
