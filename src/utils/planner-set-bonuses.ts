import type { PlannerBuild, PlannerItem } from "@/types/planner";
import type { GameSaveExporter } from "./planner-game-save";

type Stats = Record<string, number>;
type Definition = Record<string, string | number | undefined>;
type SetDefinition = Definition & { id: number; set: string };
const add = (target: Stats, values: Stats) => {
  for (const [key, value] of Object.entries(values))
    target[key] = (target[key] ?? 0) + value;
};

export const projectedBonusStats = {
  strength: "strength",
  dexterity: "dexterity",
  vitality: "vitality",
  energy: "energy",
  life: "maxhp",
  mana: "maxmana",
  fireResist: "fireresist",
  coldResist: "coldresist",
  lightningResist: "lightresist",
  poisonResist: "poisonresist",
  allSkills: "item_allskills",
  fcr: "item_fastercastrate",
  fhr: "item_fastergethitrate",
  ias: "item_fasterattackrate",
  frw: "item_fastermovevelocity",
  magicFind: "item_magicbonus",
} as const;

export function setBonusStats(
  native: GameSaveExporter,
  items: PlannerItem[],
  classId: PlannerBuild["classId"],
  targetItem?: PlannerItem
) {
  const result: Stats = {};
  const compile = (row: Definition, columns: string[][], roll: 0 | 1 = 1) => {
    const definition: Definition = {};
    columns.forEach(([code, min, max, param], index) => {
      definition[`prop${index + 1}`] = row[code];
      definition[`min${index + 1}`] = row[min];
      definition[`max${index + 1}`] = row[max];
      definition[`par${index + 1}`] = row[param];
    });
    add(result, native.propertyStats(definition, "", roll, undefined, classId));
  };
  const sets = new Map<string, { item: PlannerItem; def: SetDefinition }[]>();
  for (const item of items) {
    const def = (
      item.quality === "set" && item.catalogId
        ? native.gd.setItems[item.catalogId]
        : undefined
    ) as SetDefinition | undefined;
    if (!def) continue;
    const entries = sets.get(def.set) ?? [];
    entries.push({ item, def });
    sets.set(def.set, entries);
  }
  for (const [name, entries] of sets) {
    const members = (
      Object.values(native.gd.setItems) as unknown as SetDefinition[]
    ).filter((item) => item.set === name);
    const equipped = new Set(entries.map(({ def }) => def.id));
    for (const { item, def } of entries) {
      const companions = members
        .filter((member) => member.id !== def.id)
        .sort((a, b) => a.id - b.id);
      for (let i = 1; i <= 5; i++) {
        const active =
          def.addfunc === 1
            ? equipped.has(companions[i - 1]?.id)
            : !!def.addfunc && equipped.size >= i + 1;
        if (active && (!targetItem || targetItem === item))
          compile(
            def,
            ["a", "b"].map((suffix) => [
              `aprop${i}${suffix}`,
              `amin${i}${suffix}`,
              `amax${i}${suffix}`,
              `apar${i}${suffix}`,
            ]),
            item.propertyRoll ?? 1
          );
      }
    }
    if (targetItem) continue;
    const set = native.gd.sets[name] as unknown as Definition;
    for (let n = 2; n <= equipped.size; n++)
      compile(
        set,
        ["a", "b"].map((suffix) => [
          `pcode${n}${suffix}`,
          `pmin${n}${suffix}`,
          `pmax${n}${suffix}`,
          `pparam${n}${suffix}`,
        ])
      );
    if (equipped.size === members.length)
      compile(
        set,
        Array.from({ length: 8 }, (_, i) => [
          `fcode${i + 1}`,
          `fmin${i + 1}`,
          `fmax${i + 1}`,
          `fparam${i + 1}`,
        ])
      );
  }
  return result;
}
