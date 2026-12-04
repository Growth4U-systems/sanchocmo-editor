/**
 * Sustituir una cámara real por un avatar que dice el mismo guion, manteniendo la
 * grabación de pantalla sincronizada.
 *
 * El avatar no habla al ritmo de la persona original, así que lo que se ve en pantalla
 * dejaría de cuadrar con lo que se oye. Cada frase del guion es un ancla: se localiza en
 * la grabación original y en el vídeo del avatar (por las palabras con tiempo de Whisper)
 * y el tramo de pantalla entre dos anclas se acelera o frena para durar lo que tarda el
 * avatar en decirlo. La pantalla no lleva voz, así que el cambio de velocidad no se nota.
 */
export type ResyncWord = { text: string; start: number; end: number };

export type ResyncPiece = {
  /** Tramo de la grabación de pantalla original, en segundos. */
  src: [number, number];
  /** Tramo del vídeo del avatar al que corresponde. */
  dst: [number, number];
  /** Velocidad a la que se reproduce la pantalla en ese tramo (>1 = acelerada). */
  rate: number;
};

export type ResyncPlan = {
  pieces: ResyncPiece[];
  /** Proporción de palabras del guion encontradas en cada transcripción (0–1). */
  coverageOriginal: number;
  coverageAvatar: number;
  /** Frases del guion que no se pudieron localizar en alguna de las dos pistas. */
  unanchored: number[];
};

export function normalizeWord(word: string): string {
  return word.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
}

function tokens(text: string): string[] {
  return text.split(/\s+/).map(normalizeWord).filter(Boolean);
}

/** Subsecuencia común más larga entre el guion y lo transcrito: índice del guion → índice de palabra. */
function alignTokens(script: string[], heard: string[]): Map<number, number> {
  const n = script.length, m = heard.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = script[i] === heard[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const match = new Map<number, number>();
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (script[i] === heard[j]) { match.set(i, j); i++; j++; }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  return match;
}

/**
 * Instante en que empieza cada frase dentro de una transcripción con palabras temporizadas.
 * El `start` de Whisper en la primera palabra tras una pausa incluye el silencio previo; su
 * `end` sí es fiable, así que el ancla es el fin de la primera palabra coincidente menos lo
 * que dura decirla.
 */
export function phraseAnchors(phrases: string[], words: ResyncWord[]): { times: (number | null)[]; coverage: number } {
  const heard = words.map(w => ({ token: normalizeWord(w.text), end: w.end })).filter(w => w.token);
  const script: string[] = [];
  const starts: number[] = [];
  for (const phrase of phrases) {
    starts.push(script.length);
    script.push(...tokens(phrase));
  }
  const match = alignTokens(script, heard.map(w => w.token));
  const times = starts.map((start, pi) => {
    const end = pi + 1 < starts.length ? starts[pi + 1]! : script.length;
    for (let k = start; k < end; k++) {
      const hit = match.get(k);
      if (hit === undefined) continue;
      const word = heard[hit]!;
      const said = Math.min(0.6, Math.max(0.18, 0.075 * word.token.length));
      // Si la primera coincidencia no es la primera palabra de la frase, retrocede ~0,3 s por cada una anterior.
      return Math.max(0, word.end - said - 0.3 * (k - start));
    }
    return null;
  });
  return { times, coverage: script.length ? match.size / script.length : 0 };
}

/** Tramos de pantalla y la velocidad de cada uno para seguir al avatar. */
export function buildResyncPlan(opts: {
  phrases: string[];
  originalWords: ResyncWord[];
  avatarWords: ResyncWord[];
  screenDuration: number;
  avatarDuration: number;
}): ResyncPlan {
  const original = phraseAnchors(opts.phrases, opts.originalWords);
  const avatar = phraseAnchors(opts.phrases, opts.avatarWords);
  const points: [number, number][] = [[0, 0]];
  const unanchored: number[] = [];
  for (let i = 1; i < opts.phrases.length; i++) {
    const o = original.times[i], a = avatar.times[i];
    if (o == null || a == null) { unanchored.push(i); continue; }
    const [lastO, lastA] = points[points.length - 1]!;
    // Un ancla que no avanza en las dos pistas no es fiable: se descarta y el tramo se alarga hasta la siguiente.
    if (o > lastO + 0.5 && a > lastA + 0.5) points.push([o, a]);
    else unanchored.push(i);
  }
  const lastWordEnd = opts.originalWords.reduce((max, w) => Math.max(max, w.end), 0);
  points.push([Math.min(opts.screenDuration, lastWordEnd + 0.8), opts.avatarDuration]);
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const pieces: ResyncPiece[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [o0, a0] = points[i]!, [o1, a1] = points[i + 1]!;
    if (o1 <= o0 || a1 <= a0) continue;
    pieces.push({ src: [round(o0), round(o1)], dst: [round(a0), round(a1)], rate: round((o1 - o0) / (a1 - a0)) });
  }
  return { pieces, coverageOriginal: original.coverage, coverageAvatar: avatar.coverage, unanchored };
}

export type ResyncLayout = {
  /** Tamaño final del vídeo. */
  width: number;
  height: number;
  /** Píxeles a descartar por arriba tras escalar la pantalla al ancho (p. ej. la barra de menús). */
  cropTop: number;
  /** Recuadro del avatar; sin él, la pantalla sale sola con la voz del avatar. */
  pip?: { x: number; y: number; width: number; height: number; radius: number };
};

/** Grafo de filtros de ffmpeg: entrada 0 = pantalla, entrada 1 = avatar. Salida de vídeo en `[v]`. */
export function resyncFilterGraph(pieces: ResyncPiece[], layout: ResyncLayout): string {
  if (pieces.length === 0) throw new Error("No hay tramos que montar");
  const parts = pieces.map((p, i) => `[0:v]trim=start=${p.src[0]}:end=${p.src[1]},setpts=(PTS-STARTPTS)/${p.rate}[s${i}]`);
  const screen = `${pieces.map((_, i) => `[s${i}]`).join("")}concat=n=${pieces.length}:v=1:a=0,fps=30,`
    + `scale=${layout.width}:-2,crop=${layout.width}:${layout.height}:0:${layout.cropTop}`;
  if (!layout.pip) return [...parts, `${screen}[v]`].join(";");
  const { x, y, width: w, height: h, radius: r } = layout.pip;
  // Esquinas redondeadas: transparente fuera del cuarto de círculo de cada esquina.
  const alpha = `if(gt(abs(X-${w}/2),${w}/2-${r})*gt(abs(Y-${h}/2),${h}/2-${r}),`
    + `if(lte(hypot(abs(X-${w}/2)-(${w}/2-${r}),abs(Y-${h}/2)-(${h}/2-${r})),${r}),255,0),255)`;
  return [
    ...parts,
    `${screen}[bg]`,
    `[1:v]fps=30,scale=${w}:${h},format=yuva420p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='${alpha}'[pip]`,
    `[bg][pip]overlay=${x}:${y}:shortest=1[v]`,
  ].join(";");
}
