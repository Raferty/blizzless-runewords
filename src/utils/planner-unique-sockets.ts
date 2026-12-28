import data from "@/shared/planner-unique-sockets.json";
import { plannerItemIdentity } from "./planner-item-art";
import type { PlannerBuild, PlannerItem } from "@/types/planner";

const socketableBases = new Set(data.socketableBases);
const inherent = data.inherent as Record<string, number[]>;
const setInherent = data.setInherent as Record<string, number[]>;
export function uniqueSocketRange(item: PlannerItem) {
  if (item.quality !== "unique" && item.quality !== "set") return;
  const identity = plannerItemIdentity(item);
  if (!socketableBases.has(identity.baseCode ?? "")) return { min: 0, max: 0 };
  const table = item.quality === "set" ? setInherent : inherent;
  const range = table[identity.catalogId ?? ""];
  return range ? { min: range[0], max: range[1] } : { min: 0, max: 1 };
}
export function invalidUniqueSockets(item: PlannerItem) {
  const range = uniqueSocketRange(item);
  const count = item.sockets;
  // An unspecified count is filled from the unique's properties by the codec.
  return (
    !!range &&
    count !== undefined &&
    (!Number.isInteger(count) || count < range.min || count > range.max)
  );
}
export function invalidUniqueSocketItems(build: PlannerBuild) {
  return [
    ...Object.values(build.equipment),
    ...Object.values(build.mercenary.equipment),
    ...build.charms,
    ...build.stash,
  ].filter((item): item is PlannerItem => !!item && invalidUniqueSockets(item));
}
