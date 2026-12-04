// Bundled fonts: preview and export use the same local files, without Google requests.
import "@fontsource/figtree/latin.css";
import "@fontsource/figtree/latin-italic.css";
import "@fontsource/figtree/latin-ext.css";
import "@fontsource/figtree/latin-ext-italic.css";
import "@fontsource/inter/latin.css";
import "@fontsource/inter/latin-italic.css";
import "@fontsource/inter/latin-ext.css";
import "@fontsource/inter/latin-ext-italic.css";
import "@fontsource/poppins/latin.css";
import "@fontsource/poppins/latin-italic.css";
import "@fontsource/poppins/latin-ext.css";
import "@fontsource/poppins/latin-ext-italic.css";
import "@fontsource/roboto/latin.css";
import "@fontsource/roboto/latin-italic.css";
import "@fontsource/roboto/latin-ext.css";
import "@fontsource/roboto/latin-ext-italic.css";
import "@fontsource/open-sans/latin.css";
import "@fontsource/open-sans/latin-italic.css";
import "@fontsource/open-sans/latin-ext.css";
import "@fontsource/open-sans/latin-ext-italic.css";
import "@fontsource/montserrat/latin.css";
import "@fontsource/montserrat/latin-italic.css";
import "@fontsource/montserrat/latin-ext.css";
import "@fontsource/montserrat/latin-ext-italic.css";
import "@fontsource/lora/latin.css";
import "@fontsource/lora/latin-italic.css";
import "@fontsource/lora/latin-ext.css";
import "@fontsource/lora/latin-ext-italic.css";
import { delayRender, continueRender, cancelRender, staticFile } from "remotion";
import { loadFont } from "@remotion/fonts";

// Hanken Grotesk : 7 pesos locales en public/fonts/HankenGrotesk (OFL).
const HANKEN: Array<[string, string]> = [
  ["200", "ExtraLight"], ["300", "Light"], ["400", "Regular"], ["500", "Medium"],
  ["600", "SemiBold"], ["700", "Bold"], ["800", "ExtraBold"],
];
export function loadLocalFonts(): void {
  if (typeof document === "undefined") return;
  // En microtarea: el entry de render de Remotion evalúa `remotion/no-react` después de
  // este módulo y reinicia la lista de handles de delayRender. Un handle creado antes
  // queda huérfano: continueRender no lo encuentra, su temporizador no se cancela y
  // cualquier exportación que dure más que el timeout se aborta.
  queueMicrotask(() => {
    const handle = delayRender("Cargando fuentes locales");
    const families = ["Figtree", "Inter", "Poppins", "Roboto", "Open Sans", "Montserrat", "Lora"];
    const hanken = HANKEN.map(([weight, name]) =>
      loadFont({ family: "Hanken Grotesk", url: staticFile(`fonts/HankenGrotesk/HankenGrotesk-${name}.ttf`), weight }));
    Promise.all([...hanken, ...families.flatMap(family => [400, 500, 600, 700, 800, 900].map(weight =>
      document.fonts.load(`${weight} 16px "${family}"`, "Aaáéíóúñ")))])
      .then(() => continueRender(handle)).catch(error => cancelRender(error));
  });
}
