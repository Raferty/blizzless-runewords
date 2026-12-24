import { isBackpackGear } from "./planner";
import type { EquipmentSlot, PlannerBuild, PlannerItem } from "@/types/planner";

export interface GameSaveEntry {
  key: string;
  item: PlannerItem;
  slot?: EquipmentSlot;
  owner: "hero" | "mercenary" | "charm" | "inventory" | "stash";
  position?: number;
  height?: number;
}

export function gameSaveEntries(build: PlannerBuild): GameSaveEntry[] {
  return [
    ...Object.entries(build.equipment).map(([slot, item]) => ({
      key: `hero.${slot}`,
      item,
      slot: slot as EquipmentSlot,
      owner: "hero" as const,
    })),
    ...Object.entries(build.mercenary.equipment).map(([slot, item]) => ({
      key: `mercenary.${slot}`,
      item,
      slot: slot as EquipmentSlot,
      owner: "mercenary" as const,
    })),
    ...build.charms.map((item) => ({
      key: `charm.${item.id}`,
      item,
      owner: isBackpackGear(item) ? ("inventory" as const) : ("charm" as const),
      position: item.position,
      height: item.height,
    })),
    ...build.stash.map((item, i) => ({
      key: `stash.${i}`,
      item,
      owner: "stash" as const,
    })),
  ];
}
