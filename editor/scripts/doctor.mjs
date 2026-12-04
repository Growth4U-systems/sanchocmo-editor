#!/usr/bin/env node
/**
 * Chequeo rápido del entorno (se ejecuta solo en `npm install` y con `npm run doctor`).
 * No instala nada ni modifica archivos: solo informa.
 */
import { spawnSync } from "node:child_process";

const quiet = process.env.CI || process.env.AIEDITOR_QUIET;
if (quiet) process.exit(0);

const major = Number(process.versions.node.split(".")[0]);
const ffmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
const whisperOk = (process.platform === "darwin" && process.arch === "arm64") || process.platform === "win32";
const hint = process.platform === "darwin" ? "brew install ffmpeg"
  : process.platform === "win32" ? "winget install Gyan.FFmpeg"
  : "sudo apt install ffmpeg";

console.log("\n🎬 AIEditor — comprobación del entorno");
console.log(`   Node.js ${process.version}  ${major >= 20 ? "✅" : "❌ se necesita 20+ (https://nodejs.org)"}`);
console.log(`   ffmpeg            ${ffmpeg ? "✅" : `⚠️  no encontrado → ${hint}  (miniaturas, subtítulos y silencios)`}`);
console.log(`   Whisper local     ${whisperOk ? "✅ disponible (se descarga al transcribir)" : "⚠️  sin binario para esta plataforma (el resto del editor funciona)"}`);
console.log(`
   Arranca con:   npm run dev   →  http://localhost:3000
   La primera vez eliges carpeta de trabajo y tu proveedor de IA (Claude, OpenAI, Ollama, OpenRouter…)
   desde la propia interfaz. No hace falta editar ningún archivo .env.
`);
