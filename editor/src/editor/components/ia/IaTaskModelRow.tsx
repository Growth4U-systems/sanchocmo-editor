import { IaStyledSelect } from "./IaStyledSelect";
import {
  FALLBACK_PROVIDERS,
  IA_TEXT_TASKS,
  providerDisplayName,
  textModelCatalogKey,
  type AiTaskId,
  type AiTextProvider,
  type ProviderStatus,
} from "./iaTasks";

type ModelOption = { id: string; label: string; hint?: string };

type Props = {
  task: (typeof IA_TEXT_TASKS)[number];
  defaultProvider: AiTextProvider;
  provider: AiTextProvider | "";
  model: string;
  catalog: Record<string, ModelOption[]>;
  providers?: ProviderStatus[];
  onProviderChange: (provider: AiTextProvider | "") => void;
  onModelChange: (model: string) => void;
};

export function IaTaskModelRow({
  task,
  defaultProvider,
  provider,
  model,
  catalog,
  providers,
  onProviderChange,
  onModelChange,
}: Props) {
  const list = providers && providers.length ? providers : FALLBACK_PROVIDERS;
  const effectiveProvider = provider || defaultProvider;
  const def = list.find(p => p.id === effectiveProvider);
  const isFree = Boolean(def?.freeModel);
  const catKey = textModelCatalogKey(effectiveProvider, !!task.usesVision);
  const modelOptions = catalog[catKey] ?? [];
  const status = providers?.find(p => p.id === effectiveProvider);
  const defaultModelId = isFree
    ? (task.usesVision ? status?.visionModel : status?.textModel) ?? ""
    : modelOptions[0]?.id ?? "";
  const effectiveModel = model || defaultModelId;
  const suggestions = status?.suggestions ?? [];
  const listId = `ia-model-suggestions-${task.id}`;

  const providerOptions = [
    { id: "" as const, label: "Predeterminado" },
    ...list.filter(p => !task.usesVision || (p.id !== "codex" && p.id !== "claude-code")).map(p => ({ id: p.id, label: providerDisplayName(p.id, providers) })),
  ];

  return (
    <div className="ia-task-model-row">
      <div className="ia-task-model-info">
        <span className="ia-task-model-icon">{task.icon}</span>
        <div>
          <div className="ia-task-model-title">{task.title}</div>
          <div className="ia-task-model-where">{task.where}</div>
        </div>
      </div>
      <div className="ia-task-model-selects">
        {task.usesVision && effectiveProvider === "codex" && (
          <span className="settings-note">Elige un proveedor de visión: Codex local no analiza imágenes.</span>
        )}
        <IaStyledSelect
          label="Proveedor"
          value={provider}
          options={providerOptions}
          onChange={v => {
            onProviderChange(v as AiTextProvider | "");
            onModelChange("");
          }}
        />
        {isFree ? (
          <label className="ia-styled-select">
            <span className="ia-select-label">
              Modelo
              <span className="ia-select-hint">{provider ? "texto libre" : `Por defecto: ${defaultModelId || "—"}`}</span>
            </span>
            <input
              className="settings-input"
              list={listId}
              value={model}
              placeholder={defaultModelId || (effectiveProvider === "codex" ? "Predeterminado de Codex" : "p.ej. llama3.3")}
              spellCheck={false}
              onChange={e => onModelChange(e.target.value)}
            />
            <datalist id={listId}>
              {suggestions.map(s => <option key={s.id} value={s.id}>{s.hint ? `${s.label} · ${s.hint}` : s.label}</option>)}
            </datalist>
          </label>
        ) : (
          <IaStyledSelect
            label="Modelo"
            hint={provider ? undefined : `Por defecto: ${providerDisplayName(defaultProvider, providers)}`}
            value={model}
            options={[
              { id: "", label: "Predeterminado del proveedor" },
              ...modelOptions,
            ]}
            onChange={onModelChange}
          />
        )}
        <div className="ia-task-model-active" title="Se usará al generar">
          → {providerDisplayName(effectiveProvider, providers)}
          {" · "}
          {modelOptions.find(o => o.id === effectiveModel)?.label ?? (effectiveModel || (effectiveProvider === "codex" ? "Predeterminado de Codex" : "sin modelo"))}
        </div>
      </div>
    </div>
  );
}

export type { AiTaskId };
