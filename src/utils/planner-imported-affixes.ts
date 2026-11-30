import type { ClassId, PlannerAffix, PlannerItem } from "@/types/planner";
import { affixById, affixStats, parseAffixes } from "./planner-affixes";
import { plannerCrafts } from "./planner-crafts";
import { nativeStatsSignature, propertyRange } from "./planner-properties";

type Stats = Record<string, number>;
type Definition = Record<string, string | number | undefined>;
interface Native {
  gd: { properties: Record<string, object> };
  propertyStats(
    definition: Definition,
    base: string,
    roll: 0 | 1,
    values?: Record<string, number>
  ): Stats;
}
interface Factor {
  choices: { value: number; stats: Stats }[];
  affix?: number;
  mod?: number;
  property?: number;
}
const projected = {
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
const classes: ClassId[] = [
  "amazon",
  "sorceress",
  "necromancer",
  "paladin",
  "barbarian",
  "druid",
  "assassin",
  "warlock",
];
const ignored = new Set(["item_ethereal"]);
const clean = (stats: Stats) =>
  Object.fromEntries(
    Object.entries(stats).filter(([key, value]) => value && !ignored.has(key))
  );

// Match total saved stats against the encoded affix IDs and recipe properties.
// Bounds avoid enumerating products of independent AR/life/resistance ranges.
function solve(factors: Factor[], target: Stats): number[] | undefined {
  const keys = [
    ...new Set([
      ...Object.keys(target),
      ...factors.flatMap((factor) =>
        factor.choices.flatMap((choice) => Object.keys(choice.stats))
      ),
    ]),
  ];
  const bounds: Record<string, [number, number]>[] = Array.from(
    { length: factors.length + 1 },
    () => ({})
  );
  for (let i = factors.length - 1; i >= 0; i--)
    for (const key of keys) {
      const values = factors[i].choices.map((choice) => choice.stats[key] ?? 0);
      const next = bounds[i + 1][key] ?? [0, 0];
      bounds[i][key] = [Math.min(...values) + next[0], Math.max(...values) + next[1]];
    }
  const fits = (index: number, remaining: Stats) =>
    keys.every((key) => {
      const [min, max] = bounds[index][key] ?? [0, 0];
      return (remaining[key] ?? 0) >= min && (remaining[key] ?? 0) <= max;
    });
  function match(index: number, remaining: Stats): number[] | undefined {
    if (!fits(index, remaining)) return;
    if (index === factors.length) return [];
    for (const choice of factors[index].choices) {
      const next = { ...remaining };
      for (const [key, value] of Object.entries(choice.stats))
        next[key] = (next[key] ?? 0) - value;
      const rest = match(index + 1, next);
      if (rest) return [choice.value, ...rest];
    }
  }
  return match(0, target);
}

/** Restore editable mods from older opaque imports without changing their totals. */
export function restoreImportedAffixes(item: PlannerItem, native: Native): boolean {
  const imported = item.importedStats;
  if (
    !imported ||
    imported.signature !== nativeStatsSignature(item) ||
    !["rare", "crafted"].includes(item.quality) ||
    !imported.affixIds?.length
  )
    return false;
  const definitions = imported.affixIds.map((id) => affixById.get(id));
  if (definitions.some((row) => !row)) return false;
  const previous = affixStats(item);
  const socketAffix = definitions.some((row) =>
    row!.mods.some((mod) => mod.low.item_numsockets || mod.high.item_numsockets)
  );
  if (
    item.affixes?.length &&
    (!socketAffix ||
      previous.item_numsockets === (item.sockets ?? 0) ||
      item.affixes.map((affix) => affix.id).join() !== imported.affixIds.join())
  )
    return false;
  const selected: PlannerAffix[] = definitions.map((row) => ({
    id: row!.id,
    values: row!.mods.map((mod) => (mod.variable ? mod.min : 0)),
  }));
  try {
    parseAffixes(selected, { ...item, affixes: [] });
  } catch {
    return false;
  }
  const target = { ...imported.values };
  for (const [key, stat] of Object.entries(projected))
    target[stat] =
      (item.bonuses[key as keyof typeof projected] ?? 0) + (previous[stat] ?? 0);
  for (const [index, classId] of classes.entries())
    target[`item_addclassskills#${index}`] =
      (item.classBonuses?.[classId] ?? 0) +
      (previous[`item_addclassskills#${index}`] ?? 0);
  // Socket counts live in the item header, not the saved stat list. Match a
  // socket affix to that count; an item without one may have a Larzuk socket.
  if (socketAffix) target.item_numsockets = item.sockets ?? 0;
  else delete target.item_numsockets;
  const random: Factor[] = definitions.flatMap((row, affix) =>
    row!.mods.map((mod, index) => {
      const min = mod.variable ? mod.min : 0,
        max = mod.variable ? mod.max : 0;
      return {
        affix,
        mod: index,
        choices: Array.from({ length: max - min + 1 }, (_, i) => {
          const value = min + i;
          const ratio = mod.variable ? (value - mod.min) / (mod.max - mod.min) : 0;
          return {
            value,
            stats: clean(
              Object.fromEntries(
                [...new Set([...Object.keys(mod.low), ...Object.keys(mod.high)])].map(
                  (stat) => [
                    stat,
                    Math.round(
                      (mod.low[stat] ?? 0) +
                        ((mod.high[stat] ?? 0) - (mod.low[stat] ?? 0)) * ratio
                    ),
                  ]
                )
              )
            ),
          };
        }),
      };
    })
  );
  const candidates =
    item.quality === "rare"
      ? [{ id: undefined, definition: {} as Definition }]
      : plannerCrafts.flatMap((craft) =>
          craft.variants
            .filter(
              (variant) =>
                (!item.craftId || craft.id === item.craftId) &&
                variant.ethereal === !!item.ethereal &&
                variant.bases.includes(item.baseCode ?? "")
            )
            .map((variant) => ({ id: craft.id, definition: variant.definition }))
        );
  candidateLoop: for (const candidate of candidates) {
    const factors = [...random];
    for (let i = 1; i <= 12; i++) {
      const code = candidate.definition[`prop${i}`];
      if (!code) continue;
      const definition = Object.fromEntries(
        ["prop", "par", "min", "max"].map((key) => [
          key + "1",
          candidate.definition[key + i],
        ])
      );
      const range = propertyRange(
        definition,
        native.gd.properties[String(code)] ?? {},
        1
      );
      const min = range?.min ?? 0,
        max = range?.max ?? 0;
      // Unknown enormous ranges are left opaque rather than blocking an import.
      if (max - min > 2000) continue candidateLoop;
      factors.push({
        ...(range ? { property: i } : {}),
        choices: Array.from({ length: max - min + 1 }, (_, index) => {
          const value = min + index;
          return {
            value,
            stats: clean(
              native.propertyStats(
                definition,
                item.baseCode ?? "",
                1,
                range ? { 1: value } : undefined
              )
            ),
          };
        }),
      });
    }
    const solution = solve(factors, clean(target));
    if (!solution) continue;
    const values: Record<string, number> = {};
    factors.forEach((factor, i) => {
      if (factor.affix !== undefined)
        selected[factor.affix].values[factor.mod!] = solution[i];
      if (factor.property !== undefined) values[factor.property] = solution[i];
    });
    item.affixes = selected;
    if (candidate.id) {
      item.craftId = candidate.id;
      item.propertyRoll = 1;
      item.propertyValues = values;
    }
    const stats = affixStats(item);
    for (const [key, stat] of Object.entries(projected)) {
      const field = key as keyof typeof projected;
      const change = (stats[stat] ?? 0) - (previous[stat] ?? 0);
      if (change) item.bonuses[field] = (item.bonuses[field] ?? 0) - change;
    }
    for (const [index, classId] of classes.entries()) {
      const stat = `item_addclassskills#${index}`;
      const value = (stats[stat] ?? 0) - (previous[stat] ?? 0);
      if (value && item.classBonuses)
        item.classBonuses[classId] = (item.classBonuses[classId] ?? 0) - value;
    }
    imported.signature = nativeStatsSignature(item);
    return true;
  }
  return false;
}
