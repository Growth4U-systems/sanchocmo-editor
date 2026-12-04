#!/usr/bin/env node
/**
 * Modo "producción local": un solo proceso sirve la UI compilada (dist-editor) y el API.
 *   npm run build:editor && npm start   →  http://localhost:3002
 * Construye dist-editor si no existe.
 */
import { execSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(ROOT, "dist-editor", "index.html");
if (!fs.existsSync(dist)) {
  console.log("🔨 dist-editor no existe — construyendo la interfaz (una vez)…");
  execSync("npm run build:editor", { cwd: ROOT, stdio: "inherit" });
}
const child = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, SERVE_EDITOR: "1" },
});
child.on("exit", (code) => process.exit(code ?? 0));
