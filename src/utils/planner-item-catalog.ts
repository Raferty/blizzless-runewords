import type { GameSaveEntry, GameSaveExporter } from "./planner-game-save";
import type { ClassId, PlannerBuild, PlannerItem } from "@/types/planner";
import {
  resolvePropertyValues,
  resolvePropertyGroups,
  propertyClasses,
  itemSkillClass,
  isClassCharm,
  normalizeClassCharm,
  propertyRange,
} from "./planner-properties";
import { socketCategory } from "./planner-sockets";
import type { RunewordTableItem } from "@/types";
import { baseItemImage, isContainerBase } from "./planner-item-art";
import { runewordTemplates } from "./planner-runewords";
import { plannerClasses, plannerSkills } from "@/shared/planner";
import { plannerCrafts } from "./planner-crafts";
import { stashSupplies } from "./planner-supplies";
import {
  canBeRare,
  affixFits,
  itemAffixes,
  affixById,
  affixDefinition,
} from "./planner-affixes";
import { itemBonusLines, skillTabDisplayNames } from "./planner-item-presentation";
import type { Lang } from "@/types/lang";

function itemRollFields(native: GameSaveExporter, item: PlannerItem) {
  const definition = resolvePropertyGroups(
    native.itemDefinition(item) ?? {},
    native.gd.propertyGroups,
    item.propertyChoices
  );
  return Array.from({ length: 12 }, (_, n) => {
    const index = n + 1;
    const property = native.gd.properties[String(definition[`prop${index}`] ?? "")];
    const range = property && propertyRange(definition, property, index);
    return range
      ? [
          {
            index,
            range,
            value:
              item.propertyValues?.[index] ??
              Number(definition[`${item.propertyRoll ? "max" : "min"}${index}`] ?? 0),
          },
        ]
      : [];
  }).flat();
}

export function itemRollState(native: GameSaveExporter, item: PlannerItem) {
  const fields = itemRollFields(native, item);
  const values = fields.map((row) => ({ ...row.range, value: row.value }));
  for (const selected of item.affixes ?? [])
    affixById.get(selected.id)?.mods.forEach((mod, index) => {
      if (mod.variable)
        values.push({ min: mod.min, max: mod.max, value: selected.values[index] });
    });
  return values.length
    ? {
        min: values.every((row) => row.value === row.min),
        max: values.every((row) => row.value === row.max),
      }
    : { min: item.propertyRoll === 0, max: item.propertyRoll === 1 };
}

// A roll preset changes inherent stats, not the socketing or base configuration.
export function applyItemRoll(
  native: GameSaveExporter,
  item: PlannerItem,
  roll: 0 | 1,
  characterClass: ClassId
) {
  item.propertyRoll = roll;
  const fields = itemRollFields(native, item);
  if (fields.length)
    item.propertyValues = Object.fromEntries(
      fields.map((row) => [row.index, roll ? row.range.max : row.range.min])
    );
  else delete item.propertyValues;
  if (item.affixes)
    item.affixes = item.affixes.map((selected) => ({
      ...selected,
      values: selected.values.map((value, index) => {
        const mod = affixById.get(selected.id)?.mods[index];
        return mod?.variable ? (roll ? mod.max : mod.min) : value;
      }),
    }));
  if (isClassCharm(item)) normalizeClassCharm(item, characterClass);
  const summary =
    item.catalogId && (item.quality === "unique" || item.quality === "set")
      ? native.catalogBonuses(
          item.catalogId,
          item.quality,
          roll,
          item.propertyValues,
          item.skillClass ?? characterClass,
          item.propertyChoices
        )
      : native.itemBonuses(item, characterClass);
  item.bonuses = summary.bonuses;
  item.classBonuses = summary.classBonuses;
}

