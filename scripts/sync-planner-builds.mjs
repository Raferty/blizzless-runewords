import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "vite";

const SOURCE_BASE = "https://retro-pc.github.io/d2-planner-web/assets/game";
const CLASS_MAP = [
  ["ama", "amazon"],
  ["sor", "sorceress"],
  ["nec", "necromancer"],
  ["pal", "paladin"],
  ["bar", "barbarian"],
  ["dru", "druid"],
  ["ass", "assassin"],
  ["war", "warlock"],
];
const SLOT_MAP = {
  head: "head",
  neck: "amulet",
  tors: "armor",
  rarm: "mainHand",
  larm: "offHand",
  glov: "gloves",
  lrin: "ringLeft",
  rrin: "ringRight",
  belt: "belt",
  feet: "boots",
  rarm2: "swapMain",
  larm2: "swapOff",
};
const QUALITY_MAP = {
  1: "normal",
  2: "superior",
  3: "magic",
  4: "rare",
  5: "set",
  6: "unique",
  7: "runeword",
  8: "crafted",
};
const STAT_BONUSES = {
  strength: "strength",
  dexterity: "dexterity",
  vitality: "vitality",
  energy: "energy",
  maxhp: "life",
  maxmana: "mana",
  fireresist: "fireResist",
  coldresist: "coldResist",
  lightresist: "lightningResist",
  poisonresist: "poisonResist",
  item_allskills: "allSkills",
  item_fastercastrate: "fcr",
  item_fastergethitrate: "fhr",
  item_fasterattackrate: "ias",
  item_fastermovevelocity: "frw",
  item_magicbonus: "magicFind",
};
const PROJECTED_STATS = new Set(Object.values(STAT_BONUSES));
const CLASSES = CLASS_MAP.map(([, id]) => id);
const DIFFICULTY_MAP = ["normal", "nightmare", "hell"];

