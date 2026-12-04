import fs from "fs";
import fsp from "fs/promises";
import os from "os";
import path from "path";
import { analyzeImageWithVision } from "./aiProvider.js";
import { spawnFfmpeg } from "./ffmpegUtils.js";

const VISION_PROMPT = `Analiza esta imagen de referencia para un editor de vídeo.
Describe en español y de forma concreta:
- Paleta de colores (hex aproximados si puedes)
- Tipografía y jerarquía visual
- Composición y layout
- Mood / tono (profesional, dinámico, premium…)
- Elementos reutilizables (badges, cards, gradientes, iconos)
Máximo 120 palabras. Sin introducción.`;

export async function extractVideoFrameJpeg(videoPath: string): Promise<string> {
  const out = path.join(os.tmpdir(), `aieditor-frame-${Date.now()}.jpg`);
  await new Promise<void>((resolve, reject) => {
    const proc = spawnFfmpeg(
      ["-ss", "1", "-i", videoPath, "-frames:v", "1", "-q:v", "2", "-y", out],
      { stdio: "ignore" },
    );
    proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error("ffmpeg frame extract failed"))));
    proc.on("error", reject);
  });
  return out;
}

async function readImageBase64(filePath: string): Promise<{ base64: string; mediaType: string }> {
  const buf = await fsp.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mediaType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  return { base64: buf.toString("base64"), mediaType };
}

/** Analiza imagen o frame de vídeo con visión IA */
export async function analyzeVisualReference(
  filePath: string,
  userPrompt: string,
  type: "image" | "video",
): Promise<string> {
  let imagePath = filePath;
  let tempFrame: string | null = null;
  try {
    if (type === "video") {
      tempFrame = await extractVideoFrameJpeg(filePath);
      imagePath = tempFrame;
    }
    const { base64, mediaType } = await readImageBase64(imagePath);
    const context = userPrompt.trim()
      ? `${VISION_PROMPT}\n\nContexto del usuario: ${userPrompt.trim()}`
      : VISION_PROMPT;
    return await analyzeImageWithVision(base64, mediaType, context, { task: "vision" });
  } finally {
    if (tempFrame && fs.existsSync(tempFrame)) {
      await fsp.unlink(tempFrame).catch(() => {});
    }
  }
}

export async function analyzeReferenceUrls(
  refs: { url: string; type: "image" | "video"; name: string; prompt: string }[],
  resolveFile: (type: "video" | "image" | "audio", filename: string) => string | null,
): Promise<{ name: string; prompt: string; analisisVisual: string }[]> {
  const results: { name: string; prompt: string; analisisVisual: string }[] = [];
  for (const ref of refs.slice(0, 5)) {
    const parsed = ref.url.match(/\/(videos|images|audio)\/([^/?#]+)/i);
    if (!parsed) continue;
    const folder = parsed[1]!;
    const resolveType = folder === "videos" ? "video" : folder === "images" ? "image" : "audio";
    const filePath = resolveFile(resolveType, decodeURIComponent(parsed[2]!));
    if (!filePath || !fs.existsSync(filePath)) continue;
    try {
      const analisisVisual = await analyzeVisualReference(
        filePath,
        ref.prompt,
        ref.type === "video" ? "video" : "image",
      );
      results.push({ name: ref.name, prompt: ref.prompt, analisisVisual });
    } catch (err) {
      console.warn("[vision] skip", ref.name, err);
    }
  }
  return results;
}