export function assembleSocketedRuneword(
  native: GameSaveExporter,
  item: PlannerItem,
  build: PlannerBuild,
  words: RunewordTableItem[]
) {
  if (item.quality !== "normal" && item.quality !== "superior") return false;
  const inserts = item.socketedItems;
  const code = item.baseCode;
  if (!code || !inserts?.length || inserts.length !== item.sockets) return false;
  const category = socketCategory(item);
  const baseKind = category === "helm" ? "armor" : category;
  for (const word of words) {
    if (word.runes.length !== inserts.length) continue;
    const assembled: PlannerItem = {
      ...item,
      quality: "runeword",
      runewordId: word.id,
      name: word.name.en,
      baseKind,
      requiredLevel: Math.max(native.gd.items[code]?.levelreq ?? 1, word.level),
    };
    const runeOptions = native.runewordRuneOptions(assembled);
    const variant = runeOptions.findIndex(
      (codes) => codes.join(",") === inserts.join(",")
    );
    if (variant < 0) continue;
    if (variant > 0) assembled.runewordRunes = runeOptions[variant];
    if (
      !native.permitted(code, { owner: "stash", key: "recipe", item: assembled }, build)
    )
      continue;
    applyItemRoll(native, assembled, 1, build.classId);
    Object.assign(item, assembled);
    delete item.socketedItems;
    delete item.socketPropertyValues;
    delete item.socketIconIndices;
    delete item.socketJewels;
    delete item.importedStats;
    return true;
  }
  return false;
}

export const itemCategories = [
  {
    code: "pala",
    group: "shields",
    ru: "Щиты паладина",
    en: "Auric Shields",
  },
  {
    code: "head",
    group: "shields",
    ru: "Головы некроманта",
    en: "Voodoo Heads",
  },
  {
    code: "grim",
    group: "shields",
    ru: "Гримуары",
    en: "Grimoires",
  },
  { code: "shld", group: "shields", ru: "Щиты", en: "Shields" },
  { code: "axe", group: "weapons", ru: "Топоры", en: "Axes" },
  {
    code: "swor",
    group: "weapons",
    ru: "Мечи",
    en: "Swords",
  },
  { code: "knif", group: "weapons", ru: "Кинжалы", en: "Daggers" },
  {
    code: "spea",
    group: "weapons",
    ru: "Копья",
    en: "Spears",
  },
  {
    code: "pole",
    group: "weapons",
    ru: "Древковое оружие",
    en: "Polearms",
  },
  {
    code: "club",
    group: "weapons",
    ru: "Дубины",
    en: "Clubs",
  },
  {
    code: "hamm",
    group: "weapons",
    ru: "Молоты",
    en: "Hammers",
  },
  {
    code: "mace",
    group: "weapons",
    ru: "Булавы",
    en: "Maces",
  },
  {
    code: "scep",
    group: "weapons",
    ru: "Скипетры",
    en: "Scepters",
  },
  { code: "wand", group: "weapons", ru: "Жезлы", en: "Wands" },
  {
    code: "staf",
    group: "weapons",
    ru: "Посохи",
    en: "Staves",
  },
  { code: "h2h", group: "weapons", ru: "Когти", en: "Claws" },
  { code: "bow", group: "weapons", ru: "Луки", en: "Bows" },
  {
    code: "xbow",
    group: "weapons",
    ru: "Арбалеты",
    en: "Crossbows",
  },
  {
    code: "orb",
    group: "weapons",
    ru: "Сферы",
    en: "Orbs",
  },
  {
    code: "taxe",
    group: "weapons",
    ru: "Метательные топоры",
    en: "Throwing Axes",
  },
  {
    code: "tkni",
    group: "weapons",
    ru: "Метательные ножи",
    en: "Throwing Knives",
  },
  {
    code: "jave",
    group: "weapons",
    ru: "Дротики",
    en: "Javelins",
  },
  {
    code: "weap",
    group: "weapons",
    ru: "Другое оружие",
    en: "Other Weapons",
  },
  {
    code: "pelt",
    group: "armor",
    ru: "Шкуры друида",
    en: "Druid Pelts",
  },
  {
    code: "phlm",
    group: "armor",
    ru: "Шлемы варвара",
    en: "Barbarian Helms",
  },
  { code: "helm", group: "armor", ru: "Шлемы", en: "Helms" },
  { code: "tors", group: "armor", ru: "Доспехи", en: "Body Armor" },
  { code: "glov", group: "armor", ru: "Перчатки", en: "Gloves" },
  { code: "belt", group: "armor", ru: "Пояса", en: "Belts" },
  { code: "boot", group: "armor", ru: "Ботинки", en: "Boots" },
  { code: "amul", group: "other", ru: "Амулеты", en: "Amulets" },
  { code: "ring", group: "other", ru: "Кольца", en: "Rings" },
  { code: "char", group: "other", ru: "Талисманы", en: "Charms" },
  { code: "book", group: "other", ru: "Томы", en: "Tomes" },
  { code: "rpot", group: "other", ru: "Зелья омоложения", en: "Rejuvenation Potions" },
  { code: "rune", group: "other", ru: "Руны", en: "Runes" },
  { code: "gem", group: "other", ru: "Самоцветы", en: "Gems" },
  { code: "material", group: "other", ru: "Материалы рецептов", en: "Recipe Materials" },
  { code: "jewl", group: "other", ru: "Драгоценности", en: "Jewels" },
  { code: "poti", group: "other", ru: "Зелья", en: "Potions" },
  { code: "scro", group: "other", ru: "Свитки", en: "Scrolls" },
  { code: "ammo", group: "other", ru: "Боеприпасы", en: "Ammunition" },
  { code: "terrt", group: "other", ru: "Осколки Камня Мира", en: "Worldstone Shards" },
  { code: "ques", group: "other", ru: "Квестовые предметы", en: "Quest Items" },
] as const;

