#!/usr/bin/env node
/**
 * Libera los puertos del editor (3000 UI, 3002 API) antes de `npm run dev`.
 * Multiplataforma: macOS/Linux usan lsof, Windows usa netstat + taskkill.
 * Nunca falla: si no puede liberar un puerto, simplemente avisa.
 */
import { execSync } from "node:child_process";

const ports = [Number(process.env.UI_PORT) || 3000, Number(process.env.PORT) || 3002];
const isWin = process.platform === "win32";

function pidsOnPort(port) {
  try {
    if (isWin) {
      const out = execSync(`netstat -ano -p tcp | findstr :${port}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      return [...new Set(out.split(/\r?\n/).filter((l) => l.includes("LISTENING")).map((l) => l.trim().split(/\s+/).pop()).filter((p) => p && p !== "0"))];
    }
    const out = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return out.split(/\s+/).filter(Boolean);
  } catch {
    return [];
  }
}

for (const port of ports) {
  for (const pid of pidsOnPort(port)) {
    if (String(pid) === String(process.pid)) continue;
    try {
      if (isWin) execSync(`taskkill /PID ${pid} /F`, { stdio: "ignore" });
      else process.kill(Number(pid), "SIGKILL");
      console.log(`[free-ports] puerto ${port}: proceso ${pid} cerrado`);
    } catch {
      console.warn(`[free-ports] no se pudo cerrar el proceso ${pid} en el puerto ${port}`);
    }
  }
}
