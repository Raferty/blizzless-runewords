import rules from "@/shared/planner-ethereal.json";
import type { PlannerBuild, PlannerItem } from "@/types/planner";
import { plannerItemIdentity } from "./planner-item-art";

const forbidden = new Set(rules.forbidden);
const required = new Set(rules.required);

// Added Indestructible (Zod/runewords) does not prevent an already ethereal
// base. Only intrinsic unique properties restrict the original item roll.
export function itemEtherealRule(
  item: PlannerItem
): "optional" | "forbidden" | "required" {
  if (item.quality !== "unique") return "optional";
  const id = plannerItemIdentity(item).catalogId;
  if (id && required.has(id)) return "required";
  return id && forbidden.has(id) ? "forbidden" : "optional";
}

export function invalidItemEthereal(item: PlannerItem) {
  return !!item.ethereal && itemEtherealRule(item) === "forbidden";
}

export function invalidEtherealItems(build: PlannerBuild) {
  return [
    ...Object.values(build.equipment),
    ...Object.values(build.mercenary.equipment),
    ...build.charms,
    ...build.stash,
  ].filter((item): item is PlannerItem => !!item && invalidItemEthereal(item));
}