export interface ItemBase {
  code: string;
  name: string;
  category: string;
  kind?: PlannerItem["baseKind"];
  level: number;
  tier: "normal" | "exceptional" | "elite";
  maxSockets: number;
  height: number;
  image?: string;
}
export interface CatalogItem {
  id: string;
  name: string;
  quality: PlannerItem["quality"];
  level: number;
  bases: string[];
  catalogId?: string;
  craftId?: string;
  word?: RunewordTableItem;
  existing?: PlannerItem;
}
export type ItemContext = Omit<GameSaveEntry, "item">;
type ItemCatalog = ReturnType<typeof createItemCatalog>;
const catalogs = new WeakMap<
  GameSaveExporter,
  Map<string, { words: RunewordTableItem[]; catalog: ItemCatalog }>
>();

export function getItemCatalog(
  native: GameSaveExporter,
  build: PlannerBuild,
  context: ItemContext,
  words: RunewordTableItem[]
): ItemCatalog {
  let cache = catalogs.get(native);
  if (!cache) catalogs.set(native, (cache = new Map()));
  // Base eligibility depends on class, mercenary and paired weapons, not on
  // attributes, hero level or live stash contents. Never cache existing items.
  const key = JSON.stringify([
    context.owner,
    context.slot,
    context.height,
    context.position,
    build.classId,
    build.mercenary.type,
    ...(["mainHand", "offHand", "swapMain", "swapOff"] as const).map(
      (slot) => build.equipment[slot]?.baseCode
    ),
  ]);
  const cached = cache.get(key);
  if (
    cached &&
    cached.words.length === words.length &&
    cached.words.every((word, i) => word === words[i])
  ) {
    cache.delete(key);
    cache.set(key, cached);
    return cached.catalog;
  }
  const catalog = createItemCatalog(native, build, context, words);
  cache.delete(key);
  cache.set(key, { words: [...words], catalog });
  if (cache.size > 24) cache.delete(cache.keys().next().value!);
  return catalog;
}

