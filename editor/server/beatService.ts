/**
 * Tempo y golpes de una pista de música, para cortar y colocar elementos al
 * ritmo. Sin dependencias: ffmpeg decodifica a PCM y aquí se calcula la
 * envolvente de ataques, el tempo por autocorrelación y la fase de la rejilla.
 * Es una estimación — funciona bien con música de pulso claro.
 */
import { spawn } from "child_process";
import { FfmpegNotFoundError, resolveFfmpegPath } from "./ffmpegUtils.js";

const RATE = 11025;
const HOP = 128; // ~12 ms por paso de envolvente

function decodeMono(file: string, maxSec: number): Promise<Float32Array> {
  const bin = resolveFfmpegPath();
  if (!bin) return Promise.reject(new FfmpegNotFoundError("análisis de ritmo"));
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, ["-v", "error", "-i", file, "-t", String(maxSec), "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    let err = "";
    proc.stdout.on("data", (c: Buffer) => chunks.push(c));
    proc.stderr.on("data", (c: Buffer) => { err += c.toString(); });
    proc.on("error", reject);
    proc.on("close", code => {
      if (code !== 0) return reject(new Error(`ffmpeg no pudo leer el audio: ${err.slice(-300)}`));
      const buf = Buffer.concat(chunks);
      resolve(new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4)));
    });
  });
}

/** Envolvente de ataques: cuánto SUBE la energía de un paso al siguiente. */
export function onsetEnvelope(samples: Float32Array): Float32Array {
  const steps = Math.floor(samples.length / HOP);
  const energy = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    let sum = 0;
    for (let j = 0; j < HOP; j++) { const s = samples[i * HOP + j]!; sum += s * s; }
    energy[i] = Math.log1p(1000 * sum / HOP);
  }
  const flux = new Float32Array(steps);
  for (let i = 1; i < steps; i++) flux[i] = Math.max(0, energy[i]! - energy[i - 1]!);
  return flux;
}

/** Tempo (60–180 BPM) y golpes a partir de la envolvente; `stepSec` es la duración de un paso. */
export function beatsFromEnvelope(flux: Float32Array, stepSec: number): { bpm: number; beats: number[]; confidence: number } {
  const n = flux.length;
  if (n < 64) return { bpm: 0, beats: [], confidence: 0 };
  // Envolvente suavizada: un ataque ocupa varios pasos, así la correlación no depende de en qué paso exacto cayó.
  const smooth = Float32Array.from(flux, (v, i) =>
    ((flux[i - 2] ?? 0) + 2 * (flux[i - 1] ?? 0) + 3 * v + 2 * (flux[i + 1] ?? 0) + (flux[i + 2] ?? 0)) / 9);
  const mean = smooth.reduce((a, b) => a + b, 0) / n;
  const x = Float32Array.from(smooth, v => v - mean);
  const minLag = Math.max(2, Math.round(60 / 180 / stepSec));
  const maxLag = Math.min(n - 2, Math.round(60 / 60 / stepSec));
  let zero = 0;
  for (let i = 0; i < n; i++) zero += x[i]! * x[i]!;
  if (zero <= 0 || maxLag <= minLag) return { bpm: 0, beats: [], confidence: 0 };
  // Autocorrelación normalizada por el número de términos (si no, los periodos largos salen penalizados).
  const corr = (lag: number) => {
    let sum = 0;
    for (let i = 0; i + lag < n; i++) sum += x[i]! * x[i + lag]!;
    return sum / (n - lag);
  };
  const scores = new Map<number, number>();
  let max = -Infinity;
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    const score = corr(lag);
    scores.set(lag, score);
    if (lag >= minLag && lag <= maxLag) max = Math.max(max, score);
  }
  // Un pulso a 120 correlaciona igual de bien a 60: entre periodos casi empatados, el más corto.
  let lag = minLag;
  for (let l = minLag; l <= maxLag; l++) {
    const score = scores.get(l)!;
    if (score >= 0.8 * max && score >= scores.get(l - 1)! && score >= scores.get(l + 1)!) { lag = l; break; }
  }
  // Primera estimación por debajo de un paso (parábola por los tres puntos).
  const [y0, y1, y2] = [scores.get(lag - 1)!, scores.get(lag)!, scores.get(lag + 1)!];
  const denom = y0 - 2 * y1 + y2;
  const rough = lag + (denom < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / denom)) : 0);

  // Interpolada, permite evaluar la rejilla en posiciones entre pasos.
  const at = (pos: number) => {
    const i = Math.floor(pos);
    if (i < 0 || i + 1 >= n) return 0;
    return smooth[i]! + (smooth[i + 1]! - smooth[i]!) * (pos - i);
  };
  // Periodo y fase se afinan juntos: la rejilla que pasa por más ataques a lo largo de TODA la pista.
  // Un error de una décima de paso por golpe son varios frames al cabo de un minuto.
  let period = rough;
  let bestPhase = 0;
  let bestSum = -Infinity;
  for (let candidate = rough - 0.6; candidate <= rough + 0.6; candidate += 0.02) {
    for (let phase = 0; phase < candidate; phase += 0.25) {
      let sum = 0;
      let count = 0;
      for (let pos = phase; pos < n - 1; pos += candidate) { sum += at(pos); count++; }
      const score = count ? sum / count : 0;
      if (score > bestSum) { bestSum = score; bestPhase = phase; period = candidate; }
    }
  }
  const beats: number[] = [];
  for (let pos = bestPhase; pos < n; pos += period) beats.push(Math.round(pos * stepSec * 1000) / 1000);
  return { bpm: Math.round((60 / (period * stepSec)) * 10) / 10, beats, confidence: Math.max(0, Math.min(1, (scores.get(lag)! * n) / zero)) };
}

/** Analiza hasta 3 minutos de un archivo de audio o vídeo. */
export async function detectBeats(file: string, maxSec = 180) {
  const samples = await decodeMono(file, maxSec);
  return { ...beatsFromEnvelope(onsetEnvelope(samples), HOP / RATE), analyzedSec: Math.round((samples.length / RATE) * 100) / 100 };
}
