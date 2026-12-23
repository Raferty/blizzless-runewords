import { baseSkillRequiredLevel } from "./planner-base-skills";
import { affixBonuses, affixRequiredLevel } from "./planner-affixes";
import data from "@/shared/planner-sockets.json";
import { plannerItemIdentity, plannerItemImage } from "./planner-item-art";
import type {
  Bonuses,
  ClassId,
  EquipmentSlot,
  PlannerBuild,
  PlannerItem,
} from "@/types/planner";

export type SocketCategory = "weapon" | "helm" | "shield";
// Jewelry cannot be socketed, even when misc.txt reserves socket bits for it.
export const baseSupportsSockets = (code?: string) => code !== "rin" && code !== "amu";
export interface SocketBonuses {
  bonuses: Bonuses;
  classBonuses: Partial<Record<ClassId, number>>;
  skillBonuses?: Record<string, number>;
}
export interface SocketInsert {
  code: string;
  name: { ru: string; en: string };
  image_url: string;
  group: "rune" | "gem" | "facet" | "jewel";
  baseCode?: string;
  ranges?: Record<string, { min: number; max: number }>;
  rollEffects?: Record<string, SocketBonuses>;
  requiredLevel: number;
  effects: Record<SocketCategory, SocketBonuses>;
}
export const magicSocketJewels: Record<
  string,
  {
    name: SocketInsert["name"];
    requiredLevel: number;
    definition: Record<string, string | number>;
    affixIds?: string[];
  }
> = {
  j40ias: {
    name: {
      en: "Ruby Jewel of Fervor",
      ru: "Рубиновый самоцвет стремительности (40/15)",
    },
    requiredLevel: 58,
    affixIds: ["mp197", "ms170"],
    definition: {
      prop1: "new-dmg",
      min1: 40,
      max1: 40,
      prop2: "swing1",
      min2: 15,
      max2: 15,
    },
  },
  j40max: {
    name: {
      en: "Ruby Jewel of Carnage",
      ru: "Рубиновый самоцвет бойни (40/15)",
    },
    requiredLevel: 58,
    affixIds: ["mp197", "ms221"],
    definition: {
      prop1: "new-dmg",
      min1: 40,
      max1: 40,
      prop2: "dmg-max",
      min2: 15,
      max2: 15,
    },
  },
  j15fr: {
    name: { en: "Ruby Jewel of Fervor", ru: "Рубиновый самоцвет стремительности" },
    requiredLevel: 31,
    definition: {
      prop1: "swing2",
      min1: 15,
      max1: 15,
      prop2: "res-fire",
      min2: 30,
      max2: 30,
    },
  },
  j15ar: {
    name: {
      en: "Jewel of Fervor and Accuracy",
      ru: "Самоцвет стремительности и меткости",
    },
    requiredLevel: 31,
    definition: {
      prop1: "swing2",
      min1: 15,
      max1: 15,
      prop2: "att",
      min2: 100,
      max2: 100,
    },
  },
};
export const socketInserts = data.items as SocketInsert[];
export const socketInsertByCode = new Map(socketInserts.map((item) => [item.code, item]));
export const isColossalJewel = (code: string | null | undefined) =>
  !!code && socketInsertByCode.get(code)?.baseCode === "cjw";
