import { useCurrentFrame } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors } from "../../brand";
import { TransformBox, scaledFont, FILL_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

type TypewriterTextProps = TypographyProps & {
  text: string;
  showCursor?: boolean;
  velocidad?: number;
  cursor?: boolean;
  color?: string;
  colorCursor?: string;
  posicion?: BoxPosicion;
};

export const TypewriterText: React.FC<TypewriterTextProps> = ({
  text,
  fontSize = 64,
  color = colors.cream,
  showCursor = true,
  velocidad = 30,
  cursor,
  colorCursor = colors.accent,
  posicion = "center",
  escalaTipografia,
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();

  const showCursorFinal = cursor ?? showCursor;
  const charsPerFrame = velocidad / 30;
  const visibleChars = Math.min(Math.floor(frame * charsPerFrame), text.length);
  const cursorVisible = Math.floor(frame / 15) % 2 === 0;

  return (
    <TransformBox posicion={posicion}>
      <div style={{
        ...FILL_SURFACE,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}>
        <p
          style={{
            fontFamily: ff,
            fontSize: scaledFont(1, scaleOpts({ escalaTipografia, fontSize }, fontSize, 64)),
            fontWeight: 600,
            color,
            margin: 0,
            lineHeight: 1.3,
            textAlign: "center",
            width: "100%",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {text.slice(0, visibleChars)}
          {showCursorFinal && visibleChars < text.length && (
            <span style={{ color: colorCursor, opacity: cursorVisible ? 1 : 0, fontWeight: 300 }}>|</span>
          )}
        </p>
      </div>
    </TransformBox>
  );
};