export function createItemCatalog(
  native: GameSaveExporter,
  build: PlannerBuild,
  context: ItemContext,
  words: RunewordTableItem[]
) {
  const gd = native.gd;
  const bases = new Map<string, ItemBase>();
  for (const [code, item] of Object.entries(gd.items)) {
    const types = new Set<string>();
    const visit = (type?: string) => {
      if (!type || types.has(type)) return;
      types.add(type);
      visit(gd.itemTypes[type]?.equiv1);
      visit(gd.itemTypes[type]?.equiv2);
    };
    visit(item.type);
    const category =
      itemCategories.find((c) => c.code === stashSupplies[code]?.category) ??
      itemCategories.find((c) => types.has(c.code));
    if (!category) continue;
    bases.set(code, {
      code,
      name: gd.locale.strings[item.namestr] || item.name,
      category: category.code,
      kind: types.has("weap")
        ? "weapon"
        : types.has("shld")
          ? "shield"
          : types.has("armo")
            ? "armor"
            : undefined,
      level: Math.max(1, item.levelreq || 1),
      tier:
        "ultracode" in item && item.ultracode === code
          ? "elite"
          : "ubercode" in item && item.ubercode === code
            ? "exceptional"
            : "normal",
      maxSockets: native.baseMaxSockets(code),
      height: item.invheight,
      image: baseItemImage(code),
    });
  }
  const choices = (item: PlannerItem) =>
    (context.owner === "charm" ? [1, 2, 3] : [context.height])
      .flatMap((height) => native.choices({ ...context, height, item }, build))
      .filter((choice) => bases.has(choice.base));
  const empty: PlannerItem = {
    name: "",
    quality: "normal",
    bonuses: {},
    requiredLevel: 1,
    notes: "",
  };
  const availableBases = choices(empty);
  const items: CatalogItem[] = availableBases.map(({ base }) => ({
    id: `base:${base}`,
    name: bases.get(base)!.name,
    quality: "normal",
    level: bases.get(base)!.level,
    bases: [base],
  }));
  for (const quality of ["magic", "rare"] as const) {
    const seen = new Set<string>();
    for (const { base } of choices({ ...empty, quality })) {
      if (seen.has(base) || (quality === "rare" && !canBeRare(base))) continue;
      const candidate = { ...empty, quality, baseCode: base, itemLevel: 99 };
      if (!itemAffixes.some((affix) => affixFits(affix, candidate))) continue;
      seen.add(base);
      items.push({
        id: `${quality}:${base}`,
        name: bases.get(base)!.name,
        quality,
        level: bases.get(base)!.level,
        bases: [base],
      });
    }
  }
  const available = new Set(availableBases.map((row) => row.base));
  for (const craft of plannerCrafts) {
    const codes = [...new Set(craft.variants.flatMap((row) => row.bases))].filter(
      (code) => available.has(code)
    );
    if (codes.length)
      items.push({
        id: `craft:${craft.id}`,
        craftId: craft.id,
        name: craft.name.en,
        quality: "crafted",
        level: Math.max(10, Math.min(...codes.map((code) => bases.get(code)!.level))),
        bases: codes,
      });
  }
  for (const quality of ["unique", "set"] as const) {
    const definitions = quality === "unique" ? gd.uniqueItems : gd.setItems;
    for (const choice of choices({ ...empty, quality })) {
      const def = definitions[choice.value];
      const disabledSunder =
        def.disablechronicle === 1 && /^(PreCrafted|Crafted) /.test(def.index);
      if (def.enabled === 0 || def.spawnable === 0 || disabledSunder) continue;
      items.push({
        id: `${quality}:${choice.value}`,
        name: isContainerBase(choice.base)
          ? choice.label
          : gd.locale.strings[def.index] || def.index,
        quality,
        level: Math.max(1, def.lvlreq || 1),
        bases: [choice.base],
        catalogId: choice.value,
      });
    }
  }
  for (const word of words) {
    const codes = [
      ...new Set(
        runewordTemplates(word.name.en).flatMap((template) =>
          choices({
            ...empty,
            name: word.name.en,
            quality: "runeword",
            runewordId: word.id,
            baseKind: template.kind,
          }).map((c) => c.base)
        )
      ),
    ];
    if (codes.length)
      items.push({
        id: `runeword:${word.id}`,
        name: word.name.en,
        quality: "runeword",
        level: word.level,
        bases: codes,
        word,
      });
  }
  return {
    bases,
    items: items.sort((a, b) => a.name.localeCompare(b.name)),
    availableBases: new Set(availableBases.map((b) => b.base)),
  };
}

export function catalogPropertyLines(
  native: GameSaveExporter,
  item: CatalogItem,
  roll: 0 | 1,
  characterLevel = 99,
  values: PlannerItem["propertyValues"] = {},
  skillClass: ClassId = "amazon",
  choices: PlannerItem["propertyChoices"] = {}
) {
  if (!item.catalogId || (item.quality !== "unique" && item.quality !== "set")) return [];
  const definition = (
    item.quality === "unique" ? native.gd.uniqueItems : native.gd.setItems
  )[item.catalogId];
  return definition
    ? definitionPropertyLines(
        native,
        definition,
        roll,
        characterLevel,
        values,
        skillClass,
        choices
      )
    : [];
}

