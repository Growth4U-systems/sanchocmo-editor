import { useCallback, useEffect, useState } from "react";

export type UpdateCheckInfo = {
  updateAvailable: boolean;
  isUpToDate?: boolean;
  currentVersion: string;
  currentCommit: string | null;
  latestVersion: string | null;
  latestCommit: string | null;
  commitsBehind: number;
  releaseUrl: string | null;
  releaseNotes: string | null;
  updateCommand: string;
  checkedAt: string;
  checkOk: boolean;
};

const DISMISS_KEY = "aieditor-update-dismissed";

function dismissKeyFor(info: UpdateCheckInfo): string {
  return info.latestCommit ?? info.latestVersion ?? "unknown";
}

function isDismissed(info: UpdateCheckInfo): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === dismissKeyFor(info);
  } catch {
    return false;
  }
}

export function useUpdateCheck(enabled = true) {
  const [info, setInfo] = useState<UpdateCheckInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    fetch("/api/update-check")
      .then(r => r.ok ? r.json() : null)
      .then((data: UpdateCheckInfo | null) => {
        if (cancelled || !data) return;
        setInfo(data);
        setDismissed(isDismissed(data));
      })
      .catch(() => {});

    return () => { cancelled = true; };
  }, [enabled]);

  const dismiss = useCallback(() => {
    if (!info) return;
    try {
      localStorage.setItem(DISMISS_KEY, dismissKeyFor(info));
    } catch { /* ignore */ }
    setDismissed(true);
  }, [info]);

  const visible = Boolean(info?.updateAvailable && !info?.isUpToDate && info.checkOk && !dismissed);

  const recheck = useCallback(() => {
    fetch("/api/update-check")
      .then(r => r.ok ? r.json() : null)
      .then((data: UpdateCheckInfo | null) => {
        if (!data) return;
        setInfo(data);
        setDismissed(isDismissed(data));
      })
      .catch(() => {});
  }, []);

  return { info, visible, dismiss, recheck };
}
