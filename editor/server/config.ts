/**
 * Configuración de arranque compartida por todo el servidor.
 * Rutas derivadas de la ubicación del código (no del CWD) para que el servidor
 * funcione aunque se lance desde otra carpeta (launcher, doble clic, servicio…).
 */
import path from "path";

/** Raíz del repo (carpeta que contiene package.json). `__dirname` = server/ (tsx en modo CJS). */
export const ROOT = path.resolve(__dirname, "..");

/** Puerto del servidor (API + media). `PORT` en .env lo sobrescribe. */
export const PORT = Number(process.env.PORT) || 3002;

/** Solo loopback por defecto: el servidor expone borrado de archivos y ejecución de update. */
export const HOST = process.env.HOST?.trim() || "127.0.0.1";

/** URL base del servidor tal y como la usa el render headless y el MCP. */
export const SERVER_URL = process.env.AIEDITOR_API_URL ?? `http://127.0.0.1:${PORT}`;

/** Carpeta temporal de uploads (transcripción efímera). */
export const UPLOADS_DIR = path.join(ROOT, "server", "uploads");

/** Entry point de las composiciones Remotion para el bundle. */
export const REMOTION_ENTRY = path.join(ROOT, "src", "index.ts");

export const IS_WINDOWS = process.platform === "win32";
export const IS_MAC = process.platform === "darwin";

/** Comando sugerido para instalar ffmpeg según el sistema operativo. */
export function ffmpegInstallHint(): string {
  if (IS_MAC) return "brew install ffmpeg";
  if (IS_WINDOWS) return "winget install Gyan.FFmpeg  (o choco install ffmpeg)";
  return "sudo apt install ffmpeg  (Debian/Ubuntu) · sudo dnf install ffmpeg (Fedora)";
}
