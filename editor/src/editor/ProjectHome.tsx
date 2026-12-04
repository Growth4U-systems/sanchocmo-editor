import { useRef, type CSSProperties, type ReactNode } from "react";
import { Clip } from "../compositions/DynamicSequence";
import { templateElementCount } from "./starterTemplates";
import { HomeAiProviders } from "./components/home/HomeAiProviders";

export type SavedProject = {
  id: string;
  nombre: string;
  clips: Clip[];
  savedAt: number;
};

export type NewProjectTemplate = "promo" | "leccion" | "pildora" | "testimonio" | "blank";

export type StarterTemplateExportId = Exclude<NewProjectTemplate, "blank">;

const STARTER_TEMPLATES: {
  id: Exclude<NewProjectTemplate, "blank">;
  icon: string;
  name: string;
  desc: string;
  presets: number;
  accent: string;
}[] = [
  {
    id: "promo",
    icon: "🚀",
    name: "Promo",
    desc: "Lanzamientos y producto: KPI, ventajas, oferta y CTA con motion.",
    presets: templateElementCount("promo"),
    accent: "#F472B6",
  },
  {
    id: "leccion",
    icon: "🎓",
    name: "Lección",
    desc: "Estructura, títulos, listas y CTAs para cursos y formación.",
    presets: templateElementCount("leccion"),
    accent: "#00BFAD",
  },
  {
    id: "pildora",
    icon: "⚡",
    name: "Píldora",
    desc: "Micro-contenido directo: ganchos, datos y cierres en segundos.",
    presets: templateElementCount("pildora"),
    accent: "#FFB240",
  },
  {
    id: "testimonio",
    icon: "💬",
    name: "Testimonio",
    desc: "Citas, perfiles y lower-thirds para historias de clientes.",
    presets: templateElementCount("testimonio"),
    accent: "#60A5FA",
  },
];