export function socketPropertyLines(
  native: GameSaveExporter,
  code: string,
  category: "weapon" | "helm" | "shield",
  characterLevel = 99,
  values: PlannerItem["propertyValues"] = {}
) {
  const jewel = native.socketJewelDefinition(code);
  if (jewel) return definitionPropertyLines(native, jewel, 1, characterLevel, values);
  const gem = native.gd.gems[code] as unknown as Record<string, unknown> | undefined;
  if (!gem) return [];
  const definition: Record<string, unknown> = {};
  let poisonMin = 0,
    poisonMax = 0,
    poisonLength = 0;
  for (let i = 1; i <= 3; i++) {
    const property = gem[`${category}mod${i}code`];
    if (property === "pois-min") poisonMin = Number(gem[`${category}mod${i}max`] ?? 0);
    else if (property === "pois-max")
      poisonMax = Number(gem[`${category}mod${i}max`] ?? 0);
    else if (property === "pois-len")
      poisonLength = Number(gem[`${category}mod${i}max`] ?? 0);
    else if (property === "dmg-pois") {
      poisonMin = Number(gem[`${category}mod${i}min`] ?? 0);
      poisonMax = Number(gem[`${category}mod${i}max`] ?? 0);
      poisonLength = Number(gem[`${category}mod${i}param`] ?? 0);
    } else definition[`prop${i}`] = property;
    definition[`min${i}`] = gem[`${category}mod${i}min`];
    definition[`max${i}`] = gem[`${category}mod${i}max`];
    definition[`par${i}`] = gem[`${category}mod${i}param`];
  }
  const lines = definitionPropertyLines(native, definition, 1, characterLevel);
  if (poisonLength) {
    // Gems.txt stores poison rates in 1/256 damage per frame, not total damage.
    const min = Math.round((poisonMin * poisonLength) / 256);
    const max = Math.round((poisonMax * poisonLength) / 256);
    lines.push(
      `Adds ${min === max ? min : `${min}–${max}`} Poison Damage Over ${Math.floor(poisonLength / 25)} Seconds`
    );
  }
  return lines;
}

export function socketSummaryLines(
  native: GameSaveExporter,
  codes: readonly (string | null)[],
  category: "weapon" | "helm" | "shield",
  level: number,
  values: PlannerItem["socketPropertyValues"] = {},
  socketJewels: PlannerItem["socketJewels"] = {},
  lang: Lang = "en"
) {
  const totals = new Map<
    string,
    { prop1: string; par1: number; min1: number; max1: number }
  >();
  const lines: string[] = [];
  for (const [index, code] of codes.entries()) {
    if (!code) continue;
    const custom = code === "jew" ? socketJewels[index] : undefined;
    if (custom) {
      const affixLines = (custom.affixes ?? []).flatMap((row) => {
        const affix = affixById.get(row.id);
        return affix
          ? definitionPropertyLines(native, affixDefinition(affix, row.values), 1, level)
          : [];
      });
      lines.push(...affixLines, ...itemBonusLines(custom, lang, native, level));
      continue;
    }
    const rune = native.gd.gems[code] as unknown as Record<string, unknown> | undefined;
    if (!rune?.letter) {
      lines.push(...socketPropertyLines(native, code, category, level, values[index]));
      continue;
    }
    for (let i = 1; i <= 3; i++) {
      const prefix = `${category}mod${i}`;
      const property = String(rune[prefix + "code"] ?? "");
      if (!property) continue;
      const param = Number(rune[prefix + "param"] ?? 0);
      const key = `${property}:${param}`;
      const min = Number(rune[prefix + "min"] ?? 0);
      const max = Number(rune[prefix + "max"] ?? min);
      const total = totals.get(key);
      if (!total) totals.set(key, { prop1: property, par1: param, min1: min, max1: max });
      else if (
        !["knock", "noheal", "nofreeze", "indestruct", "ignore-ac"].includes(property)
      ) {
        total.min1 += min;
        total.max1 += max;
      }
    }
  }
  return [
    ...Array.from(totals.values()).flatMap((def) =>
      definitionPropertyLines(native, def, 1, level)
    ),
    ...lines,
  ];
}

