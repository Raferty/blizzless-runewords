import data from "@/shared/planner-affixes.json";
import type { Bonuses, ClassId, PlannerAffix, PlannerItem } from "@/types/planner";

import { nativeStatsSignature } from "./planner-properties";

export interface AffixMod {
  code: string;
  param: string | number;
  min: number;
  max: number;
  variable: boolean;
  low: Record<string, number>;
  high: Record<string, number>;
}
export interface ItemAffix {
  id: string;
  kind: "prefix" | "suffix";
  name: string;
  group: number;
  rare: boolean;
  level: number;
  requiredLevel: number;
  maxLevel: number;
  types: string[];
  exclude: string[];
  classSpecific: string;
  mods: AffixMod[];
}
interface AffixBase {
  level: number;
  magicLevel: number;
  types: string[];
  classSpecific: string;
  rare: boolean;
  maxSockets: number;
  socketsByLevel?: [number, number, number];
  noDurability?: boolean;
  canUpgradeEthereal?: boolean;
}
export const itemAffixes = data.affixes as ItemAffix[];
export const affixById = new Map(itemAffixes.map((affix) => [affix.id, affix]));
const bases = data.bases as unknown as Record<string, AffixBase>;
export const isKnownItemBase = (code: string) =>
  Object.prototype.hasOwnProperty.call(bases, code);
export const canBeRare = (code: string) => !!bases[code]?.rare;
export const baseNoDurability = (code?: string) => !!bases[code ?? ""]?.noDurability;
export const baseCanUpgradeEthereal = (code?: string) =>
  !!bases[code ?? ""]?.canUpgradeEthereal;
export function baseMaxSocketsForLevel(code?: string, itemLevel = 99) {
  const base = bases[code ?? ""];
  if (!base) return 0;
  const levels = base.socketsByLevel;
  if (!levels) return base.maxSockets ?? 0;
  const ilvl = Math.max(1, Math.min(99, itemLevel));
  return ilvl > 40 ? levels[2] : ilvl > 25 ? levels[1] : levels[0];
}
export const editableQuality = (quality: PlannerItem["quality"]) =>
  quality === "magic" || quality === "rare" || quality === "crafted";
export function affixCountLimit(item: PlannerItem) {
  if (item.quality === "magic") return 2;
  if (item.quality === "crafted") return 4;
  if (item.quality === "rare")
    return bases[item.baseCode ?? ""]?.types.includes("jewl") ? 4 : 6;
  return 0;
}
export function magicItemName(item: PlannerItem, baseName: string) {
  const selected = (item.affixes ?? []).map((row) => affixById.get(row.id));
  return [
    selected.find((affix) => affix?.kind === "prefix")?.name,
    baseName,
    selected.find((affix) => affix?.kind === "suffix")?.name,
  ]
    .filter(Boolean)
    .join(" ");
}
export function affixLevel(item: PlannerItem) {
  const base = bases[item.baseCode ?? ""];
  if (!base) return 0;
  const ilvl = Math.max(base.level, Math.min(99, item.itemLevel ?? 99));
  return Math.min(
    99,
    base.magicLevel
      ? ilvl + base.magicLevel
      : ilvl < 99 - Math.floor(base.level / 2)
        ? ilvl - Math.floor(base.level / 2)
        : 2 * ilvl - 99
  );
}
export function affixFits(affix: ItemAffix, item: PlannerItem) {
  const base = bases[item.baseCode ?? ""];
  const level = affixLevel(item);
  return (
    !!base &&
    editableQuality(item.quality) &&
    (item.quality === "magic" || (base.rare && affix.rare)) &&
    affix.level <= level &&
    (!affix.maxLevel || level <= affix.maxLevel) &&
    (!affix.classSpecific ||
      !base.classSpecific ||
      affix.classSpecific === base.classSpecific) &&
    affix.types.some((type) => base.types.includes(type)) &&
    !affix.exclude.some((type) => base.types.includes(type))
  );
}
export function canAddAffix(affix: ItemAffix, item: PlannerItem) {
  const selected = (item.affixes ?? []).map((a) => affixById.get(a.id)!);
  return (
    affixFits(affix, item) &&
    selected.length < affixCountLimit(item) &&
    selected.filter((a) => a.kind === affix.kind).length <
      (item.quality === "magic" ? 1 : 3) &&
    !selected.some((a) => a.kind === affix.kind && a.group === affix.group)
  );
}
export function newAffix(affix: ItemAffix): PlannerAffix {
  return { id: affix.id, values: affix.mods.map((mod) => (mod.variable ? mod.max : 0)) };
}
export function parseAffixes(value: unknown, item: PlannerItem): PlannerAffix[] {
  if (
    !Array.isArray(value) ||
    value.length > 6 ||
    (!editableQuality(item.quality) && value.length)
  )
    throw new Error("affixes");
  const result: PlannerAffix[] = [];
  for (const row of value) {
    const affix = affixById.get(row?.id);
    if (
      !affix ||
      !canAddAffix(affix, { ...item, affixes: result }) ||
      !Array.isArray(row.values) ||
      row.values.length !== affix.mods.length ||
      affix.mods.some(
        (mod, i) =>
          !Number.isInteger(row.values[i]) ||
          (mod.variable
            ? row.values[i] < mod.min || row.values[i] > mod.max
            : row.values[i] !== 0)
      )
    )
      throw new Error("affixes");
    result.push({ id: affix.id, values: [...row.values] });
  }
  return result;
}
export function retainCompatibleAffixes(item: PlannerItem) {
  const result: PlannerAffix[] = [];
  for (const row of item.affixes ?? []) {
    const affix = affixById.get(row.id);
    if (affix && canAddAffix(affix, { ...item, affixes: result })) result.push(row);
  }
  return result;
}
function affixModStats(mod: AffixMod, value: number) {
  const ratio = mod.variable ? (value - mod.min) / (mod.max - mod.min) : 0;
  return [...new Set([...Object.keys(mod.low), ...Object.keys(mod.high)])].map((key) => {
    const low = mod.low[key] ?? 0;
    const high = mod.high[key] ?? 0;
    return [key, Math.round(low + (high - low) * ratio)] as const;
  });
}
export function affixStats(item: PlannerItem) {
  const stats: Record<string, number> = {};
  for (const row of item.affixes ?? []) {
    const affix = affixById.get(row.id);
    if (!affix) continue;
    affix.mods.forEach((mod, i) => {
      for (const [key, value] of affixModStats(mod, row.values[i]))
        stats[key] = (stats[key] ?? 0) + value;
    });
  }
  return stats;
}

