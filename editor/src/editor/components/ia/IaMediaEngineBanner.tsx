import { IaEngineBadge } from "./IaEngineBadge";

type Provider = "minimax" | "higgsfield";

type Props = {
  provider: Provider;
  hasMinimax: boolean | null;
  hasHiggsfield: boolean | null;
  onChange: (provider: Provider) => void;
};

const LABELS: Record<Provider, string> = { minimax: "MiniMax", higgsfield: "Higgsfield" };

/**
 * Mismo patrón visual que IaTaskBanner (IaEngineBadge) pero para el proveedor
 * de media (imagen/vídeo) activo en Media IA — persiste la elección como
 * `preferences.aiModels.mediaProvider` para que se recuerde entre sesiones.
 */
export function IaMediaEngineBanner({ provider, hasMinimax, hasHiggsfield, onChange }: Props) {
  const keyReady = provider === "minimax" ? hasMinimax !== false : hasHiggsfield !== false;

  const handleChange = (id: string) => {
    if (id !== "minimax" && id !== "higgsfield") return;
    onChange(id);
    void fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferences: { aiModels: { mediaProvider: id } } }),
    }).catch(() => {});
  };

  return (
    <IaEngineBadge
      title="La IA de imagen/vídeo que ejecuta esta función. Cámbiala aquí o afínala en ⚙ Ajustes → IA."
      keyReady={keyReady}
      value={provider}
      options={[
        { id: "minimax", label: LABELS.minimax, keyReady: hasMinimax !== false },
        { id: "higgsfield", label: LABELS.higgsfield, keyReady: hasHiggsfield !== false },
      ]}
      onChange={handleChange}
    />
  );
}
