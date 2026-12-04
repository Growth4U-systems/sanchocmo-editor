import type { Clip, ClipTransform, ClipType } from "./DynamicSequence";
import { coerceMultilineProp } from "../utils/parseStructuredData";

const MULTILINE_PROP_KEYS: Partial<Record<ClipType, string[]>> = {
  bulletlist: ["items"],
  steps: ["items"],
  pricing: ["items"],
  iconrow: ["items"],
  modulecard: ["items"],
  barchart: ["datos"],
  milestones: ["hitos"],
};

/** Transform usado en render — coincide con el editor (w/h del box se respetan). */
export function getRenderTransform(clip: Clip): ClipTransform | null {
  return clip.transform ?? null;
}

export function normalizeClipProps(clip: Clip): Clip {
  const keys = MULTILINE_PROP_KEYS[clip.type];
  if (!keys?.length) return clip;

  const props = { ...clip.props };
  for (const key of keys) {
    if (key in props) {
      props[key] = coerceMultilineProp(props[key]);
    }
  }
  return { ...clip, props };
}

export function normalizeClipsForRender(clips: Clip[]): Clip[] {
  return clips.map(c => normalizeClipProps(c));
}

const DEFAULT_RENDER_MEDIA_BASE = "http://127.0.0.1:3002";

/** Convierte URLs relativas o del proxy Vite (:3000) a URL absoluta para render headless. */
export function absolutizeMediaUrl(url: string, base = DEFAULT_RENDER_MEDIA_BASE): string {
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith("blob:")) return trimmed;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed
      .replace(/^http:\/\/localhost:3000\//, `${base}/`)
      .replace(/^http:\/\/127\.0\.0\.1:3000\//, `${base}/`);
  }
  if (trimmed.startsWith("/")) return `${base}${trimmed}`;
  return trimmed;
}

function resolveClipMediaSrc(props: Record<string, unknown>): string {
  const server = String(props.serverSrc ?? "").trim();
  const src = String(props.src ?? "").trim();
  return server || src;
}

/** Prepara clips para export: normaliza props, resuelve serverSrc y absolutiza URLs de media. */
export function prepareClipsForExport(clips: Clip[], mediaBaseUrl?: string): Clip[] {
  const base = mediaBaseUrl ?? DEFAULT_RENDER_MEDIA_BASE;
  const mediaTypes = new Set<ClipType>(["video", "audio", "imageoverlay"]);

  return normalizeClipsForRender(
    clips.map(c => {
      if (!mediaTypes.has(c.type)) return c;
      const props = { ...c.props };
      const resolved = resolveClipMediaSrc(props);
      if (!resolved) return c;
      const absolute = absolutizeMediaUrl(resolved, base);
      props.src = absolute;
      if (props.serverSrc) props.serverSrc = absolute;
      return { ...c, props };
    }),
  );
}
