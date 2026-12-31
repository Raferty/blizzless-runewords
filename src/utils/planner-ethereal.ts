import rules from "@/shared/planner-ethereal.json";
import type { PlannerBuild, PlannerItem } from "@/types/planner";
import { baseCanUpgradeEthereal, baseNoDurability } from "./planner-affixes";
import { plannerItemIdentity } from "./planner-item-art";

const forbidden = new Set(rules.forbidden);
const required = new Set(rules.required);

// Added Indestructible (Zod/runewords) does not prevent an already ethereal
// base. Only intrinsic unique properties, set quality, and non-durable bases
// restrict whether an item can be ethereal.
export function itemEtherealRule(
  item: PlannerItem
): "optional" | "forbidden" | "required" {
  if (item.quality === "set") return "forbidden";
  const identity = plannerItemIdentity(item);
  if (item.quality === "unique") {
    const id = identity.catalogId;
    if (id && required.has(id)) return "required";
    return id && forbidden.has(id) ? "forbidden" : "optional";
  }
  const code = identity.baseCode;
  if (
    baseNoDurability(code) &&
    !(
      baseCanUpgradeEthereal(code) &&
      (item.quality === "rare" || item.quality === "crafted")
    )
  )
    return "forbidden";
  return "optional";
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
