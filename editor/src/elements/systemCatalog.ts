import { professionalPacks } from "./professionalCatalog";
import type { StarterTemplateId } from "../editor/starterTemplates";
import { SYSTEM_ELEMENT_SEEDS } from "../editor/starterTemplates";
import type { ElementPack } from "../registry/elementPack";
import { slugifyElementId } from "../registry/elementPack";

export function buildSystemElementPacks(): ElementPack[] {
  const packs: ElementPack[] = [];
  for (const template of Object.keys(SYSTEM_ELEMENT_SEEDS) as StarterTemplateId[]) {
    for (const seed of SYSTEM_ELEMENT_SEEDS[template]) {
      packs.push({
        version: 1,
        id: `sys-${template}-${slugifyElementId(seed.name)}`,
        name: seed.name,
        icon: seed.icon,
        clipType: seed.clipType,
        props: { ...seed.props },
        transform: seed.transform ? { ...seed.transform } : undefined,
        durationSec: seed.durationSec,
        source: "system",
        tags: [template, "starter"],
        createdAt: 0,
      });
    }
  }
  return [...packs, ...professionalPacks()];
}

export function systemPacksForTemplate(template: StarterTemplateId): ElementPack[] {
  return buildSystemElementPacks().filter(p => p.tags?.includes(template));
}

export const SYSTEM_ELEMENT_PACKS = buildSystemElementPacks();
