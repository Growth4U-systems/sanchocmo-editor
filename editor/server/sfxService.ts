/**
 * Genera con ffmpeg los efectos de sonido del catálogo (`sfxCatalog.ts`) en
 * `<workspace>/sfx/`. Son síntesis sencilla — ruido filtrado y tonos con
 * envolvente — suficiente para acentuar una entrada sin depender de archivos
 * de terceros.
 */
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { SFX_CATALOG, sfxUrl, type SfxId } from "../src/registry/sfxCatalog.js";
import { resolveFfmpegPath } from "./ffmpegUtils.js";
import { DIRS } from "./workspaceService.js";

export const sfxDir = () => path.join(DIRS.workspace, "sfx");

/** Fuente (aevalsrc) y filtros de cada efecto. */
const RECIPES: Record<SfxId, { expr: string; filter: string }> = {
  // Ruido con envolvente de campana, acotado en frecuencia.
  whoosh: { expr: "(random(0)*2-1)*exp(-pow((t-0.22)/0.09\\,2))", filter: "highpass=f=350,lowpass=f=3200,volume=1.6" },
  // Tono que cae rápido de agudo a medio.
  pop: { expr: "sin(2*PI*(1100-3200*t)*t)*exp(-t*42)", filter: "volume=0.9" },
  click: { expr: "sin(2*PI*1900*t)*exp(-t*160)", filter: "volume=0.8" },
  // Grave que baja de tono + un chasquido de ruido al principio.
  impact: { expr: "sin(2*PI*(95-55*t)*t)*exp(-t*6)+0.35*(random(0)*2-1)*exp(-t*60)", filter: "lowpass=f=1800,volume=1.1" },
  // Ruido que crece hasta el final.
  riser: { expr: "(random(0)*2-1)*pow(t/1.6\\,2.2)*(1-exp(-(1.6-t)*40))", filter: "highpass=f=500,lowpass=f=6000,volume=1.2" },
};

/** Crea los efectos que falten. Devuelve false si no hay ffmpeg (el editor sigue funcionando sin ellos). */
export function ensureSfx(): boolean {
  const bin = resolveFfmpegPath();
  if (!bin) return false;
  fs.mkdirSync(sfxDir(), { recursive: true });
  for (const entry of SFX_CATALOG) {
    const out = path.join(sfxDir(), `${entry.id}.wav`);
    if (fs.existsSync(out)) continue;
    const recipe = RECIPES[entry.id];
    const run = spawnSync(bin, ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `aevalsrc=exprs='${recipe.expr}':s=44100:d=${entry.durationSec}`,
      "-af", `${recipe.filter},afade=t=out:st=${Math.max(0, entry.durationSec - 0.03)}:d=0.03`, "-ac", "1", out], { timeout: 20_000 });
    if (run.status !== 0) {
      console.warn(`[sfx] no se pudo generar ${entry.id}: ${String(run.stderr).slice(-200)}`);
      fs.rmSync(out, { force: true });
    }
  }
  return true;
}

export function listSfx() {
  ensureSfx();
  return SFX_CATALOG.map(entry => ({ ...entry, url: sfxUrl(entry.id), available: fs.existsSync(path.join(sfxDir(), `${entry.id}.wav`)) }));
}
