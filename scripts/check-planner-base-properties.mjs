import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { read } from "@d2runewizard/d2s";
import { constants as defaults } from "@d2runewizard/d2s/lib/data/versions/105_constant_data.js";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const p = await server.ssrLoadModule("/src/utils/planner.ts");
  const n = await server.ssrLoadModule("/src/utils/planner-game-save.ts");
  const { advancedBuildStats } = await server.ssrLoadModule(
    "/src/utils/planner-advanced-stats.ts"
  );
  const { combatItemStats } = await server.ssrLoadModule("/src/utils/planner-damage.ts");
  const { applyItemRoll } = await server.ssrLoadModule(
    "/src/utils/planner-item-catalog.ts"
  );
  const data = JSON.parse(await readFile("public/data/planner-save/data.json"));
  const codec = n.createGameSaveExporter(
    data,
    JSON.parse(await readFile("public/data/planner-save/strings.json"))
  );
  const constants = structuredClone(defaults);
  for (const [stat, row] of Object.entries(data.itemStatCost))
    constants.magical_properties[row.id] = {
      ...constants.magical_properties[row.id],
      s: stat,
      sB: row.savebits,
      sA: row.saveadd,
      sP: row.saveparambits,
      cB: row.csvbits,
      e: row.encode ?? constants.magical_properties[row.id]?.e,
    };
  const build = () => ({
    ...p.createBuild("paladin"),
    level: 99,
    charms: [],
    attributes: { strength: 250, dexterity: 50, vitality: 0, energy: 0 },
  });
  const item = (code, quality = "normal") => ({
    name: codec.gd.items[code].name,
    baseCode: code,
    quality,
    itemLevel: 99,
    requiredLevel: 1,
    notes: "",
    bonuses: {},
  });
  function expectedPdr(base) {
    const rows = Object.values(data.autoMagic).filter(
      (row) => row.group === base.autoprefix && row.spawnable && row.level <= 99
    );
    if (!rows.length) return 0;
    const values = rows.map((row) => {
      const index = [1, 2, 3].find((i) => row[`mod${i}code`] === "red-dmg%");
      return index && row[`mod${index}min`] === row[`mod${index}max`]
        ? Number(row[`mod${index}min`])
        : 0;
    });
    return values.every((value) => value === values[0]) ? values[0] : 0;
  }
  const affected = [];
  let bases = 0;
  for (const table of [data.armor, data.weapons, data.misc])
    for (const [code, base] of Object.entries(table)) {
      bases++;
      const expected = expectedPdr(base);
      assert.equal(codec.baseModifierStats(item(code)).damageresist ?? 0, expected, code);
      if (expected && base.spawnable) affected.push([code, expected]);
      for (const quality of ["unique", "set"])
        assert.deepEqual(codec.baseModifierStats(item(code, quality)), {}, code);
    }
  for (const [code, pdr] of Object.entries({
    plt: 8,
    aar: 4,
    ung: 10,
    uhn: 12,
    upl: 13,
    ucl: 15,
    uth: 18,
    uar: 20,
    ult: 25,
    uul: 30,
    pa5: 5,
    paa: 5,
    paf: 10,
    utp: 0,
    xtp: 0,
    cap: 0,
    "7cr": 0,
  }))
    assert.equal(codec.baseModifierStats(item(code)).damageresist ?? 0, pdr, code);

  function options(b) {
    return {
      name: "BaseCheck",
      choices: Object.fromEntries(
        n.gameSaveEntries(b).map((entry) => [entry.key, codec.defaultChoice(entry, b)])
      ),
      rolls: {},
    };
  }
  async function exportRead(b) {
    const bytes = await codec.exportCharacter(b, options(b));
    const decoded = await read(bytes, constants, {
      disableItemEnhancements: true,
      extendedStash: true,
    });
    assert.equal(codec.readCharacter(bytes).warnings.length, 0);
    assert.equal(
      new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true),
      n.saveChecksum(bytes)
    );
    return { bytes, decoded, imported: codec.importCharacter(bytes) };
  }
  const nativePdr = (value) =>
    value.magic_attributes
      .filter((stat) => stat.id === data.itemStatCost.damageresist.id)
      .reduce((total, stat) => total + stat.values[0], 0);
  let exports = 0;
  for (const quality of ["normal", "superior", "magic", "rare", "crafted", "runeword"]) {
    for (let start = 0; start < affected.length; start += 10) {
      const selected = affected.slice(start, start + 10);
      const b = build();
      b.stash = selected.map(([code]) => {
        const value = item(code, quality);
        if (quality === "superior") {
          const mod = codec.baseModifierOptions(value, "superiorMod")[0];
          value.superiorMod = { id: mod.id, values: mod.ranges.map(({ max }) => max) };
        }
        if (quality === "runeword") {
          value.name = data.armor[code].type === "tors" ? "Stealth" : "Rhyme";
          value.baseKind = value.name === "Stealth" ? "armor" : "shield";
          const entry = Object.entries(codec.gd.runes).find(
            ([, row]) => row.name === value.name
          );
          value.runewordId = Number(entry[0].slice(8));
          applyItemRoll(codec, value, 1, "paladin");
        }
        return value;
      });
      const result = await exportRead(b);
      for (const [code, expected] of selected) {
        const actual = result.decoded.items.find((row) => row.type === code);
        assert(actual, `${quality}/${code}`);
        assert.equal(nativePdr(actual), expected, `${quality}/${code} native PDR`);
        const restored = result.imported.stash.find((row) => row.baseCode === code);
        assert.equal(codec.baseModifierStats(restored).damageresist, expected);
      }
      const second = await exportRead(
        p.parseBuild(JSON.parse(JSON.stringify(result.imported)))
      );
      for (const [code, expected] of selected)
        assert.equal(
          nativePdr(second.decoded.items.find((row) => row.type === code)),
          expected,
          `${quality}/${code} PDR counted once after JSON/native roundtrip`
        );
      exports += 2;
    }
  }

  // Advanced Stats must include base modifiers after import; the preserved
  // native totals deliberately exclude separately restored automods.
  for (const [code, expected] of affected) {
    const b = build();
    b.equipment[data.armor[code].type === "tors" ? "armor" : "offHand"] = item(code);
    assert.equal(advancedBuildStats(b, codec, "en").stats.damageresist, expected);
    assert.equal(combatItemStats(codec, item(code), "paladin").damageresist, expected);
    const result = await exportRead(b);
    assert.equal(
      advancedBuildStats(result.imported, codec, "en").stats.damageresist,
      expected
    );
    exports++;
  }
  const vortex = item("paf");
  const resist = codec
    .baseModifierOptions(vortex, "automod")
    .find((row) => row.definition.prop1 === "res-all" && row.ranges[0].max === 45);
  vortex.automod = { id: resist.id, values: resist.ranges.map(({ max }) => max) };
  const shieldBuild = build();
  shieldBuild.equipment.offHand = vortex;
  let shieldResult = await exportRead(shieldBuild);
  for (let cycle = 0; cycle < 3; cycle++) {
    assert.equal(
      advancedBuildStats(shieldResult.imported, codec, "en").stats.damageresist,
      10
    );
    assert.equal(p.buildStats(shieldResult.imported, codec).bonuses.fireResist, 45);
    shieldResult = await exportRead(shieldResult.imported);
    exports++;
  }
  const enigma = {
    ...item("uul", "runeword"),
    name: "Enigma",
    runewordId: 77,
    baseKind: "armor",
  };
  applyItemRoll(codec, enigma, 1, "paladin");
  const enigmaBuild = build();
  enigmaBuild.equipment.armor = enigma;
  assert.equal(advancedBuildStats(enigmaBuild, codec, "en").stats.damageresist, 38);
  const result = await exportRead(enigmaBuild);
  assert.equal(advancedBuildStats(result.imported, codec, "en").stats.damageresist, 38);
  const sourceBeforeChange = JSON.stringify(result.imported);
  result.imported.equipment.armor.baseCode = "utp";
  delete result.imported.equipment.armor.automod;
  assert.equal(advancedBuildStats(result.imported, codec, "en").stats.damageresist, 8);
  assert.notEqual(JSON.stringify(result.imported), sourceBeforeChange);
  for (const [name, expected] of [
    ["Shaftstop", 42],
    ["Black Hades", 25],
    ["Leviathan", 35],
  ]) {
    const [catalogId, row] = Object.entries(data.uniqueItems).find(
      ([, def]) => def.index === name
    );
    const unique = { ...item(row.code, "unique"), name, catalogId };
    applyItemRoll(codec, unique, 1, "paladin");
    const b = build();
    b.equipment.armor = unique;
    assert.equal(advancedBuildStats(b, codec, "en").stats.damageresist, expected, name);
  }
  // Base and runeword lists can contain the same stat. The reader must add
  // them before import separates the selected superior modifier/automod again.
  for (const [name, code, property, stat] of [
    ["Death", "7mp", "dmg%", "item_maxdamage_percent"],
    ["Fortitude", "utp", "ac%", "item_armor_percent"],
    ["Phoenix", "paf", undefined, "item_maxdamage_percent"],
  ]) {
    const value = {
      ...item(code, "runeword"),
      name,
      propertyRoll: 1,
      baseKind: name === "Death" ? "weapon" : name === "Fortitude" ? "armor" : "shield",
    };
    if (property) {
      const mod = codec
        .baseModifierOptions(value, "superiorMod")
        .find((row) => row.definition.prop1 === property);
      assert(mod, `${name} superior modifier`);
      value.superiorMod = { id: mod.id, values: mod.ranges.map(({ max }) => max) };
    } else {
      const mod = codec
        .baseModifierOptions(value, "automod")
        .find((row) => row.definition.prop2 === "dmg%" && row.ranges[1].max === 65);
      assert(mod, `${name} damage automod`);
      value.automod = { id: mod.id, values: mod.ranges.map(({ max }) => max) };
    }
    applyItemRoll(codec, value, 1, "paladin");
    const expected = combatItemStats(codec, value, "paladin")[stat];
    const b = build();
    b.stash = [value];
    let restored = b;
    for (let cycle = 0; cycle < 3; cycle++) {
      const result = await exportRead(restored);
      const saved = result.decoded.items.find((row) => row.type === code);
      const nativeTotal = [...saved.magic_attributes, ...saved.runeword_attributes]
        .filter((entry) => entry.id === data.itemStatCost[stat].id)
        .reduce((sum, entry) => sum + entry.values[0], 0);
      assert.equal(
        nativeTotal,
        expected,
        `${name} native overlapping stat, cycle ${cycle}`
      );
      assert.equal(
        combatItemStats(codec, result.imported.stash[0], "paladin")[stat],
        expected,
        `${name} imported overlapping stat, cycle ${cycle}`
      );
      restored = p.parseBuild(JSON.parse(JSON.stringify(result.imported)));
      exports++;
    }
  }
  console.log(
    `Base properties: ${bases} bases checked, ${affected.length} intrinsic PDR bases; ${exports + 1} binary exports, six qualities, native/JSON cycles, Vortex and Enigma stacking, unique/set exclusions passed.`
  );
} finally {
  await server.close();
}
