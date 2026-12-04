import { loadLocalFonts } from "./brand/localFonts";
import { registerRoot } from "remotion";
import { RemotionRoot } from "./Root";

registerRoot(RemotionRoot);

loadLocalFonts();
