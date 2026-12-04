/** Respuestas JSON fijas cuando AI_MOCK=1 (tests E2E sin API real) */
export function isAiMock(): boolean {
  return process.env.AI_MOCK === "1";
}

export function mockGenerateText(prompt: string): string {
  if (prompt.includes("ANTES de montar, analiza el brief")) {
    return JSON.stringify({
      analisis: "Vídeo formativo B2B con hook, desarrollo en 3 actos y CTA final.",
      duracionEstimadaSec: 90,
      estructura: [
        { nombre: "Hook", inicioSec: 0, duracionSec: 3, descripcion: "Badge + título", elementos: ["badge", "text"] },
        { nombre: "Desarrollo", inicioSec: 3, duracionSec: 75, descripcion: "Vídeo principal + gráficos", elementos: ["bulletlist", "statbar"] },
        { nombre: "Cierre", inicioSec: 78, duracionSec: 12, descripcion: "CTA final", elementos: ["cta"] },
      ],
      preguntas: [],
      recomendaciones: ["Sincronizar statbar con el dato clave"],
      listoParaMontar: true,
    });
  }

  if (prompt.includes("Monta una timeline COMPLETA, ORDENADA")) {
    return JSON.stringify({
      resumen: "Montaje mock E2E ordenado",
      cambios: ["Vídeos en secuencia", "Gráficos sincronizados"],
      textos: { titulo: "Mock IA", subtitulo: "E2E", cta: "Aprende más" },
      clips: [
        { type: "video", track: 0, startSec: 0, durationSec: 8, props: { volume: 1 }, summary: "Vídeo principal" },
        { type: "text", track: 2, startSec: 0, durationSec: 3, props: { titulo: "Mock IA", subtitulo: "E2E" } },
        { type: "cta", track: 2, startSec: 6, durationSec: 3, props: { titulo: "CTA mock", estilo: "pill" } },
      ],
      duracionTotalSec: 10,
    });
  }

  if (prompt.includes("Monta una timeline completa")) {
    return JSON.stringify({
      resumen: "Montaje mock E2E",
      cambios: ["Clip de prueba añadido"],
      clips: [{
        type: "text",
        track: 2,
        startSec: 0,
        durationSec: 3,
        props: { titulo: "Mock IA", subtitulo: "E2E" },
        summary: "Título mock",
      }],
      duracionTotalSec: 10,
    });
  }

  if (prompt.includes("propón una edición completa")) {
    return JSON.stringify({
      resumen: "Proyecto mock",
      cambios: ["Intro mock", "Gráfico mock"],
      bloques: [{
        type: "badge",
        track: 2,
        startSec: 2,
        durationSec: 3,
        props: { texto: "MOCK", estilo: "solid" },
      }],
      textos: { titulo: "Lección mock", subtitulo: "Mock", cta: "Aprende más" },
    });
  }

  if (prompt.includes("ELEMENTO(S) REUTILIZABLE(S)")) {
    return JSON.stringify({
      elementos: [{
        name: "Badge Mock",
        icon: "✨",
        clipType: "badge",
        durationSec: 3,
        props: { texto: "MOCK", estilo: "solid" },
        transform: { x: 50, y: 50, w: 40, h: 15, rotation: 0, opacity: 1, lockAspect: false },
        description: "Elemento de prueba E2E",
      }],
    });
  }

  if (prompt.includes("INSTRUCCIÓN DEL USUARIO")) {
    return JSON.stringify({
      reply: "He añadido un CTA al final.",
      actions: [
        { name: "addClip", args: { type: "cta", startSec: 8, durationSec: 3, props: { titulo: "Suscríbete" } } },
      ],
    });
  }

  if (prompt.includes("propón entre 3 y 6 MEJORAS")) {
    return JSON.stringify({
      suggestions: [
        {
          id: "s1", title: "Añadir un CTA al final", reason: "El vídeo no cierra con llamada a la acción.",
          severity: "alta",
          tool: { name: "addClip", args: { type: "cta", startSec: 8, durationSec: 3, props: { titulo: "Suscríbete" } } },
        },
        {
          id: "s2", title: "Badge en el hook inicial", reason: "Refuerza el arranque del vídeo.",
          severity: "media",
          tool: { name: "addClip", args: { type: "badge", startSec: 0, durationSec: 3, props: { texto: "NUEVO" } } },
        },
      ],
    });
  }

  if (!prompt.includes('"bloques"') && (prompt.includes('"titulo"') || prompt.includes("titulo motivador") || prompt.includes("titulo para redes"))) {
    return JSON.stringify({
      titulo: "Mock título",
      subtitulo: "Mock subtítulo",
      conceptoClave: "Idea clave mock",
      cita: "Cita mock de testimonio",
    });
  }

  // generar-bloques (default)
  return JSON.stringify({
    bloques: [{
      type: "text",
      track: 2,
      startSec: 0,
      durationSec: 4,
      props: { titulo: "Bloque mock", subtitulo: "E2E" },
    }],
  });
}

export function mockVisionAnalysis(): string {
  return "Estilo mock: morado #5E1EF8, tipografía sans-serif bold, fondo oscuro premium.";
}