const plannerSkillById = new Map(plannerSkills.map((skill) => [skill.id, skill]));

const propertyFormatters: Record<string, (amount: number) => string> = {
  "mana-regen": (n) => (n < 0 ? `Drain Mana ${n}` : `Regenerate Mana +${n}`),
  "abs-fire%": (n) => `Fire Absorb +${n}%`,
  "abs-fire": (n) => `+${n} Fire Absorb`,
  "abs-ltng%": (n) => `Lightning Absorb +${n}%`,
  "abs-ltng": (n) => `+${n} Lightning Absorb`,
  "abs-cold%": (n) => `Cold Absorb +${n}%`,
  "abs-cold": (n) => `+${n} Cold Absorb`,
  "abs-mag%": (n) => `Magic Absorb +${n}%`,
  "abs-mag": (n) => `+${n} Magic Absorb`,
  dur: (n) => `+${n} Maximum Durability`,
  noconsume: (n) => `+${n}% Chance to not consume Quantity`,
  stack: (n) => `Increased Stack Size (+${n})`,
  howl: (n) => `Hit Causes Monster to Flee ${Math.round((n * 100) / 128)}%`,
  pierce: (n) => `${n}% Piercing Attack`,
  plusmirror: (n) => `+${n} Additional Mirrored Arrow${n === 1 ? "" : "s"}`,
};
const perLevelTooltipOverrides: Record<string, string> = {
  "abs-fire/lvl": "+# Absorbs Fire Damage (Based on Character Level)",
  "abs-cold/lvl": "+# Absorbs Cold Damage (Based on Character Level)",
  "abs-ltng/lvl": "+# Absorbs Lightning Damage (Based on Character Level)",
  "abs-pois/lvl": "+# Absorbs Poison Damage (Based on Character Level)",
  "dmg-mag/lvl": "+# to Maximum Magic Damage (Based on Character Level)",
};