const normalize = (s) =>
  String(s)
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[^a-zа-я0-9]/g, "");

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch ${url}: HTTP ${response.status}`);
  return response.json();
}

function buildRowMatcher(ourTable) {
  const exactSig = (r) =>
    [
      r.name,
      r.group,
      r.mod1code,
      r.mod1param,
      r.mod1min,
      r.mod1max,
      r.mod2code,
      r.mod2param,
      r.mod2min,
      r.mod2max,
      r.mod3code,
      r.mod3param,
      r.mod3min,
      r.mod3max,
      r.itype1,
      r.itype2,
      r.itype3,
    ]
      .map((v) => v ?? "")
      .join("|");
  const looseSig = (r) =>
    [
      r.name,
      r.mod1code,
      r.mod1param,
      r.mod1min,
      r.mod1max,
      r.mod2code,
      r.mod2min,
      r.mod2max,
    ]
      .map((v) => v ?? "")
      .join("|");
  const exactMap = new Map();
  const looseMap = new Map();
  for (const [id, row] of Object.entries(ourTable)) {
    const e = exactSig(row);
    if (!exactMap.has(e)) exactMap.set(e, id);
    const l = looseSig(row);
    if (!looseMap.has(l)) looseMap.set(l, id);
  }
  return (srcRow) => {
    if (!srcRow) return undefined;
    return exactMap.get(exactSig(srcRow)) ?? looseMap.get(looseSig(srcRow));
  };
}

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});

try {
  const planner = await server.ssrLoadModule("/src/utils/planner.ts");
  const shared = await server.ssrLoadModule("/src/shared/planner.ts");
  const native = await server.ssrLoadModule("/src/utils/planner-game-save.ts");
  const affixesMod = await server.ssrLoadModule("/src/utils/planner-affixes.ts");
  const importedAffixesMod = await server.ssrLoadModule(
    "/src/utils/planner-imported-affixes.ts"
  );
  const socketsMod = await server.ssrLoadModule("/src/utils/planner-sockets.ts");
  const propsMod = await server.ssrLoadModule("/src/utils/planner-properties.ts");
  const baseSkillsMod = await server.ssrLoadModule("/src/utils/planner-base-skills.ts");
  const itemArtMod = await server.ssrLoadModule("/src/utils/planner-item-art.ts");
  const rwRecipesMod = await server.ssrLoadModule(
    "/src/utils/planner-runeword-recipes.ts"
  );
  const rwNamesMod = await server.ssrLoadModule("/src/utils/runeword.ts");
  const etherealMod = await server.ssrLoadModule("/src/utils/planner-ethereal.ts");
  const uniqueSocketsMod = await server.ssrLoadModule(
    "/src/utils/planner-unique-sockets.ts"
  );
  const craftsMod = await server.ssrLoadModule("/src/utils/planner-crafts.ts");
  const damageMod = await server.ssrLoadModule("/src/utils/planner-damage.ts");

  const ourData = JSON.parse(
    await readFile("public/data/planner-save/data.json", "utf8")
  );
  const ourStrings = JSON.parse(
    await readFile("public/data/planner-save/strings.json", "utf8")
  );
  const codec = native.createGameSaveExporter(ourData, ourStrings);
  const gd = codec.gd;

  const filterTable = (table, allowed) =>
    Object.fromEntries(Object.entries(table).filter(([id]) => allowed.has(id)));
  const matchMp = buildRowMatcher(filterTable(ourData.magicPrefix, affixesMod.affixById));
  const matchMs = buildRowMatcher(filterTable(ourData.magicSuffix, affixesMod.affixById));
  const matchAm = buildRowMatcher(ourData.autoMagic);

  const [srcBlizz, srcD2r, ...classFiles] = await Promise.all([
    fetchJson(`${SOURCE_BASE}/blizzless/data.json`),
    fetchJson(`${SOURCE_BASE}/data.json`),
    ...CLASS_MAP.map(([short]) => fetchJson(`${SOURCE_BASE}/builds/${short}.json`)),
  ]);

  function typesOf(code) {
    const result = new Set();
    const visit = (type) => {
      if (!type || result.has(type)) return;
      result.add(type);
      visit(gd.itemTypes[type]?.equiv1);
      visit(gd.itemTypes[type]?.equiv2);
    };
    visit(gd.items[code]?.type);
    return result;
  }

  function resolveUniqueId(srcData, id) {
    if (!id) return undefined;
    const srcDef = srcData.uniqueItems?.[id];
    const ourDirect = ourData.uniqueItems?.[id];
    if (
      ourDirect &&
      srcDef &&
      ourDirect.index === srcDef.index &&
      ourDirect.code === srcDef.code
    )
      return id;
    if (!srcDef) return ourDirect ? id : undefined;
    const found = Object.entries(ourData.uniqueItems).find(
      ([, def]) => def.index === srcDef.index && def.code === srcDef.code
    );
    return found?.[0];
  }

  function resolveSetId(srcData, id) {
    if (!id) return undefined;
    const srcDef = srcData.setItems?.[id];
    const ourDirect = ourData.setItems?.[id];
    if (
      ourDirect &&
      srcDef &&
      ourDirect.index === srcDef.index &&
      ourDirect.item === srcDef.item
    )
      return id;
    if (!srcDef) return ourDirect ? id : undefined;
    return Object.entries(ourData.setItems).find(
      ([, def]) => def.index === srcDef.index && def.item === srcDef.item
    )?.[0];
  }

  function resolveRuneword(uniqueKey, baseKind) {
    const nativeRw = gd.runes[uniqueKey];
    if (!nativeRw) return undefined;
    const rwName = nativeRw.name;
    const candidates = rwRecipesMod.plannerRunewords.filter((rw) =>
      rwNamesMod.runewordNames(rw).some((n) => normalize(n) === normalize(rwName))
    );
    if (candidates.length <= 1) return candidates[0];
    return (
      candidates.find((rw) => {
        const entry = {
          key: "sync",
          owner: "stash",
          item: {
            name: rw.name.en,
            quality: "runeword",
            runewordId: rw.id,
            baseKind,
            requiredLevel: 1,
            notes: "",
            bonuses: {},
          },
        };
        return codec.itemDefinition(entry.item) === nativeRw;
      }) ?? candidates[0]
    );
  }

  function matchMagicSocketJewel(childStats) {
    const actual = Object.fromEntries(
      Object.entries(childStats || {}).filter(([, value]) => value !== 0)
    );
    return Object.entries(socketsMod.magicSocketJewels).find(([, preset]) => {
      const expected = codec.propertyStats(preset.definition, "jew", 1);
      return (
        Object.keys(actual).length === Object.keys(expected).length &&
        Object.entries(expected).every(([stat, value]) => actual[stat] === value)
      );
    })?.[0];
  }

  function resolveMercType(mercKey) {
    if (!mercKey) return "none";
    const rows = gd.hireling[mercKey];
    if (!Array.isArray(rows)) return "none";
    for (const merc of shared.mercenaries) {
      if (!merc.skillId) continue;
      const skill = gd.skills[String(merc.skillId)]?.skill;
      const matched = rows.some((row) => {
        if (Number(row.act) !== merc.act) return false;
        if (
          !skill ||
          !Object.entries(row).some(([k, v]) => /^skill\d+$/.test(k) && v === skill)
        )
          return false;
        if (merc.value.startsWith("barbarian-frenzy"))
          return (
            Number(row.class) === (merc.value === "barbarian-frenzy-axes" ? 953 : 560)
          );
        return true;
      });
      if (matched) return merc.value;
    }
    return "desert-might";
  }

  function convertItem(raw, allItems, srcData, classId) {
    const baseCode = raw.base;
    const base = gd.items[baseCode];
    if (!base) throw new Error(`Unknown base code: ${baseCode}`);
    const itemQuality = QUALITY_MAP[raw.quality] ?? "normal";
    const baseTypes = typesOf(baseCode);
    const baseKind = baseTypes.has("weap")
      ? "weapon"
      : baseTypes.has("shld")
        ? "shield"
        : "armor";
    const rawStats = {};
    for (const [stat, val] of Object.entries(raw.stats || {})) {
      // d2-planner-web encodes proc stats as #skillId#chance: level, whereas
      // d2r-saver / planner uses #skillId#level: chance.
      const proc =
        /^(item_skillon(?:hit|gethit|attack|kill|death|levelup))#(\d+)#(\d+)$/.exec(stat);
      if (proc && typeof val === "number") {
        rawStats[`${proc[1]}#${proc[2]}#${val}`] = Number(proc[3]);
      } else {
        rawStats[stat] = val;
      }
    }
    const ilvl = Math.max(1, Math.min(99, raw.ilvl || 99));

    // Base modifiers: superiorMod and automod
    const baseItemStub = {
      quality: itemQuality,
      baseCode,
      itemLevel: ilvl,
    };
    let superiorMod;
    if (raw.superior) {
      const [qmId, vals] = Object.entries(raw.superior)[0] || [];
      if (qmId) {
        const option = codec
          .baseModifierOptions(baseItemStub, "superiorMod")
          .find((row) => row.id === qmId);
        if (option) {
          const values = option.ranges.map((range, i) => {
            if (range.min === range.max) return range.max;
            const v = vals?.[i] ?? vals?.[0] ?? range.max;
            return Math.max(range.min, Math.min(range.max, v));
          });
          superiorMod = { id: qmId, values };
        }
      }
    }

    let automod;
    let baseSkillTab;
    if (raw.auto) {
      for (const [srcAmId, vals] of Object.entries(raw.auto)) {
        const srcRow = srcData.autoMagic?.[srcAmId];
        const ourAmId = matchAm(srcRow);
        const ourRow = ourAmId ? ourData.autoMagic?.[ourAmId] : undefined;
        if (ourRow?.mod1code === "skilltab") {
          const tab = Number(ourRow.mod1param);
          const value = Number(vals?.[0] ?? ourRow.mod1max ?? 1);
          baseSkillTab = { tab, value };
          continue;
        }
        if (ourAmId) {
          const option = codec
            .baseModifierOptions(baseItemStub, "automod")
            .find((row) => row.id === ourAmId);
          if (option) {
            const values = option.ranges.map((range, i) => {
              if (range.min === range.max) return range.max;
              const v = vals?.[i] ?? vals?.[0] ?? range.max;
              return Math.max(range.min, Math.min(range.max, v));
            });
            automod = { id: ourAmId, values };
          }
        }
      }
    }

    // Subtract base modifier stats from rawStats (matching importCharacter behavior)
    const modStats = codec.baseModifierStats({
      ...baseItemStub,
      ...(automod ? { automod } : {}),
      ...(superiorMod ? { superiorMod } : {}),
    });
    for (const [k, v] of Object.entries(modStats)) {
      if (rawStats[k] !== undefined) rawStats[k] -= v;
    }

    // Staffmods
    let baseSkills;
    if (raw.staff) {
      const skills = {};
      for (const [k, vals] of Object.entries(raw.staff)) {
        const m = /^staff(\d+)$/.exec(k);
        if (!m) continue;
        const val = Number(vals?.[0] ?? 1);
        if (val >= 1 && val <= 3) skills[m[1]] = val;
      }
      if (Object.keys(skills).length) baseSkills = skills;
    }

    // Catalog / runeword identity
    const catalogId =
      itemQuality === "unique"
        ? resolveUniqueId(srcData, raw.unique)
        : itemQuality === "set"
          ? resolveSetId(srcData, raw.unique)
          : undefined;
    const runeword =
      itemQuality === "runeword" ? resolveRuneword(raw.unique, baseKind) : undefined;
    const nativeRuneword =
      itemQuality === "runeword" ? gd.runes[raw.unique ?? ""] : undefined;

    // Socketed children
    const childIds = Array.isArray(raw.socketedItems) ? raw.socketedItems : [];
    const runeCodes =
      itemQuality === "runeword"
        ? childIds.map((cid) => allItems[cid]?.base).filter(Boolean)
        : [];
    const socketJewels = {};
    const socketIconIndices = {};
    const socketPropertyValues = {};
    let socketedItems;

    if (itemQuality !== "runeword" && childIds.length) {
      socketedItems = childIds.map((cid, index) => {
        const child = allItems[cid];
        if (!child) return null;
        if (child.quality === 6 && child.unique) {
          const uid = resolveUniqueId(srcData, child.unique);
          if (uid) {
            const insert = socketsMod.socketInsertByCode.get(uid);
            const def = gd.uniqueItems[uid];
            if (insert?.ranges && def) {
              const rolls = {};
              for (const [propIdx, range] of Object.entries(insert.ranges)) {
                const stat = gd.properties[String(def[`prop${propIdx}`])]?.stat1;
                const val = stat ? child.stats?.[stat] : undefined;
                if (
                  typeof val === "number" &&
                  Number.isInteger(val) &&
                  val >= range.min &&
                  val <= range.max
                )
                  rolls[propIdx] = val;
              }
              if (Object.keys(rolls).length) socketPropertyValues[index] = rolls;
            }
            return uid;
          }
        }
        if (child.base === "jew") {
          const preset = matchMagicSocketJewel(child.stats);
          if (preset) {
            if (child.iconIndex !== undefined) socketIconIndices[index] = child.iconIndex;
            return preset;
          }
          if (child.quality === 3 || child.quality === 4) {
            socketJewels[index] = convertItem(child, allItems, srcData, classId);
            return "jew";
          }
        }
        return socketsMod.socketInsertByCode.has(child.base) ? child.base : null;
      });
    }

    // Affix IDs (mapped from source data.json to our data.json)
    const mappedAffixEntries = Object.entries(raw.mods || {}).flatMap(([id, vals]) => {
      const isPrefix = id.startsWith("mp");
      const srcRow = (isPrefix ? srcData.magicPrefix : srcData.magicSuffix)?.[id];
      const ourId = isPrefix ? matchMp(srcRow) : matchMs(srcRow);
      return ourId ? [[ourId, Array.isArray(vals) ? vals : []]] : [];
    });

    // Item name
    const baseName = gd.locale.strings[base.namestr] || base.name || baseCode;
    let itemName = baseName;
    if (catalogId) {
      const def = (itemQuality === "set" ? gd.setItems : gd.uniqueItems)[catalogId];
      itemName = gd.locale.strings[def.index] || def.index;
    } else if (itemQuality === "runeword") {
      itemName = runeword?.name.en || nativeRuneword?.name || baseName;
    } else if ((itemQuality === "rare" || itemQuality === "crafted") && raw.name) {
      itemName = raw.name;
    } else if (itemQuality === "magic" && mappedAffixEntries.length) {
      const prefId = mappedAffixEntries.find(([id]) => id.startsWith("mp"))?.[0];
      const suffId = mappedAffixEntries.find(([id]) => id.startsWith("ms"))?.[0];
      const prefKey = prefId ? ourData.magicPrefix[prefId]?.name : undefined;
      const suffKey = suffId ? ourData.magicSuffix[suffId]?.name : undefined;
      const pref = prefKey ? gd.locale.strings[prefKey] || prefKey : "";
      const suff = suffKey ? gd.locale.strings[suffKey] || suffKey : "";
      itemName = [pref, baseName, suff].filter(Boolean).join(" ");
    }

    // Projected bonuses & classBonuses
    const bonuses = {};
    for (const [stat, key] of Object.entries(STAT_BONUSES)) {
      const val = rawStats[stat];
      if (typeof val === "number" && val !== 0) bonuses[key] = val;
    }
    const classBonuses = Object.fromEntries(
      CLASSES.flatMap((id, index) => {
        const val = rawStats[`item_addclassskills#${index}`];
        return val ? [[id, val]] : [];
      })
    );

    const sockets = raw.sockets || 0;
    const item = {
      name: itemName,
      quality: itemQuality === "superior" && !superiorMod ? "normal" : itemQuality,
      ...(automod ? { automod } : {}),
      ...(superiorMod ? { superiorMod } : {}),
      ...(baseSkills ? { baseSkills } : {}),
      ...(baseSkillTab ? { baseSkillTab } : {}),
      requiredLevel: Math.max(1, base.levelreq || 1),
      notes: "",
      bonuses,
      ...(Object.keys(classBonuses).length ? { classBonuses } : {}),
      ...(catalogId ? { catalogId } : {}),
      ...(runeword?.id ? { runewordId: runeword.id } : {}),
      ...(itemQuality === "runeword"
        ? {
            baseKind,
            ...(runeCodes.some((c) => /^\d{2}r$/.test(c))
              ? { runewordRunes: runeCodes }
              : {}),
          }
        : {}),
      baseCode,
      itemLevel: ilvl,
      ...(raw.iconIndex !== undefined ? { iconIndex: raw.iconIndex } : {}),
      ...(sockets ? { sockets } : {}),
      ...(socketedItems?.length
        ? {
            socketedItems,
            ...(Object.keys(socketJewels).length ? { socketJewels } : {}),
            ...(Object.keys(socketPropertyValues).length ? { socketPropertyValues } : {}),
            ...(Object.keys(socketIconIndices).length ? { socketIconIndices } : {}),
          }
        : {}),
      ...(raw.ethereal ? { ethereal: true } : {}),
      ...(base.stackable &&
      raw.quantity !== undefined &&
      !(itemArtMod.isTome(baseCode) && itemQuality !== "normal")
        ? {
            quantity: Math.max(
              0,
              Math.min(itemArtMod.isTome(baseCode) ? 20 : 511, raw.quantity)
            ),
          }
        : {}),
    };

    // Strip impossible ethereal flag on inherently indestructible uniques
    if (etherealMod.invalidItemEthereal(item)) {
      delete item.ethereal;
    }

    // Clamp unique sockets if out of valid Blizzless socket range
    if (uniqueSocketsMod.invalidUniqueSockets(item)) {
      const range = uniqueSocketsMod.uniqueSocketRange(item);
      if (range) {
        item.sockets = Math.max(range.min, Math.min(range.max, item.sockets ?? 0));
        if (item.socketedItems && item.socketedItems.length > item.sockets) {
          item.socketedItems = item.socketedItems.slice(0, item.sockets);
        }
      }
    }

    // Runewords: decode propertyValues and add socketed rune bonuses (matching importCharacter)
    if (itemQuality === "runeword") {
      const def = codec.itemDefinition(item);
      if (def) {
        const values = {};
        for (let i = 1; i <= 7; i++) {
          const prop = gd.properties[String(def[`prop${i}`])];
          const range = prop && propsMod.propertyRange(def, prop, i);
          const val = raw.uniqueValues?.[i - 1];
          if (
            range &&
            val !== undefined &&
            Number.isInteger(val) &&
            val >= range.min &&
            val <= range.max
          ) {
            values[i] = val;
          }
        }
        if (Object.keys(values).length) item.propertyValues = values;
      }
      const category =
        baseKind === "weapon" ? "weapon" : baseKind === "shield" ? "shield" : "helm";
      const rwRuneCodes =
        runeCodes.length > 0
          ? runeCodes
          : (runeword?.runes ?? []).map((r) => `r${String(r).padStart(2, "0")}`);
      for (const code of rwRuneCodes) {
        const insert = socketsMod.socketInsertByCode.get(code);
        const eff = insert?.effects[category];
        if (!eff) continue;
        for (const [k, v] of Object.entries(eff.bonuses)) {
          if (v) item.bonuses[k] = (item.bonuses[k] ?? 0) + v;
        }
        for (const [cid, v] of Object.entries(eff.classBonuses)) {
          if (v) {
            item.classBonuses ??= {};
            item.classBonuses[cid] = (item.classBonuses[cid] ?? 0) + v;
          }
        }
      }
    }

    // Unique / Set propertyValues & class charm skillClass
    if (catalogId) {
      const def = (itemQuality === "set" ? gd.setItems : gd.uniqueItems)[catalogId];
      if (propsMod.isClassCharm(item)) {
        const skillIdx = CLASSES.findIndex(
          (_, idx) => (rawStats[`item_addclassskills#${idx}`] ?? 0) > 0
        );
        item.skillClass = skillIdx >= 0 ? CLASSES[skillIdx] : classId;
        propsMod.normalizeClassCharm(item, classId);
      }
      if (
        itemQuality === "unique" &&
        itemArtMod.isContainerBase(baseCode) &&
        def.prop1 === "Add_one"
      ) {
        item.containerQuantity = rawStats.Add_one ?? 0;
      }
      const values = {};
      for (let i = 1; i <= 12; i++) {
        const prop = gd.properties[String(def[`prop${i}`])];
        const range = prop && propsMod.propertyRange(def, prop, i);
        const val =
          def[`prop${i}`] === "oskill"
            ? rawStats[`item_nonclassskill#${def[`par${i}`]}`]
            : raw.uniqueValues?.[i - 1];
        if (
          range &&
          val !== undefined &&
          Number.isInteger(val) &&
          val >= range.min &&
          val <= range.max
        ) {
          values[i] = val;
        }
      }
      if (Object.keys(values).length) item.propertyValues = values;
    }

    // Magic affixes
    if (itemQuality === "magic" && mappedAffixEntries.length) {
      const ids = mappedAffixEntries.map(([id]) => id);
      const restored = affixesMod.restoreMagicAffixes(item, ids, rawStats);
      if (restored.length) {
        item.affixes = restored;
        item.name = affixesMod.magicItemName(item, baseName);
        for (const stat of Object.keys(affixesMod.affixStats(item))) {
          const key = STAT_BONUSES[stat];
          if (key) delete item.bonuses[key];
          const classIdx = /^item_addclassskills#(\d+)$/.exec(stat)?.[1];
          if (classIdx && item.classBonuses)
            delete item.classBonuses[CLASSES[Number(classIdx)]];
        }
      }
    }

    // Build importedStats for non-projected stats (and restore rare/crafted affixes)
    const extra = Object.fromEntries(
      Object.entries(rawStats).filter(
        ([stat, val]) =>
          val &&
          !PROJECTED_STATS.has(stat) &&
          !/^item_addclassskills#\d+$/.test(stat) &&
          stat !== "item_numsockets" &&
          stat !== "item_ethereal"
      )
    );
    for (const [k, v] of Object.entries(baseSkillsMod.baseSkillStats(item))) {
      if (extra[k] !== undefined) extra[k] -= v;
    }
    if (itemQuality === "magic" && item.affixes?.length) {
      for (const [k, v] of Object.entries(affixesMod.affixStats(item))) {
        if (extra[k] !== undefined) extra[k] -= v;
      }
    }
    const cleanExtra = Object.fromEntries(
      Object.entries(extra).filter(([, v]) => Number.isInteger(v) && v !== 0)
    );
    const rareCraftAffixIds =
      itemQuality === "rare" || itemQuality === "crafted"
        ? mappedAffixEntries.map(([id]) => id)
        : [];

    if (Object.keys(cleanExtra).length || rareCraftAffixIds.length) {
      item.importedStats = {
        ...(rareCraftAffixIds.length ? { affixIds: rareCraftAffixIds } : {}),
        signature: propsMod.nativeStatsSignature(item),
        values: cleanExtra,
      };
      importedAffixesMod.restoreImportedAffixes(item, {
        gd,
        propertyStats: codec.propertyStats,
      });
    }

    // Validate baseSkills against planner's baseSkillProfile (drop any invalid ones)
    if (item.baseSkills) {
      try {
        baseSkillsMod.parseBaseSkills(item.baseSkills, item);
      } catch {
        delete item.baseSkills;
      }
    }
    if (item.baseSkillTab) {
      try {
        baseSkillsMod.parseBaseSkillTab(item.baseSkillTab, item);
      } catch {
        delete item.baseSkillTab;
      }
    }

    // Ensure sockets don't exceed editable quality limit
    if (affixesMod.editableQuality(item.quality) && item.sockets) {
      let limit = affixesMod.affixSocketLimit(item);
      if (item.sockets > limit && item.quality === "magic") {
        // Magic 3-4os items (e.g. Jeweler's Tiara of Speed) need the socket prefix
        const socketPrefix = affixesMod.itemAffixes.find(
          (a) =>
            a.kind === "prefix" &&
            affixesMod.canAddAffix(a, item) &&
            a.mods.some((m) => (m.high.item_numsockets ?? 0) >= item.sockets)
        );
        if (socketPrefix) {
          item.affixes = [
            ...(item.affixes ?? []),
            {
              id: socketPrefix.id,
              values: socketPrefix.mods.map((m) => (m.variable ? item.sockets : 0)),
            },
          ];
          item.name = affixesMod.magicItemName(item, baseName);
          if (item.importedStats) {
            item.importedStats.signature = propsMod.nativeStatsSignature(item);
          }
          limit = affixesMod.affixSocketLimit(item);
        }
      }
      if (item.sockets > limit) {
        item.sockets = limit;
        if (item.socketedItems && item.socketedItems.length > limit) {
          item.socketedItems = item.socketedItems.slice(0, limit);
          for (const mapKey of [
            "socketJewels",
            "socketPropertyValues",
            "socketIconIndices",
          ]) {
            if (!item[mapKey]) continue;
            for (const idx of Object.keys(item[mapKey])) {
              if (Number(idx) >= limit) delete item[mapKey][idx];
            }
            if (!Object.keys(item[mapKey]).length) delete item[mapKey];
          }
        }
      }
    }

    return item;
  }

  function convertBuild(rawBuild, classId) {
    const srcData = rawBuild.version === "blizzless" ? srcBlizz : srcD2r;
    const st = rawBuild.state;
    const build = planner.createBuild(classId);
    build.name = rawBuild.value || st.name || rawBuild.id;
    build.author = rawBuild.author || "";
    build.level = Math.max(1, Math.min(99, st.level || 99));
    build.difficulty = DIFFICULTY_MAP[st.difficulty] ?? "hell";
    build.weaponSet = st.weaponSet === 1 ? 1 : 0;
    build.hardcore = false;
    build.charms = [];
    build.stash = [];

    // Quests
    for (const [idx, diff] of DIFFICULTY_MAP.entries()) {
      const q = st.quests?.[idx];
      if (!q) continue;
      build.quests[diff] = {
        den: !!q.denofevil,
        radament: !!q.radamentslair,
        izual: !!q.thefallenangel,
        lamEsen: !!q.lamessenstome,
        anya: !!q.prisonofice,
        goldenBird: !!q.thegoldenbird,
      };
    }

    // Skills
    const rawSkills = {};
    for (const [idStr, pts] of Object.entries(st.skills || {})) {
      const id = Number(idStr);
      const skill = shared.plannerSkills.find(
        (s) => s.id === id && s.classId === classId
      );
      if (skill && pts > 0) rawSkills[id] = Math.min(skill.maxPoints, pts);
    }
    // Ensure prerequisites are satisfied. If adding prerequisites at lvl 99 would
    // exceed the budget, drop orphaned 1-point skills from older patch trees (e.g. Druid 241).
    const missingPrereqs = (id, visited = new Set()) => {
      if (visited.has(id)) return [];
      visited.add(id);
      const skill = shared.plannerSkills.find((s) => s.id === id);
      if (!skill) return [];
      const needed = [];
      for (const reqId of skill.requires) {
        if (!rawSkills[reqId]) {
          needed.push(...missingPrereqs(reqId, visited), reqId);
        }
      }
      return [...new Set(needed)];
    };
    const skillSum = () => Object.values(rawSkills).reduce((a, b) => a + b, 0);
    const maxPossibleBudget = 98 + 12; // lvl 99 + all skill quests
    for (const skill of shared.plannerSkills) {
      if (skill.classId !== classId || !rawSkills[skill.id]) continue;
      const needed = missingPrereqs(skill.id);
      if (!needed.length) continue;
      const hasDependents = shared.plannerSkills.some(
        (s) => s.classId === classId && rawSkills[s.id] && s.requires.includes(skill.id)
      );
      if (
        rawSkills[skill.id] === 1 &&
        !hasDependents &&
        skillSum() + needed.length > maxPossibleBudget
      ) {
        delete rawSkills[skill.id];
      } else {
        for (const reqId of needed) rawSkills[reqId] = 1;
      }
    }
    build.skills = rawSkills;

    // Cover small quest skill deficits (e.g. pending Den/Radament books)
    if (planner.spentSkills(build) > planner.skillBudget(build)) {
      for (const diff of DIFFICULTY_MAP) {
        for (const key of ["den", "radament", "izual"]) {
          if (planner.spentSkills(build) <= planner.skillBudget(build)) break;
          if (!build.quests[diff][key]) build.quests[diff][key] = true;
        }
      }
    }
    // If still over skill budget by 1-2 points and level < 99, raise level to fit
    while (planner.spentSkills(build) > planner.skillBudget(build) && build.level < 99) {
      build.level++;
    }

    // Attributes
    const rawAttr = {
      strength: Math.max(0, Math.round(st.stats?.str ?? 0)),
      dexterity: Math.max(0, Math.round(st.stats?.dex ?? 0)),
      vitality: Math.max(0, Math.round(st.stats?.vit ?? 0)),
      energy: Math.max(0, Math.round(st.stats?.int ?? 0)),
    };
    // Cover Lam Esen quest if needed
    const attrTotal =
      rawAttr.strength + rawAttr.dexterity + rawAttr.vitality + rawAttr.energy;
    if (attrTotal > planner.attributeBudget(build)) {
      for (const diff of DIFFICULTY_MAP) {
        if (attrTotal <= planner.attributeBudget(build)) break;
        if (!build.quests[diff].lamEsen) build.quests[diff].lamEsen = true;
      }
    }
    const attrBudget = planner.attributeBudget(build);
    if (attrTotal <= attrBudget) {
      build.attributes = rawAttr;
    } else if (
      attrTotal - attrBudget <= 5 &&
      rawAttr.vitality >= attrTotal - attrBudget
    ) {
      build.attributes = {
        ...rawAttr,
        vitality: rawAttr.vitality - (attrTotal - attrBudget),
      };
    } else {
      // Scale proportionally to fit exact attribute budget (same algorithm as buildAtLevel)
      const shares = shared.attributes.map(({ key }) => ({
        key,
        value: (rawAttr[key] * attrBudget) / attrTotal,
      }));
      for (const { key, value } of shares) build.attributes[key] = Math.floor(value);
      let rem = attrBudget - planner.spentAttributes(build);
      for (const { key } of shares.sort((a, b) => (b.value % 1) - (a.value % 1))) {
        if (!rem) break;
        build.attributes[key]++;
        rem--;
      }
    }

    // Equipment
    for (const [gSlot, itemId] of Object.entries(st.items || {})) {
      const slot = SLOT_MAP[gSlot];
      const rawItem = rawBuild.items?.[itemId];
      if (!slot || !rawItem) continue;
      build.equipment[slot] = convertItem(rawItem, rawBuild.items, srcData, classId);
    }
    // Planner expects the weapon in mainHand/swapMain and arrows/bolts in offHand/swapOff.
    for (const [main, off] of [
      ["mainHand", "offHand"],
      ["swapMain", "swapOff"],
    ]) {
      const m = build.equipment[main];
      const o = build.equipment[off];
      if (m && (m.baseCode === "aqv" || m.baseCode === "cqv") && o) {
        build.equipment[main] = o;
        build.equipment[off] = m;
      }
    }

    // Mercenary
    const mercType = resolveMercType(st.merc);
    build.mercenary = {
      type: mercType,
      level: Math.max(
        1,
        Math.min(planner.mercenaryLevelCap(build.level), st.mercLevel || build.level)
      ),
      equipment: {},
    };
    if (mercType !== "none") {
      for (const [gSlot, itemId] of Object.entries(st.mercItems || {})) {
        const slot = SLOT_MAP[gSlot];
        const rawItem = rawBuild.items?.[itemId];
        if (!slot || !rawItem) continue;
        if (["head", "armor", "mainHand", "offHand"].includes(slot)) {
          build.mercenary.equipment[slot] = convertItem(
            rawItem,
            rawBuild.items,
            srcData,
            classId
          );
        }
      }
    }

    // Inventory (charms & utility items)
    for (const [pos, itemId] of (st.inventory || []).entries()) {
      if (!itemId) continue;
      const rawItem = rawBuild.items?.[itemId];
      if (!rawItem) continue;
      const item = convertItem(rawItem, rawBuild.items, srcData, classId);
      const dims = itemArtMod.plannerItemDimensions(item);
      const height =
        dims?.[1] ?? Math.max(1, Math.min(4, gd.items[rawItem.base]?.invheight || 1));
      const width = dims?.[0] ?? 1;
      if (planner.charmFits(build.charms, pos, height, undefined, width)) {
        build.charms.push({
          ...item,
          id: `preset-${rawBuild.id}-inv-${pos}`,
          position: pos,
          height,
        });
      }
    }

    // Stash
    const is10Col = rawBuild.version === "d2r" && (st.stash || []).length <= 100;
    for (const [pos, itemId] of (st.stash || []).entries()) {
      if (!itemId) continue;
      const rawItem = rawBuild.items?.[itemId];
      if (!rawItem) continue;
      // Skip non-spawnable quest items (e.g. Wirt's Leg) that native export rejects.
      if (gd.items[rawItem.base]?.quest && rawItem.base !== "box") continue;
      const item = convertItem(rawItem, rawBuild.items, srcData, classId);
      const mappedPos = is10Col ? Math.floor(pos / 10) * 16 + (pos % 10) : pos;
      if (mappedPos >= 0 && mappedPos < shared.stashItemLimit) {
        build.stash.push({ ...item, stashPosition: mappedPos });
      } else {
        build.stash.push(item);
      }
    }

    // Primary skills (up to 3 matched from build's featured skill names)
    const featuredIds = [];
    for (const sName of rawBuild.skills || []) {
      const skill = shared.plannerSkills.find(
        (s) =>
          s.classId === classId &&
          (normalize(s.name.en) === normalize(sName) ||
            normalize(gd.skills[String(s.id)]?.skill ?? "") === normalize(sName))
      );
      if (skill && !featuredIds.includes(skill.id)) featuredIds.push(skill.id);
    }
    build.primarySkills = featuredIds.slice(0, 3);

    return { build: planner.parseBuild(build), featuredIds };
  }

  await rm("public/data/planner-builds", { recursive: true, force: true });
  await mkdir("public/data/planner-builds", { recursive: true });

  const manifest = [];
  const warnings = [];

  for (let i = 0; i < CLASS_MAP.length; i++) {
    const [short, classId] = CLASS_MAP[i];
    const entries = classFiles[i].filter(
      (b) => b.version === "blizzless" || short === "war"
    );
    for (const rawBuild of entries) {
      let build, featuredIds;
      try {
        ({ build, featuredIds } = convertBuild(rawBuild, classId));
      } catch (err) {
        warnings.push({
          id: rawBuild.id,
          parseError: `${err.message} ${JSON.stringify(err.context || {})}`,
        });
        console.log(
          `✗ ${rawBuild.id.padEnd(40)} PARSE ERROR: ${err.message} ${JSON.stringify(err.context || {})}`
        );
        continue;
      }
      // Validate conflicts
      const colossal = socketsMod.colossalJewelConflicts(build);
      const eth = etherealMod.invalidEtherealItems(build);
      const usock = uniqueSocketsMod.invalidUniqueSocketItems(build);
      const craftBad = [
        ...Object.values(build.equipment),
        ...Object.values(build.mercenary.equipment),
        ...build.charms,
        ...build.stash,
      ].filter((it) => it && craftsMod.missingCraftWeaponAffixes(it).length);
      if (colossal.length || eth.length || usock.length || craftBad.length) {
        warnings.push({
          id: rawBuild.id,
          colossal,
          eth: eth.map((x) => x.name),
          usock: usock.map((x) => x.name),
          craftBad: craftBad.map((x) => x.name),
        });
      }
      // Verify stats & damage
      const stats = planner.buildStats(build, codec);
      if (!Object.values(stats.attributes).every(Number.isFinite))
        throw new Error(`Non-finite stats for ${rawBuild.id}`);
      const dmg = damageMod.calculateBuildDamage(codec, build);
      for (const row of dmg.rows) {
        if (!Number.isFinite(row.min) || !Number.isFinite(row.max))
          throw new Error(`Non-finite damage for ${rawBuild.id} skill ${row.id}`);
      }
      // Verify .d2s export & re-import roundtrip
      const options = {
        name: (build.name || "Hero").replace(/[^A-Za-z]/g, "").slice(0, 14) || "Hero",
        gameMode: "rotw",
        rolls: {},
        choices: Object.fromEntries(
          native
            .gameSaveEntries(build)
            .map((entry) => [entry.key, codec.defaultChoice(entry, build)])
        ),
      };
      let exportOk = true;
      try {
        const bytes = await codec.exportCharacter(build, options);
        codec.importCharacter(bytes);
      } catch (err) {
        exportOk = false;
        warnings.push({ id: rawBuild.id, exportError: String(err) });
      }

      await writeFile(
        `public/data/planner-builds/${rawBuild.id}.json`,
        JSON.stringify(build)
      );
      manifest.push({
        id: rawBuild.id,
        classId,
        name: build.name,
        ...(build.author ? { author: build.author } : {}),
        level: build.level,
        skills: featuredIds,
      });
      console.log(
        `✓ ${rawBuild.id.padEnd(40)} ${classId.padEnd(11)} lvl=${build.level} equip=${Object.keys(build.equipment).length} charms=${build.charms.length} stash=${build.stash.length} d2s=${exportOk ? "ok" : "WARN"}`
      );
    }
  }

  await writeFile(
    "src/shared/planner-builds.json",
    JSON.stringify({ source: SOURCE_BASE, builds: manifest }, null, 2) + "\n"
  );
  console.log(`\nGenerated ${manifest.length} builds. Warnings: ${warnings.length}`);
  if (warnings.length) console.log(JSON.stringify(warnings, null, 2));
} finally {
  await server.close();
}