function fmtRelative(ts: number): string {
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "Ahora mismo";
  if (min < 60) return `Hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return "Ayer";
  if (d < 7) return `Hace ${d} días`;
  return new Date(ts).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

function fmtDuration(clips?: Clip[]): string {
  if (!clips || clips.length === 0) return "Vacío";
  const frames = Math.max(0, ...clips.map(c => c.startFrame + c.durationFrames));
  const s = Math.round(frames / 30);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function projectHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h + name.charCodeAt(i) * 17) % 360;
  return h;
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Zm7.4-2.2c0-.5-.1-1-.2-1.4l1.5-1.2a.6.6 0 0 0 .1-.8l-1.4-2.4a.6.6 0 0 0-.7-.3l-1.8.7a6.8 6.8 0 0 0-1.2-.7l-.3-1.9a.6.6 0 0 0-.6-.5H8.2a.6.6 0 0 0-.6.5l-.3 1.9c-.4.2-.8.4-1.2.7l-1.8-.7a.6.6 0 0 0-.7.3l-1.4 2.4a.6.6 0 0 0 .1.8l1.5 1.2c-.1.5-.2.9-.2 1.4s.1 1 .2 1.4l-1.5 1.2a.6.6 0 0 0-.1.8l1.4 2.4c.2.3.5.4.7.3l1.8-.7c.4.3.8.5 1.2.7l.3 1.9c0 .3.3.5.6.5h2.8c.3 0 .6-.2.6-.5l.3-1.9c.4-.2.8-.4 1.2-.7l1.8.7c.3.1.6 0 .7-.3l1.4-2.4a.6.6 0 0 0-.1-.8l-1.5-1.2c.1-.5.2-.9.2-1.4Z"
      />
    </svg>
  );
}

function ImportIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
      <path d="M8 1.5v7.6M4.8 5.9 8 9.1l3.2-3.2M2.5 11.5v1.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1.5" stroke="currentColor" strokeWidth="1.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
      <path fill="currentColor" d="M1.5 4.5A1 1 0 0 1 2.5 3.5h3.2l1.2 1.5h6.6a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4.5Z" opacity="0.9" />
    </svg>
  );
}

export function ProjectHome({
  projects,
  workspaceDir,
  hasRecovery,
  updateBanner,
  onNewProject,
  onOpenProject,
  onOpenProjectFolder,
  onDeleteProject,
  onImportProject,
  onRecoverAutosave,
  onDismissRecovery,
  onOpenSettings,
}: {
  projects: SavedProject[];
  workspaceDir: string;
  hasRecovery: boolean;
  updateBanner?: ReactNode;
  onNewProject: (template: NewProjectTemplate) => void;
  onOpenProject: (project: SavedProject) => void;
  onOpenProjectFolder: () => void;
  onDeleteProject: (id: string) => void;
  onImportProject: (file: File) => void;
  onRecoverAutosave: () => void;
  onDismissRecovery: () => void;
  onOpenSettings: () => void;
}) {
  const importRef = useRef<HTMLInputElement>(null);
  const recent = [...projects]
    .filter(p => p.nombre !== "__autosave__")
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, 8);

  const shortPath = workspaceDir.replace(/^\/Users\/[^/]+/, "~");

  return (
    <div className="home-screen">
      <div className="home-bg" aria-hidden />
      <div className="home-bg-grid" aria-hidden />

      <header className="home-header">
        <div className="home-brand">
          <img src="/assets/logo-white.svg" alt="AIEditor" className="home-logo" />
          <div className="home-brand-text">
            <span className="home-badge">Editor de vídeo</span>
          </div>
        </div>
        <div className="home-header-actions">
          <button type="button" className="home-btn-ghost" onClick={() => importRef.current?.click()}>
            <ImportIcon />
            Importar .aieditor
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".aieditor,.json"
            hidden
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) onImportProject(f);
              e.target.value = "";
            }}
          />
          <button type="button" className="home-btn-icon" onClick={onOpenSettings} title="Ajustes" aria-label="Ajustes">
            <SettingsIcon />
          </button>
        </div>
      </header>

      <main className="home-main">
        {updateBanner}

        <section className="home-hero">
          <p className="home-hero-eyebrow">Editor de vídeo con IA</p>
          <h1 className="home-title">¿Qué vídeo quieres hacer hoy?</h1>
          <p className="home-subtitle">
            Empieza en blanco, elige una plantilla o retoma un proyecto reciente.
            Transcripción, montaje y gráficos con IA en un solo editor.
          </p>
        </section>

        <HomeAiProviders onOpenSettings={onOpenSettings} />

        {hasRecovery && (
          <div className="home-recovery" role="status">
            <div className="home-recovery-icon" aria-hidden>
              <svg viewBox="0 0 20 20" width="20" height="20">
                <path fill="currentColor" d="M10 3a7 7 0 1 0 5.2 11.6l.1-2.5H10v-1.5h5.5V17l-1.4-1.4A8.5 8.5 0 1 1 10 3Z" />
              </svg>
            </div>
            <div className="home-recovery-text">
              <strong>Sesión sin guardar</strong>
              <span>Hay un borrador más reciente que tu último guardado.</span>
            </div>
            <div className="home-recovery-actions">
              <button type="button" className="btn-primary" onClick={onRecoverAutosave}>
                Recuperar borrador
              </button>
              <button type="button" className="home-btn-ghost" onClick={onDismissRecovery}>
                Descartar
              </button>
            </div>
          </div>
        )}

        <div className="home-grid">
          <div className="home-primary">
            <button
              type="button"
              className="home-blank-card"
              onClick={() => onNewProject("blank")}
            >
              <div className="home-blank-visual" aria-hidden>
                <span className="home-blank-plus">+</span>
              </div>
              <div className="home-blank-content">
                <span className="home-blank-title">Proyecto en blanco</span>
                <span className="home-blank-desc">
                  Timeline vacía. Sube vídeo, añade texto, gráficos y exporta cuando quieras.
                </span>
                <span className="home-blank-cta">Crear proyecto →</span>
              </div>
            </button>

            <section className="home-templates">
              <div className="home-section-head">
                <h2 className="home-section-title">Plantillas</h2>
                <p className="home-section-desc">Presets de marca listos para arrastrar a la timeline.</p>
              </div>
              <div className="home-template-grid">
                {STARTER_TEMPLATES.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    className="home-template-card"
                    style={{ "--tpl-accent": t.accent } as CSSProperties}
                    onClick={() => onNewProject(t.id)}
                    title={`Crear ${t.name} · ${t.presets} presets incluidos`}
                  >
                    <span className="home-template-icon" aria-hidden>{t.icon}</span>
                    <span className="home-template-name">{t.name}</span>
                    <span className="home-template-desc">{t.desc}</span>
                    <span className="home-template-meta">{t.presets} presets incluidos</span>
                  </button>
                ))}
              </div>
            </section>
          </div>

          <aside className="home-sidebar">
            <section className="home-panel home-recent">
              <div className="home-panel-head">
                <h2 className="home-panel-title">Continuar</h2>
                {recent.length > 0 && (
                  <span className="home-panel-count">{recent.length}</span>
                )}
              </div>
              {recent.length === 0 ? (
                <div className="home-empty">
                  <div className="home-empty-icon" aria-hidden>📁</div>
                  <p>Sin proyectos guardados</p>
                  <span>Crea uno nuevo o guarda desde el editor con ⌘S</span>
                </div>
              ) : (
                <ul className="home-project-list">
                  {recent.map(p => {
                    const hue = projectHue(p.nombre);
                    return (
                      <li key={p.id} className="home-project-item">
                        <button
                          type="button"
                          className="home-project-open"
                          onClick={() => onOpenProject(p)}
                        >
                          <span
                            className="home-project-thumb"
                            style={{ background: `linear-gradient(135deg, hsl(${hue} 45% 28%), hsl(${hue} 55% 18%))` }}
                            aria-hidden
                          />
                          <span className="home-project-info">
                            <span className="home-project-name">{p.nombre}</span>
                            <span className="home-project-meta">
                              <span className="home-project-duration">{fmtDuration(p.clips)}</span>
                              <span className="home-project-dot">·</span>
                              {fmtRelative(p.savedAt)}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          className="home-project-delete"
                          title={`Eliminar «${p.nombre}»`}
                          aria-label={`Eliminar ${p.nombre}`}
                          onClick={e => {
                            e.stopPropagation();
                            if (confirm(`¿Eliminar «${p.nombre}»?`)) onDeleteProject(p.id);
                          }}
                        >
                          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden>
                            <path d="M4 4.5h8M6 2.5h4M5.5 4.5v7.5a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1V4.5" stroke="currentColor" strokeWidth="1.1" fill="none" strokeLinecap="round" />
                          </svg>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="home-panel home-workspace">
              <h2 className="home-panel-title">Carpeta de trabajo</h2>
              <p className="home-workspace-path" title={workspaceDir}>{shortPath}</p>
              <button type="button" className="home-btn-ghost home-open-folder" onClick={onOpenProjectFolder}>
                <FolderIcon />
                Abrir carpeta de proyecto…
              </button>
            </section>
          </aside>
        </div>
      </main>

      <footer className="home-footer">
        <img src="/assets/logo-white.svg" alt="" className="home-footer-logo" aria-hidden />
        <span>AIEditor · editor de vídeo local con IA</span>
      </footer>
    </div>
  );
}