export function definitionPropertyLines(
  native: GameSaveExporter,
  definition: Record<string, unknown>,
  roll: 0 | 1,
  characterLevel: number,
  values: PlannerItem["propertyValues"] = {},
  skillClass: ClassId = "amazon",
  choices: PlannerItem["propertyChoices"] = {}
) {
  definition = resolvePropertyValues(
    resolvePropertyGroups(definition, native.gd.propertyGroups, choices),
    native.gd.properties,
    values
  );
  const lines: string[] = [];
  for (let i = 1; i <= 12; i++) {
    const code = String(definition[`prop${i}`] ?? "");
    const property = native.gd.properties[code];
    if (!property) continue;
    const min = Number(definition[`min${i}`] ?? 0),
      max = Number(definition[`max${i}`] ?? min);
    const par = String(definition[`par${i}`] ?? "");
    if (code === "sock") {
      const baseCode = String(definition.code ?? definition.item ?? "");
      const raw = Number(par) || (roll ? max : min);
      const count = baseCode ? Math.min(raw, native.baseMaxSockets(baseCode)) : raw;
      lines.push(`Socketed (${count})`);
      continue;
    }
    if (code === "reanimate") {
      const monster = Object.values(native.gd.monsters).find(
        (row) => row.hcidx === Number(par)
      );
      const nameKey = String(monster?.namestr ?? "");
      const name = native.gd.locale.strings[nameKey] || nameKey;
      lines.push(`${roll ? max : min}% Reanimate As: ${name || par}`);
      continue;
    }
    if (code === "res-pois-len" && (roll ? max : min) < 0) {
      lines.push(`Poison Length Increased by ${-(roll ? max : min)}%`);
      continue;
    }
    if (code === "mana%" && (roll ? max : min) < 0) {
      lines.push(`Reduce Maximum Mana ${-(roll ? max : min)}%`);
      continue;
    }
    if (code === "red-dmg%" && (roll ? max : min) < 0) {
      lines.push(`Physical Damage Received Increased By ${-(roll ? max : min)}%`);
      continue;
    }
    const amount = roll ? max : min;
    if (code === "rep-dur" || code === "rep-quant") {
      const speed = Number(par) || amount;
      if (speed > 0) {
        const action =
          code === "rep-dur" ? "Repairs 1 Durability" : "Replenishes 1 Quantity";
        lines.push(`${action} every ${Number((100 / speed).toFixed(2))} seconds`);
      }
      continue;
    }
    const format = propertyFormatters[code];
    if (format) {
      lines.push(format(amount));
      continue;
    }
    if (code === "plusecho") {
      const count = roll ? max : min;
      lines.push(`+${count} Additional Echo${count === 1 ? "" : "es"}`);
      continue;
    }
    if (code === "Add_one") {
      const quantity = Number(par || (roll ? max : min));
      lines.push(
        (native.gd.locale.strings.Quantityadd1 || "Items inside: %d").replace(
          "%d",
          String(quantity)
        )
      );
      continue;
    }
    if (code === "dmg-pois") {
      const frames = Number(par);
      const low = Math.round((min * frames) / 256),
        high = Math.round((max * frames) / 256);
      lines.push(
        `Adds ${low === high ? low : `${low}–${high}`} Poison Damage Over ${frames / 25} Seconds`
      );
      continue;
    }
    if (property.func1 === 36) {
      const index = Math.max(min, Math.min(max, propertyClasses.indexOf(skillClass)));
      lines.push(`+${property.val1} to ${plannerClasses[index].name.en} Skill Levels`);
      continue;
    }
    if (!property.tooltip) {
      if (code === "state") {
        const appearance: Record<string, string> = {
          fullsetgeneric: "Display Aura",
          monsterset: "Transforms into a Vampire",
        };
        if (appearance[par]) lines.push(appearance[par]);
      } else if (code === "cold-len")
        lines.push(`Cold Duration: ${(roll ? max : min) / 25} seconds`);
      continue;
    }
    let text = perLevelTooltipOverrides[code] ?? String(property.tooltip);
    text = text.replace(/ {2,}/g, " ");
    if (text.includes("#-#")) text = text.replace("#-#", `${min}–${max}`);
    if (code.endsWith("-skill"))
      text = text.replace("#", String(min)).replace("#", String(max));
    if (code === "charged") {
      const required = Number(native.gd.skills[par]?.reqlevel ?? 0);
      const level =
        min < 0 && max < 0
          ? Math.max(
              1,
              Math.floor(
                (99 - required) / Math.max(1, Math.floor((99 - required) / -max))
              )
            )
          : max;
      const charges = min < 0 && max < 0 ? Math.floor((-min * level) / 8) - min : min;
      text = text.replace("#", String(level)).replace(/#/g, String(charges));
    }
    const stat = native.gd.itemStatCost[String(property.stat1)] as
      { opbase?: string; opparam?: number } | undefined;
    const value =
      code.endsWith("/lvl") && stat?.opbase === "level" && stat.opparam !== undefined
        ? Math.floor((Number(par) * characterLevel) / 2 ** stat.opparam)
        : roll
          ? max
          : min;
    // Tooltip templates can include a sign even when the stored roll is
    // already negative (e.g. pois-dur: "-#%", value -50). Render one sign
    // without changing the signed value used by the editor or game export.
    text = text.replace(/([+-]?)#/g, (_, sign: string) =>
      value < 0 ? String(value) : `${sign}${value}`
    );
    const skill = native.gd.skills[par];
    const tabId = Number(par);
    const tree = plannerClasses[Math.floor(tabId / 3)]?.trees[tabId % 3];
    text = text.replace(
      /\[Class Skill Tab\] Skills/g,
      skillTabDisplayNames[tabId]?.en ?? tree?.en ?? "Skill Tree"
    );
    text = text.replace(
      /\[Skill\]/g,
      plannerSkillById.get(Number(par))?.name.en ||
        (skill ? native.gd.locale.strings[`skillname${par}`] || skill.skill : par)
    );
    const classIndex = ["ama", "sor", "nec", "pal", "bar", "dru", "ass", "war"].indexOf(
      String(skill?.charclass ?? "")
    );
    text = text.replace(
      /\(\[Class\] only\)/gi,
      `(${plannerClasses[classIndex]?.name.en ?? "Class"} Only)`
    );
    text = text.replace(/\[Class\]/g, plannerClasses[classIndex]?.name.en ?? "Class");
    text = text.replace(
      /\[Day\/Dusk\/Night\/Dawn\]/g,
      ["Day", "Dusk", "Night", "Dawn"][Number(par)] ?? "Day / Dusk / Night / Dawn"
    );
    text = text.replace(/\[([^\]]+)\]/g, "$1");
    lines.push(text);
  }
  return lines;
}

