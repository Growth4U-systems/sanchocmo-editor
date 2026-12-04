#!/usr/bin/env node
/**
 * Actualiza AIEditor desde git y reinstala dependencias si hace falta.
 *   node scripts/update.mjs
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, opts = {}) => execSync(cmd, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], ...opts }).trim();

console.log("🔄 Actualizando AIEditor…");

if (!fs.existsSync(path.join(ROOT, ".git"))) {
  console.error("❌ Esta carpeta no es un repositorio git. Descarga la última versión desde la página de releases.");
  process.exit(1);
}

const branch = run("git rev-parse --abbrev-ref HEAD") || "main";
const before = run("git rev-parse HEAD");
run("git fetch origin", { stdio: "inherit" });
run(`git pull --ff-only origin ${branch}`, { stdio: "inherit" });
const after = run("git rev-parse HEAD");

if (before === after) {
  console.log("✅ Ya estabas en la última versión.");
} else {
  const changed = run(`git diff --name-only ${before} ${after}`);
  if (/package(-lock)?\.json/.test(changed)) {
    console.log("📦 Dependencias actualizadas — reinstalando…");
    run("npm install", { stdio: "inherit" });
  } else {
    console.log("📦 Dependencias sin cambios.");
  }
  console.log(`✅ Actualizado a ${after.slice(0, 7)} en la rama '${branch}'.`);
}

console.log("\n   Tus proyectos (fuera del repo) están intactos. Arranca con: npm run dev");
