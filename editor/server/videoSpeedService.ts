import { spawnSync } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { DIRS } from "./userDataService.js";

const CACHE_DIR = path.join(DIRS.workspace, "cache", "speed");

function ffmpegAvailable(): boolean {
  const r = spawnSync("ffmpeg", ["-version"], { encoding: "utf-8" });
  return r.status === 0;
}

function atempoChain(rate: number): string {
  let r = rate;
  const parts: string[] = [];
  while (r > 2) { parts.push("atempo=2.0"); r /= 2; }
  while (r < 0.5) { parts.push("atempo=0.5"); r /= 0.5; }
  if (Math.abs(r - 1) > 0.01) parts.push(`atempo=${r.toFixed(4)}`);
  return parts.length ? parts.join(",") : "atempo=1.0";
}

function resolveVideoPath(serverSrc: string): string | null {
  const m = serverSrc.match(/\/user-assets\/videos\/(.+)$/);
  if (!m) return null;
  const file = path.join(DIRS.videos, decodeURIComponent(m[1]!));
  return fs.existsSync(file) ? file : null;
}

function cacheKey(file: string, rate: number, maintainPitch: boolean): string {
  const stat = fs.statSync(file);
  return crypto.createHash("sha1")
    .update(`${file}:${stat.size}:${stat.mtimeMs}:${rate}:${maintainPitch}`)
    .digest("hex")
    .slice(0, 16);
}

export async function speedVideoFile(
  inputPath: string,
  rate: number,
  maintainPitch: boolean,
): Promise<string> {
  if (!ffmpegAvailable()) return inputPath;
  if (Math.abs(rate - 1) < 0.01) return inputPath;

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const key = cacheKey(inputPath, rate, maintainPitch);
  const out = path.join(CACHE_DIR, `${key}_${rate.toFixed(2)}x.mp4`);
  if (fs.existsSync(out)) return out;

  const vFilter = `setpts=PTS/${rate.toFixed(4)}`;
  const aFilter = maintainPitch ? atempoChain(rate) : `atempo=${Math.min(2, Math.max(0.5, rate)).toFixed(4)}`;

  const args = [
    "-y", "-i", inputPath,
    "-filter_complex", `[0:v]${vFilter}[v];[0:a]${aFilter}[a]`,
    "-map", "[v]", "-map", "[a]?",
    "-c:v", "libx264", "-preset", "fast", "-crf", "18",
    "-c:a", "aac", "-b:a", "192k",
    out,
  ];

  const r = spawnSync("ffmpeg", args, { encoding: "utf-8" });
  if (r.status !== 0 || !fs.existsSync(out)) {
    const fallback = spawnSync("ffmpeg", [
      "-y", "-i", inputPath, "-filter:v", vFilter, "-an", out,
    ], { encoding: "utf-8" });
    if (fallback.status !== 0 || !fs.existsSync(out)) return inputPath;
  }
  return out;
}

type ClipLike = {
  type?: string;
  props?: Record<string, unknown>;
};

/** Preprocesa vídeos con maintainPitch para export (playbackRate → 1, serverSrc cache). */
export async function prepareClipsForRender(clips: ClipLike[]): Promise<ClipLike[]> {
  const out: ClipLike[] = [];
  const urlMap = new Map<string, string>();

  for (const clip of clips) {
    if (clip.type !== "video" || !clip.props) {
      out.push(clip);
      continue;
    }
    const rate = Math.min(4, Math.max(0.25, Number(clip.props.playbackRate) || 1));
    const maintainPitch = clip.props.maintainPitch !== false;
    const src = String(clip.props.serverSrc || clip.props.src || "");
    if (Math.abs(rate - 1) < 0.01 || !maintainPitch || !src.includes("/user-assets/videos/")) {
      out.push(clip);
      continue;
    }

    const filePath = resolveVideoPath(src);
    if (!filePath) {
      out.push(clip);
      continue;
    }

    const cacheKeyStr = `${filePath}:${rate}`;
    let cachedUrl = urlMap.get(cacheKeyStr);
    if (!cachedUrl) {
      const processed = await speedVideoFile(filePath, rate, true);
      cachedUrl = processed.startsWith(CACHE_DIR)
        ? `/api/cache/speed/${encodeURIComponent(path.basename(processed))}`
        : src;
      urlMap.set(cacheKeyStr, cachedUrl);
    }

    out.push({
      ...clip,
      props: {
        ...clip.props,
        serverSrc: cachedUrl,
        src: cachedUrl,
        playbackRate: 1,
        _speedPreprocessed: rate,
      },
    });
  }
  return out;
}
