/** Mensajes de error IA legibles en el editor */
export function formatAiError(raw: string): string {
  const m = raw.toLowerCase();
  // El servidor ya devuelve los errores de HeyGen redactados para el usuario.
  if (m.includes("heygen")) return raw.length > 260 ? `${raw.slice(0, 260)}…` : raw;
  if (
    m.includes("authentication_error")
    || m.includes("invalid x-api-key")
    || m.includes("no es válida")
    || m.includes("incorrect api key")
    || /\b401\b/.test(m)
  ) {
    return "API key inválida para el proveedor activo. Abre ⚙ Ajustes → IA y corrige la key o cambia a MiniMax/OpenAI.";
  }
  if (m.includes("falta ") && m.includes("api")) {
    return raw.replace(/\(configúralo en .env o en Ajustes\)/i, "(⚙ Ajustes → IA)");
  }
  if (m.includes("sin créditos en higgsfield") || m.includes("not enough credits")) {
    return "Sin créditos en Higgsfield. Recarga en cloud.higgsfield.ai";
  }
  if (m.includes("moderación de higgsfield") || m.includes("nsfw")) {
    return "Contenido bloqueado por moderación. Ajusta el prompt e inténtalo de nuevo.";
  }
  if (m.includes("higgsfield") && (m.includes("inválid") || m.includes("invalid"))) {
    return "Credenciales Higgsfield inválidas. Formato: KEY_ID:KEY_SECRET en ⚙ Ajustes → IA.";
  }
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed.error?.message) return formatAiError(parsed.error.message);
  } catch {
    /* not JSON */
  }
  return raw.length > 220 ? `${raw.slice(0, 220)}…` : raw;
}
