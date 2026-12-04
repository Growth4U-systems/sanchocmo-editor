/**
 * Tiempos por palabra para subtítulos — puro, compartido por el servidor
 * (Whisper) y el editor. Los tiempos van en segundos del ARCHIVO de origen.
 */
export type TimedWord = {
  text: string;
  start: number;
  end: number;
  /** Palabra a destacar (número, nombre, contraste). */
  emphasis?: boolean;
};

type Token = { text: string; t0: number; t1: number; t_dtw?: number };
type TokenSegment = { tokens?: Token[] };

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Une los tokens de Whisper (trozos de palabra, tiempos en centésimas) en
 * palabras. Un token que empieza por espacio abre palabra; la puntuación, que
 * no lo lleva, se queda pegada a la anterior. Los tokens especiales (`[_BEG_]`,
 * `[_TT_42]`, `<|es|>`) se ignoran.
 *
 * Con alineación DTW, `t_dtw` es el instante en que TERMINA el token y es mucho
 * más fiable que `t0`/`t1`, que cerca de una pausa se desvían hasta un segundo.
 * El inicio sale de `t0` cuando es coherente con ese final; si no, del final del
 * token anterior.
 */
export function wordsFromTokens(segments: TokenSegment[]): TimedWord[] {
  const words: TimedWord[] = [];
  let previousEnd = 0;
  for (const segment of segments) {
    let current: TimedWord | null = null;
    for (const token of segment.tokens ?? []) {
      if (!token.text || /^\[_.*\]$|^<\|.*\|>$/.test(token.text.trim())) continue;
      const piece = token.text.trim();
      if (!piece) continue;
      const aligned = typeof token.t_dtw === "number" && token.t_dtw >= 0;
      const end = (aligned ? token.t_dtw! : token.t1) / 100;
      const t0 = token.t0 / 100;
      const start = !aligned ? t0 : t0 >= previousEnd && t0 < end ? t0 : Math.min(previousEnd, end);
      const spoken = /[\p{L}\p{N}]/u.test(piece);
      if (/^\s/.test(token.text) || !current) {
        if (current) words.push(current);
        current = { text: piece, start: round(start), end: round(Math.max(start, end)) };
      } else {
        current.text += piece;
        // La puntuación no alarga la palabra: su tiempo suele caer ya en el silencio.
        if (spoken) current.end = round(Math.max(current.end, end));
      }
      if (spoken) previousEnd = Math.max(previousEnd, end);
    }
    if (current) words.push(current);
  }
  // Whisper a veces da tiempos que retroceden: una palabra nunca empieza antes que la anterior.
  for (let i = 1; i < words.length; i++) {
    const prev = words[i - 1]!;
    const word = words[i]!;
    if (word.start < prev.start) word.start = prev.start;
    if (word.end < word.start) word.end = word.start;
    if (prev.end > word.start) prev.end = word.start;
  }
  return words.filter(w => /[\p{L}\p{N}]/u.test(w.text));
}

/**
 * Sin tiempos por token (transcripciones antiguas o por frases): reparte la
 * duración de cada frase entre sus palabras según su longitud. Es una
 * estimación — suficiente para resaltar, no para cortar al milímetro.
 */
export function estimateWords(segments: { inicio: number; fin: number; texto: string }[]): TimedWord[] {
  const out: TimedWord[] = [];
  for (const segment of segments) {
    const tokens = segment.texto.trim().split(/\s+/).filter(Boolean);
    const total = tokens.reduce((n, w) => n + w.length + 1, 0);
    const span = Math.max(0, segment.fin - segment.inicio);
    let cursor = segment.inicio;
    for (const text of tokens) {
      const length = total ? ((text.length + 1) / total) * span : 0;
      out.push({ text, start: round(cursor), end: round(cursor + length) });
      cursor += length;
    }
  }
  return out;
}

export type WordGroupOptions = {
  /** Palabras como máximo en pantalla a la vez (2–4 en formato corto). */
  maxWords?: number;
  /** Caracteres como máximo por grupo, para que quepa en una línea. */
  maxChars?: number;
  /** Silencio a partir del cual se corta el grupo aunque no esté lleno. */
  pauseSec?: number;
};

export type WordGroup = { start: number; end: number; words: TimedWord[] };

/**
 * Agrupa palabras en bloques cortos, cortando donde lo haría quien habla: en
 * las pausas y tras la puntuación, no cada N palabras a ciegas.
 */
export function groupWords(words: TimedWord[], options: WordGroupOptions = {}): WordGroup[] {
  const maxWords = Math.max(1, Math.round(options.maxWords ?? 3));
  const maxChars = options.maxChars ?? 18;
  const pause = options.pauseSec ?? 0.35;
  const groups: WordGroup[] = [];
  let current: TimedWord[] = [];
  const flush = () => {
    if (current.length) groups.push({ start: current[0]!.start, end: current[current.length - 1]!.end, words: current });
    current = [];
  };
  for (const word of words) {
    const prev = current[current.length - 1];
    if (prev) {
      const chars = current.reduce((n, w) => n + w.text.length + 1, 0) + word.text.length;
      const full = current.length >= maxWords || (chars > maxChars && current.length > 0);
      if (full || word.start - prev.end >= pause || /[.!?…:;]$/.test(prev.text)) flush();
    }
    current.push(word);
  }
  flush();
  return groups;
}

/**
 * Marca como énfasis las palabras que un editor destacaría: cifras, porcentajes
 * y palabras en mayúsculas. Como mucho una por grupo, para que el acento signifique algo.
 */
export function markEmphasis(words: TimedWord[], options?: WordGroupOptions): TimedWord[] {
  const marked = new Set<TimedWord>();
  for (const group of groupWords(words, options)) {
    const pick = group.words.find(w => /\d/.test(w.text)) ?? group.words.find(w => w.text.replace(/[^\p{L}]/gu, "").length > 2 && w.text === w.text.toUpperCase() && /\p{Lu}/u.test(w.text));
    if (pick) marked.add(pick);
  }
  return words.map(w => (marked.has(w) ? { ...w, emphasis: true } : w));
}
