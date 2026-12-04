/**
 * Sustituye la cámara de una grabación por un avatar que dice el mismo guion y reajusta
 * la grabación de pantalla al ritmo del avatar. Ver docs/heygen.md → «Sustituir tu cámara».
 *
 *   npx tsx scripts/avatar-resync.mts \
 *     --screen pantalla.mov --original camara.mov --avatar avatar.mp4 \
 *     --script guion.txt --out parte1.mp4 [--pip br|bl|none] [--crop-top 48] [--dry]
 *
 * --original  grabación con la voz original (cámara o audio); solo se usa para localizar cada frase
 * --script    el guion que dijo el avatar, una frase por línea (cada línea es un ancla de sincronía)
 * --pip       esquina del recuadro del avatar (br = abajo derecha, por defecto) o none para no ponerlo
 * --crop-top  píxeles a recortar por arriba tras escalar la pantalla a 1920 (p. ej. la barra de menús)
 * --dry       solo calcula y muestra el plan, sin montar el vídeo
 *
 * No gasta créditos: transcribe en local con Whisper y monta con ffmpeg.
 * Necesita el servidor del editor en marcha (npm run ia) para transcribir.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildResyncPlan, resyncFilterGraph, type ResyncLayout, type ResyncWord } from "../server/avatarResync.js";

const API = process.env.AIEDITOR_API_URL ?? "http://127.0.0.1:3002";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string, fallback?: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1]!.startsWith("--") ? args[i + 1]! : fallback;
};
function required(name: string): string {
  const value = opt(name);
  if (!value) {
    console.error(`Falta --${name}. Uso: npx tsx scripts/avatar-resync.mts --screen … --original … --avatar … --script … --out …`);
    process.exit(1);
  }
  return value;
}

const screen = required("screen");
const original = required("original");
const avatar = required("avatar");
const scriptFile = required("script");
const out = flag("dry") ? opt("out", "") ?? "" : required("out");
const pipCorner = opt("pip", "br");
const cropTop = Number(opt("crop-top", "0"));

const duration = (file: string) => Number(execFileSync("ffprobe", [
  "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file,
]).toString().trim());

const phrases = fs.readFileSync(scriptFile, "utf8").split("\n").map(l => l.trim()).filter(Boolean);
if (phrases.length < 2) {
  console.error("El guion necesita al menos dos líneas: cada línea es un punto de sincronía.");
  process.exit(1);
}

/** Palabras con tiempo de un vídeo o audio, transcritas por el Whisper local del servidor. */
async function timedWords(file: string): Promise<ResyncWord[]> {
  const wav = path.join(os.tmpdir(), `avatar-resync-${process.pid}-${path.basename(file)}.wav`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-vn", "-ac", "1", "-ar", "16000", wav]);
  try {
    const form = new FormData();
    form.append("video", new Blob([fs.readFileSync(wav)], { type: "audio/wav" }), "audio.wav");
    const res = await fetch(`${API}/api/transcribe`, { method: "POST", body: form }).catch(() => null);
    if (!res) throw new Error(`No hay servidor en ${API}. Arráncalo con: npm run ia`);
    const data = await res.json() as { palabras?: ResyncWord[]; error?: string };
    if (!res.ok || !data.palabras) throw new Error(data.error ?? `Error al transcribir (${res.status})`);
    return data.palabras;
  } finally {
    fs.rmSync(wav, { force: true });
  }
}

let originalWords: ResyncWord[], avatarWords: ResyncWord[];
try {
  console.log("Transcribiendo la grabación original…");
  originalWords = await timedWords(original);
  console.log("Transcribiendo el avatar…");
  avatarWords = await timedWords(avatar);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}

const avatarDuration = duration(avatar);
const plan = buildResyncPlan({ phrases, originalWords, avatarWords, screenDuration: duration(screen), avatarDuration });

const pct = (n: number) => `${Math.round(n * 100)} %`;
console.log(`\nGuion localizado: ${pct(plan.coverageOriginal)} en la grabación original · ${pct(plan.coverageAvatar)} en el avatar`);
if (plan.unanchored.length) {
  console.log(`Frases sin punto de sincronía (se unen al tramo anterior): ${plan.unanchored.map(i => i + 1).join(", ")}`);
}
for (const p of plan.pieces) {
  const warn = p.rate > 1.8 || p.rate < 0.6 ? "  ← revisar: cambio de velocidad fuerte" : "";
  console.log(`  pantalla ${p.src[0].toFixed(1).padStart(6)}–${p.src[1].toFixed(1).padStart(6)} s → avatar ${p.dst[0].toFixed(1).padStart(6)}–${p.dst[1].toFixed(1).padStart(6)} s  ×${p.rate.toFixed(2)}${warn}`);
}
if (plan.coverageAvatar < 0.8) {
  console.error("\nEl avatar no parece decir este guion (menos del 80 % coincide). Revisa --script y --avatar.");
  process.exit(1);
}
if (flag("dry")) process.exit(0);

const layout: ResyncLayout = { width: 1920, height: 1080, cropTop };
if (pipCorner !== "none") {
  const w = 448, h = 252, margin = 36;
  layout.pip = { x: pipCorner === "bl" ? margin : 1920 - w - margin, y: 1080 - h - margin, width: w, height: h, radius: 24 };
}
console.log("\nMontando…");
execFileSync("ffmpeg", [
  "-v", "error", "-y", "-i", screen, "-i", avatar,
  "-filter_complex", resyncFilterGraph(plan.pieces, layout),
  "-map", "[v]", "-map", "1:a",
  "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
  "-c:a", "aac", "-b:a", "192k", "-t", avatarDuration.toFixed(3), "-movflags", "+faststart", out,
], { stdio: "inherit" });
console.log(`Listo: ${out} (${duration(out).toFixed(1)} s)`);
