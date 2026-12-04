import type { EditProposal } from "../actions/editProposal";
import type { Clip } from "../../compositions/DynamicSequence";
import type { Skill } from "../../registry/skills";
import type { ConversationMsg, AgentChange } from "../actions/agentLoop";
import type { TimelineBookmark, TrackFlags } from "./timelineExtras";
import { STORAGE_KEY } from "./constants";

// ─── Chat del agente (persistido por proyecto) ───────────────────────────────
export type ChatEntry = { role: "user" | "assistant"; text: string; changes?: AgentChange[] };
export type PendingEdit = { proposal: EditProposal; clips: Clip[]; changes: AgentChange[] };
export type ProjectChat = { entries: ChatEntry[]; conversation: ConversationMsg[]; drafts?: Record<string, PendingEdit>; activeSkills?: Record<string, string> };

// ─── Tipos de proyecto ────────────────────────────────────────────────────────
export type SavedProject = {
  id: string;
  nombre: string;
  clips: Clip[];
  savedAt: number;
};

export type ApiProjectSummary = {
  id: string;
  name: string;
  updatedAt?: string;
};

export type LoadedProjectData = {
  name?: string;
  clips?: Clip[];
  scenes?: { id: string; name: string; clips: Clip[] }[];
  activeSceneId?: string;
  dir?: string;
  customElements?: unknown[];
  trackNames?: Record<string, string>;
  trackState?: Record<string, TrackFlags>;
  bookmarks?: TimelineBookmark[];
  renderPresetId?: string;
  skills?: Skill[];
  /** Memoria/contexto de IA del proyecto (editable por el usuario). */
  aiContext?: string;
  /** Historial del Chat del agente. */
  chat?: ProjectChat;
  /** Dirección de arte del movimiento. */
  motionStyle?: { preset: string };
  /** Huella de project.json en disco al leerlo (la calcula el servidor). */
  revision?: string;
};

// ─── Helpers de localStorage ─────────────────────────────────────────────────
export function loadProjects(): SavedProject[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as SavedProject[];
  } catch {
    return [];
  }
}

export function saveProjects(list: SavedProject[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

export function mergeProjectLists(
  apiList: ApiProjectSummary[], cached: SavedProject[],
): SavedProject[] {
  const cacheById = new Map(cached.map(p => [p.id, p]));
  return apiList
    .filter(p => p.name !== "__autosave__")
    .map(p => {
      const prev = cacheById.get(p.id);
      return {
        id: p.id,
        nombre: p.name ?? prev?.nombre ?? "Sin título",
        clips: prev?.clips ?? [],
        savedAt: prev?.savedAt ?? (p.updatedAt ? new Date(p.updatedAt).getTime() : Date.now()),
      };
    });
}

// ─── Nombres amigables para plantillas predefinidas ──────────────────────────
export const TEMPLATE_NAMES: Record<string, string> = {
  leccion:    "Lección de curso",
  pildora:    "Píldora formativa",
  testimonio: "Testimonio",
  blank:      "Proyecto en blanco",
};