export function colossalJewelCount(item?: PlannerItem) {
  return item?.quality === "runeword"
    ? 0
    : (item?.socketedItems ?? []).filter(isColossalJewel).length;
}
export type ColossalOwner = "hero" | "mercenary";
export function equippedColossalCount(
  build: PlannerBuild,
  owner: ColossalOwner,
  excludeSlot?: EquipmentSlot
) {
  const equipment = owner === "hero" ? build.equipment : build.mercenary.equipment;
  // Both weapon sets belong to the same character. Backpack/stash gear is spare.
  return Object.entries(equipment).reduce(
    (count, [slot, item]) =>
      count + (slot === excludeSlot ? 0 : colossalJewelCount(item)),
    0
  );
}
export function colossalJewelConflicts(build: PlannerBuild) {
  return (["hero", "mercenary"] as const).filter(
    (owner) => equippedColossalCount(build, owner) > 1
  );
}
export function canEquipColossalItem(
  build: PlannerBuild,
  owner: ColossalOwner,
  slot: EquipmentSlot,
  item: PlannerItem
) {
  const previous = equippedColossalCount(build, owner);
  const next = equippedColossalCount(build, owner, slot) + colossalJewelCount(item);
  // Keep old imports editable: removing one of several conflicts is a valid repair.
  return next <= 1 || next < previous;
}
export function canSelectSocketInsert(
  inserts: (string | null)[],
  index: number,
  code: string | null,
  colossalOutsideItem = 0
) {
  return (
    !isColossalJewel(code) ||
    (colossalOutsideItem === 0 &&
      !inserts.some(
        (current, position) => position !== index && isColossalJewel(current)
      ))
  );
}
export function socketInsertVisual(
  code: string,
  iconIndex?: number,
  customJewel?: PlannerItem
): SocketInsert | undefined {
  if (code === "jew" && customJewel)
    return {
      code: "jew",
      name: { ru: customJewel.name, en: customJewel.name },
      image_url: `/${plannerItemImage({
        baseCode: "jew",
        quality: customJewel.quality,
        iconIndex: customJewel.iconIndex ?? iconIndex ?? 0,
      })}`,
      group: "jewel",
      baseCode: "jew",
      requiredLevel: itemRequiredLevel(customJewel),
      effects: {
        weapon: { bonuses: {}, classBonuses: {} },
        helm: { bonuses: {}, classBonuses: {} },
        shield: { bonuses: {}, classBonuses: {} },
      },
    };
  const insert = socketInsertByCode.get(code);
  return insert &&
    iconIndex !== undefined &&
    insert.group === "jewel" &&
    insert.baseCode === "jew"
    ? {
        ...insert,
        image_url: `/${plannerItemImage({ baseCode: "jew", quality: "magic", iconIndex })}`,
      }
    : insert;
}
export function parseSocketIconIndices(value: unknown, codes: (string | null)[] = []) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("socket icons");
  const result: NonNullable<PlannerItem["socketIconIndices"]> = {};
  for (const [index, iconIndex] of Object.entries(value)) {
    const insert = /^[0-5]$/.test(index)
      ? socketInsertByCode.get(codes[Number(index)] ?? "")
      : undefined;
    if (
      insert?.group !== "jewel" ||
      insert.baseCode !== "jew" ||
      typeof iconIndex !== "number" ||
      !Number.isInteger(iconIndex) ||
      iconIndex < 0 ||
      iconIndex > 5
    )
      throw new Error("socket icon range");
    result[index] = iconIndex;
  }
  return result;
}
const bases = data.bases as Record<string, SocketCategory>;
export function socketCategory(item: PlannerItem): SocketCategory {
  const { baseCode } = plannerItemIdentity(item);
  return (
    bases[baseCode ?? ""] ||
    (item.baseKind === "weapon"
      ? "weapon"
      : item.baseKind === "shield"
        ? "shield"
        : "helm")
  );
}
export function socketedBonuses(item: PlannerItem, level = 1): SocketBonuses {
  const result: SocketBonuses = { bonuses: {}, classBonuses: {}, skillBonuses: {} };
  if (item.quality === "runeword") return result;
  const category = socketCategory(item);
  for (const [index, code] of (item.socketedItems ?? []).entries()) {
    if (code === "jew" && item.socketJewels?.[index]) {
      const custom = item.socketJewels[index];
      const affixes = affixBonuses(custom, level);
      for (const [key, value] of Object.entries(custom.bonuses)) {
        if (!value) continue;
        const bonus = key as keyof Bonuses;
        result.bonuses[bonus] = (result.bonuses[bonus] ?? 0) + value;
      }
      for (const [key, value] of Object.entries(affixes.bonuses)) {
        if (!value) continue;
        const bonus = key as keyof Bonuses;
        result.bonuses[bonus] = (result.bonuses[bonus] ?? 0) + value;
      }
      for (const [key, value] of Object.entries(custom.classBonuses ?? {})) {
        if (!value) continue;
        const id = key as ClassId;
        result.classBonuses[id] = (result.classBonuses[id] ?? 0) + value;
      }
      for (const [key, value] of Object.entries(affixes.classBonuses)) {
        if (!value) continue;
        const id = key as ClassId;
        result.classBonuses[id] = (result.classBonuses[id] ?? 0) + value;
      }
      continue;
    }
    const insert = code ? socketInsertByCode.get(code) : undefined;
    const effect = insert?.effects[category];
    if (!effect) continue;
    const values = item.socketPropertyValues?.[index] ?? {};
    for (const [key, value] of Object.entries(effect.bonuses)) {
      const bonus = key as keyof Bonuses;
      const adjustment = Object.entries(values).reduce((sum, [property, roll]) => {
        const range = insert?.ranges?.[property];
        return (
          sum +
          (range
            ? (roll - range.max) * (insert?.rollEffects?.[property]?.bonuses[bonus] ?? 0)
            : 0)
        );
      }, 0);
      result.bonuses[bonus] = (result.bonuses[bonus] ?? 0) + value! + adjustment;
    }
    for (const [key, value] of Object.entries(effect.classBonuses)) {
      const id = key as ClassId;
      result.classBonuses[id] = (result.classBonuses[id] ?? 0) + value!;
    }
    for (const [id, value] of Object.entries(effect.skillBonuses ?? {}))
      result.skillBonuses![id] = (result.skillBonuses![id] ?? 0) + value;
  }
  return result;
}
export function socketInsertItem(
  code: string,
  values?: Record<string, number>
): PlannerItem | undefined {
  const insert = socketInsertByCode.get(code);
  if (!insert?.baseCode || magicSocketJewels[code]) return;
  return {
    name: insert.name.en,
    quality: "unique",
    catalogId: code,
    baseCode: insert.baseCode,
    requiredLevel: insert.requiredLevel,
    notes: "",
    bonuses: {},
    propertyRoll: 1,
    propertyValues: values,
  };
}
export function parseSocketPropertyValues(value: unknown, codes: (string | null)[] = []) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("socket rolls");
  const result: NonNullable<PlannerItem["socketPropertyValues"]> = {};
  for (const [index, properties] of Object.entries(value)) {
    const insert = /^[0-5]$/.test(index)
      ? socketInsertByCode.get(codes[Number(index)] ?? "")
      : undefined;
    if (
      !insert?.ranges ||
      !properties ||
      typeof properties !== "object" ||
      Array.isArray(properties)
    )
      throw new Error("socket rolls");
    result[index] = {};
    for (const [property, roll] of Object.entries(properties)) {
      const range = insert.ranges[property];
      if (
        !range ||
        typeof roll !== "number" ||
        !Number.isInteger(roll) ||
        roll < range.min ||
        roll > range.max
      )
        throw new Error("socket roll range");
      result[index][property] = roll;
    }
  }
  return result;
}
export function itemRequiredLevel(item: PlannerItem): number {
  return Math.max(
    item.requiredLevel,
    affixRequiredLevel(item),
    baseSkillRequiredLevel(item),
    ...(item.socketedItems ?? []).map((code, index) =>
      code === "jew" && item.socketJewels?.[index]
        ? itemRequiredLevel(item.socketJewels[index])
        : code
          ? (socketInsertByCode.get(code)?.requiredLevel ?? 1)
          : 1
    )
  );
}
