import { useEffect, useState } from "react";

/**
 * Segundos transcurridos mientras `active` es true (0 al desactivarse).
 * Para que las esperas largas (p.ej. Claude Code por CLI) no parezcan cuelgues.
 */
export function useElapsedSeconds(active: boolean): number {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!active) {
      setSec(0);
      return;
    }
    const t0 = Date.now();
    const id = setInterval(() => setSec(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [active]);
  return sec;
}

/** Formatea el contador: "" hasta 3s, "· 12s", "· 1m 05s". */
export function formatElapsed(sec: number): string {
  if (sec < 4) return "";
  if (sec < 60) return ` · ${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return ` · ${m}m ${String(s).padStart(2, "0")}s`;
}