export function itemPropertyLines(
  native: GameSaveExporter,
  item: PlannerItem,
  level: number,
  fallback: ClassId
) {
  const definition = native.itemDefinition(item);
  if (!definition) return [];
  const lines = definitionPropertyLines(
    native,
    definition,
    item.propertyRoll ?? 1,
    level,
    item.propertyValues,
    itemSkillClass(item, fallback),
    item.propertyChoices
  );
  lines.push(
    ...socketSummaryLines(native, native.itemRunes(item), socketCategory(item), level)
  );
  return lines;
}

export interface ConditionalSetBonus {
  count: number;
  requires?: string;
  lines: string[];
}
export interface CatalogSetBonuses {
  name: string;
  size: number;
  item: ConditionalSetBonus[];
  partial: ConditionalSetBonus[];
  full: string[];
}

export function catalogSetBonuses(
  native: GameSaveExporter,
  catalogId: string,
  roll: 0 | 1,
  characterLevel = 99
): CatalogSetBonuses | undefined {
  const definition = native.gd.setItems[catalogId];
  if (!definition) return;
  const set = native.gd.sets[definition.set];
  if (!set) return;
  const members = Object.values(native.gd.setItems)
    .filter((entry) => entry.set === definition.set)
    .sort((a, b) => Number(a.id) - Number(b.id));
  const otherMembers = members.filter((entry) => entry.id !== definition.id);
  const lines = (
    source: Record<string, unknown>,
    fields: [code: string, min: string, max: string, parameter: string][]
  ) =>
    definitionPropertyLines(
      native,
      Object.fromEntries(
        fields.flatMap(([code, min, max, parameter], index) => [
          [`prop${index + 1}`, source[code]],
          [`min${index + 1}`, source[min]],
          [`max${index + 1}`, source[max]],
          [`par${index + 1}`, source[parameter]],
        ])
      ),
      roll,
      characterLevel
    );
  const item: ConditionalSetBonus[] = [];
  for (let i = 1; i <= 5; i++) {
    const properties = lines(
      definition,
      ["a", "b"].map((suffix) => [
        `aprop${i}${suffix}`,
        `amin${i}${suffix}`,
        `amax${i}${suffix}`,
        `apar${i}${suffix}`,
      ])
    );
    if (!properties.length) continue;
    // addfunc=1 requires a specific companion item (Civerb's Ward), not a count.
    const companion = definition.addfunc === 1 ? otherMembers[i - 1] : undefined;
    item.push({
      count: definition.addfunc === 1 ? 2 : i + 1,
      ...(companion
        ? { requires: native.gd.locale.strings[companion.index] || companion.index }
        : {}),
      lines: properties,
    });
  }
  const partial: ConditionalSetBonus[] = [];
  for (let count = 2; count <= 6; count++) {
    const properties = lines(
      set,
      ["a", "b"].map((suffix) => [
        `pcode${count}${suffix}`,
        `pmin${count}${suffix}`,
        `pmax${count}${suffix}`,
        `pparam${count}${suffix}`,
      ])
    );
    if (properties.length) partial.push({ count, lines: properties });
  }
  return {
    name: native.gd.locale.strings[set.name] || set.name,
    size: members.length,
    item,
    partial,
    full: lines(
      set,
      Array.from({ length: 8 }, (_, i) => [
        `fcode${i + 1}`,
        `fmin${i + 1}`,
        `fmax${i + 1}`,
        `fparam${i + 1}`,
      ])
    ),
  };
}