export function restoreMagicAffixes(
  item: PlannerItem,
  ids: (string | undefined)[],
  savedStats: Record<string, number>
): PlannerAffix[] {
  const definitions = ids.flatMap((id) => {
    const affix = affixById.get(id ?? "");
    return affix && affixFits(affix, item) ? [affix] : [];
  });
  const rows = definitions.map(newAffix);
  const mods = definitions.flatMap((affix, affixIndex) =>
    affix.mods.map((mod, modIndex) => ({ mod, affixIndex, modIndex }))
  );
  const lastMod = new Map<string, number>();
  mods.forEach(({ mod }, index) => {
    for (const [stat] of affixModStats(mod, mod.min)) lastMod.set(stat, index);
  });

  // A save stores the total for stats supplied by both affixes.
  function match(index: number, remaining: Record<string, number>): boolean {
    const entry = mods[index];
    if (!entry) return true;
    const { mod, affixIndex, modIndex } = entry;
    const min = mod.variable ? mod.min : 0;
    const max = mod.variable ? mod.max : 0;
    for (let roll = min; roll <= max; roll++) {
      const next = { ...remaining };
      const contributions = affixModStats(mod, roll).map(
        ([stat, value]) =>
          [
            stat,
            stat === "item_numsockets"
              ? Math.min(value, baseMaxSocketsForLevel(item.baseCode, item.itemLevel))
              : value,
          ] as const
      );
      for (const [stat, value] of contributions) next[stat] = (next[stat] ?? 0) - value;
      if (contributions.some(([stat]) => lastMod.get(stat) === index && next[stat] !== 0))
        continue;
      if (match(index + 1, next)) {
        rows[affixIndex].values[modIndex] = roll;
        return true;
      }
    }
    return false;
  }
  // Socket-affix values are stored in the item header, not its stat list.
  return match(0, { ...savedStats, item_numsockets: item.sockets ?? 0 }) ? rows : [];
}
const bonusStats = {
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
export function affixBonuses(item: PlannerItem, level: number) {
  const stats = affixStats(item);
  // Per-level stats store eighths in ItemStatCost; apply once at the hero's level.
  for (const [stat, target] of Object.entries({
    item_hp_perlevel: "maxhp",
    item_mana_perlevel: "maxmana",
    item_strength_perlevel: "strength",
    item_dexterity_perlevel: "dexterity",
    item_vitality_perlevel: "vitality",
    item_energy_perlevel: "energy",
    item_find_magic_perlevel: "item_magicbonus",
  })) {
    stats[target] = (stats[target] ?? 0) + Math.floor(((stats[stat] ?? 0) * level) / 8);
  }
  return {
    bonuses: Object.fromEntries(
      Object.entries(bonusStats).map(([key, stat]) => [key, stats[stat] ?? 0])
    ) as Bonuses,
    classBonuses: Object.fromEntries(
      classes.map((id, index) => [id, stats[`item_addclassskills#${index}`] ?? 0])
    ) as Record<ClassId, number>,
    treeBonuses: Object.fromEntries(
      classes.map((id, index) => [
        id,
        [0, 1, 2].map((tree) => stats[`item_addskill_tab#${index * 3 + tree}`] ?? 0),
      ])
    ) as Record<ClassId, number[]>,
    stats,
  };
}
export function affixRequiredLevel(item: PlannerItem) {
  const ids =
    item.quality === "crafted" &&
    item.importedStats?.affixIds &&
    item.importedStats.signature === nativeStatsSignature(item)
      ? item.importedStats.affixIds
      : (item.affixes ?? []).map((affix) => affix.id);
  const level = Math.max(0, ...ids.map((id) => affixById.get(id)?.requiredLevel ?? 1));
  return item.quality === "crafted"
    ? Math.min(98, level + 10 + 3 * ids.length)
    : Math.max(1, level);
}
export function affixSockets(item: PlannerItem) {
  return Math.min(
    baseMaxSocketsForLevel(item.baseCode, item.itemLevel),
    affixStats(item).item_numsockets ?? 0
  );
}
// Socket quests/recipes allow two on Magic and one on Rare/Crafted.
// A socket affix can raise this limit, subject to the physical base capacity and ilvl.
export function affixSocketLimit(item: PlannerItem) {
  return Math.min(
    baseMaxSocketsForLevel(item.baseCode, item.itemLevel),
    Math.max(item.quality === "magic" ? 2 : 1, affixSockets(item))
  );
}
export function affixDefinition(affix: ItemAffix, values?: number[]) {
  return Object.fromEntries(
    affix.mods.flatMap((mod, i) => [
      [`prop${i + 1}`, mod.code],
      [`par${i + 1}`, mod.param],
      [`min${i + 1}`, mod.variable && values ? values[i] : mod.min],
      [`max${i + 1}`, mod.variable && values ? values[i] : mod.max],
    ])
  );
}
