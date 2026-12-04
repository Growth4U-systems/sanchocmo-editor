import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "aieditor-tips-v1";

function readTips(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

export function useOnboardingTip(tipId: string, enabled = true) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setVisible(false);
      return;
    }
    const seen = readTips();
    setVisible(!seen[tipId]);
  }, [tipId, enabled]);

  const dismiss = useCallback(() => {
    const seen = readTips();
    seen[tipId] = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seen));
    setVisible(false);
  }, [tipId]);

  return { visible, dismiss };
}

export function OnboardingTip({
  visible,
  onDismiss,
  title,
  children,
  className = "",
}: {
  visible: boolean;
  onDismiss: () => void;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  if (!visible) return null;
  return (
    <div className={`onboarding-tip ${className}`.trim()} role="status" aria-live="polite">
      {title && <div className="onboarding-tip-title">{title}</div>}
      <p className="onboarding-tip-body">{children}</p>
      <button type="button" className="onboarding-tip-btn" onClick={onDismiss}>
        Entendido
      </button>
    </div>
  );
}
