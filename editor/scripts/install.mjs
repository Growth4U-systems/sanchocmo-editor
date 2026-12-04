#!/usr/bin/env node
/**
 * Instalador multiplataforma de AIEditor.
 *   node scripts/install.mjs
 * Comprueba Node, avisa de ffmpeg, instala dependencias y crea .env.
 */
import { execSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIN_NODE = 20;

function ffmpegHint() {
  if (process.platform === "darwin") return "brew install ffmpeg";
  if (process.platform === "win32") return "winget install Gyan.FFmpeg   (o: choco install ffmpeg)";
  return "sudo apt install ffmpeg   (Debian/Ubuntu) · sudo dnf install ffmpeg (Fedora)";
}

console.log("🎬 Instalando AIEditor…\n");

const major = Number(process.versions.node.split(".")[0]);
if (major < MIN_NODE) {
  console.error(`❌ Se necesita Node.js ${MIN_NODE}+ (tienes ${process.version}). Descárgalo en https://nodejs.org`);
  process.exit(1);
}

const ff = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" });
if (ff.status !== 0) {
  console.warn("⚠️  ffmpeg no está en el PATH: miniaturas, ondas de audio, subtítulos y silencios no funcionarán.");
  console.warn(`   Instálalo con: ${ffmpegHint()}\n`);
}

if (process.platform === "linux" || (process.platform === "darwin" && process.arch !== "arm64")) {
  console.warn("ℹ️  La transcripción local (Whisper) solo trae binarios para macOS Apple Silicon y Windows.");
  console.warn("   En esta plataforma el editor funciona, pero los subtítulos automáticos no estarán disponibles.\n");
}

console.log("📦 npm install…");
execSync("npm install", { cwd: ROOT, stdio: "inherit" });

// .env es opcional: todo se configura desde la interfaz. Solo se crea si el usuario lo pide.
if (process.argv.includes("--env")) {
  const envFile = path.join(ROOT, ".env");
  const envExample = path.join(ROOT, ".env.example");
  if (!fs.existsSync(envFile) && fs.existsSync(envExample)) {
    fs.copyFileSync(envExample, envFile);
    console.log("📄 Creado .env desde .env.example");
  }
}

console.log(`
✅ Instalación completada.

   Arranca el editor:   npm run dev
   Abre:                http://localhost:3000

   La primera vez elegirás tu carpeta de trabajo (por defecto ~/AIEditor)
   y el proveedor de IA que quieras usar (Claude, OpenAI, Ollama, OpenRouter…).
`);
