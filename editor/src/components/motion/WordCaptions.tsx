import { useMemo } from "react";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { groupWords, type TimedWord } from "../../utils/wordTiming";
import { TransformBox } from "./motionLayout";

export type WordCaptionsProps = {
  /** Palabras con sus tiempos en segundos del archivo de origen. */
  words?: unknown;
  /** Segundo del archivo que corresponde al primer frame del clip, y velocidad del vídeo. */
  timeOrigin?: number;
  rate?: number;
  maxPalabras?: number;
  maxCaracteres?: number;
  /** Tamaño del texto en % del ancho de la caja. */
  tamano?: number;
  mayusculas?: boolean;
  colorTexto?: string;
  colorActivo?: string;
  colorEnfasis?: string;
  /** "sombra" (texto limpio con sombra) o "caja" (pastilla oscura detrás del grupo). */
  fondo?: "sombra" | "caja";
  /** Cómo se marca la palabra que se está diciendo. */
  resalte?: "color" | "escala" | "ninguno";
  fontFamily?: string;
};

export function readTimedWords(raw: unknown): TimedWord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((w): w is TimedWord =>
    Boolean(w) && typeof w === "object" && typeof (w as TimedWord).text === "string"
    && Number.isFinite((w as TimedWord).start) && Number.isFinite((w as TimedWord).end));
}

const SNAP = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** Tras la última palabra de un grupo, cuánto sigue en pantalla si nadie habla. */
const HOLD_SEC = 0.5;

/**
 * Subtítulos palabra a palabra: un solo clip con todas las palabras, mostradas
 * en grupos cortos con la palabra que se está diciendo resaltada.
 */
export const WordCaptions: React.FC<WordCaptionsProps> = ({
  words: rawWords, timeOrigin = 0, rate = 1, maxPalabras = 3, maxCaracteres = 18, tamano = 9, mayusculas = false,
  colorTexto = "#FFFFFF", colorActivo = "#FFD54A", colorEnfasis = "#5EEAD4", fondo = "sombra", resalte = "color", fontFamily,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const groups = useMemo(
    () => groupWords(readTimedWords(rawWords), { maxWords: maxPalabras, maxChars: maxCaracteres }),
    [rawWords, maxPalabras, maxCaracteres],
  );
  const t = timeOrigin + (frame / fps) * rate;

  // El grupo en pantalla es el último que ya ha empezado, mientras no haya pasado su pausa.
  let index = -1;
  for (let i = 0; i < groups.length && groups[i]!.start <= t; i++) index = i;
  const group = groups[index];
  if (!group || t > group.end + HOLD_SEC) return null;

  const framesIn = ((t - group.start) / rate) * fps;
  const enter = interpolate(framesIn, [0, 5], [0, 1], { ...clamp, easing: SNAP });
  const fontSize = `min(${tamano}cqw, ${tamano * 4.2}cqh)`;

  return (
    <TransformBox align="center" style={{ padding: 0 }}>
      <div
        style={{
          display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "baseline", gap: "0 0.28em",
          maxWidth: "100%", textAlign: "center",
          fontFamily: resolveFontFamily(fontFamily), fontWeight: 800, fontSize, lineHeight: 1.12, letterSpacing: "-0.01em",
          textTransform: mayusculas ? "uppercase" : undefined,
          opacity: enter,
          transform: `scale(${0.92 + enter * 0.08})`,
          ...(fondo === "caja"
            ? { background: "rgba(10,12,18,0.78)", padding: "0.22em 0.5em", borderRadius: "0.3em" }
            : { textShadow: "0 0.05em 0.14em rgba(0,0,0,0.65), 0 0 0.5em rgba(0,0,0,0.35)" }),
        }}
      >
        {group.words.map((word, i) => {
          const next = group.words[i + 1];
          const active = t >= word.start && (next ? t < next.start : t <= word.end + HOLD_SEC);
          const since = ((t - word.start) / rate) * fps;
          // Golpe breve al decirse: sube y vuelve en 6 frames.
          const pop = resalte === "ninguno" || since < 0 ? 0 : interpolate(since, [0, 2, 6], [0, 1, 0], clamp);
          const color = active && resalte !== "ninguno" ? colorActivo : word.emphasis ? colorEnfasis : colorTexto;
          return (
            <span key={`${word.start}-${i}`} style={{ display: "inline-block", color, transform: `scale(${1 + pop * (resalte === "escala" ? 0.16 : 0.07)})` }}>
              {word.text}
            </span>
          );
        })}
      </div>
    </TransformBox>
  );
};
