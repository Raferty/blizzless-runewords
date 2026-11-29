import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const p = await server.ssrLoadModule("/src/utils/planner.ts");
  const n = await server.ssrLoadModule("/src/utils/planner-game-save.ts");
  const crafts = await server.ssrLoadModule("/src/utils/planner-crafts.ts");
  const a = await server.ssrLoadModule("/src/utils/planner-affixes.ts");
  const { restoreImportedAffixes } = await server.ssrLoadModule(
    "/src/utils/planner-imported-affixes.ts"
  );
  const { nativeStatsSignature } = await server.ssrLoadModule(
    "/src/utils/planner-properties.ts"
  );
  const { advancedBuildStats } = await server.ssrLoadModule(
    "/src/utils/planner-advanced-stats.ts"
  );
  const codec = n.createGameSaveExporter(
    JSON.parse(await readFile("public/data/planner-save/data.json")),
    JSON.parse(await readFile("public/data/planner-save/strings.json"))
  );
  const options = (b) => ({
    name: "AffixCheck",
    choices: Object.fromEntries(
      n.gameSaveEntries(b).map((e) => [e.key, codec.defaultChoice(e, b)])
    ),
    rolls: {},
  });
  function raw(bytes) {
    const { profile, items } = codec.readCharacter(bytes);
    const i = items[profile.items.lrin ?? profile.items.neck];
    return {
      stats: Object.fromEntries(Object.entries(i.stats).filter(([, value]) => value)),
      prefixes: i.prefixCodes,
      suffixes: i.suffixCodes,
      quality: i.quality,
    };
  }
  const fixtures = [
    ["Unstoppable Ring", "rin", ["mp242", "mp332", "ms381", "ms356"], { 2: 13 }],
    ["Murderous Ring", "rin", ["mp242", "mp332", "ms746", "ms248"], { 1: 14 }],
    ["caster_amulet", "amu", ["mp578", "mp330", "ms173", "ms317"], { 1: 6, 2: 17, 3: 7 }],
    ["great_cast_amu", "amu", ["mp578", "mp330", "ms173", "ms317"], {}],
    ["blood_amulet", "amu", ["mp578", "mp330", "ms376", "ms317"], { 1: 7, 2: 30, 3: 13 }],
    ["Sudden Amulet", "amu", ["mp578", "mp330", "ms376", "ms243"], { 2: 421 }],
    [undefined, "rin", ["mp242", "mp332", "ms381", "ms356"], {}],
  ];
  let cycles = 0;
  for (const [craftId, base, ids, values] of fixtures) {
    const item = craftId
      ? crafts.createCraftedItem(codec, craftId, base, 96, "barbarian")
      : {
          name: "Havoc Band",
          quality: "rare",
          baseCode: base,
          bonuses: {},
          notes: "",
          itemLevel: 99,
          requiredLevel: 1,
        };
    item.affixes = ids.map((id) => a.newAffix(a.affixById.get(id)));
    for (const affix of item.affixes)
      affix.values = affix.values.map((v, i) =>
        a.affixById.get(affix.id).mods[i].variable
          ? Math.max(a.affixById.get(affix.id).mods[i].min, v - 1)
          : 0
      );
    if (craftId) {
      item.propertyValues = values;
      Object.assign(item, codec.itemBonuses(item, "barbarian"));
    }
    const build = p.createBuild("barbarian");
    build.level = 96;
    build.charms = [];
    const slot = base === "amu" ? "amulet" : "ringLeft";
    build.equipment[slot] = item;
    let bytes = await codec.exportCharacter(build, options(build));
    const expected = raw(bytes),
      summary = advancedBuildStats(build, codec, "en").stats;
    for (let cycle = 0; cycle < 3; cycle++) {
      const restored = codec.importCharacter(bytes);
      const value = restored.equipment[slot];
      assert.equal(value.affixes.length, 4, craftId);
      assert.equal(value.craftId, craftId);
      assert.deepEqual(
        value.affixes.map((a) => a.id),
        ids
      );
      assert.deepEqual(advancedBuildStats(restored, codec, "en").stats, summary);
      bytes = await codec.exportCharacter(
        p.parseBuild(JSON.parse(JSON.stringify(restored))),
        options(restored)
      );
      assert.deepEqual(
        raw(bytes),
        expected,
        `${craftId} original native totals and affix IDs`
      );
      cycles++;
    }
    const restored = codec.importCharacter(bytes);
    const legacy = structuredClone(restored.equipment[slot]);
    const additions = a.affixBonuses(legacy, 96);
    for (const [key, value] of Object.entries(additions.bonuses))
      legacy.bonuses[key] = (legacy.bonuses[key] ?? 0) + value;
    for (const [key, value] of Object.entries(additions.classBonuses))
      legacy.classBonuses[key] = (legacy.classBonuses[key] ?? 0) + value;
    delete legacy.affixes;
    delete legacy.craftId;
    delete legacy.propertyValues;
    legacy.propertyRoll = 0;
    legacy.importedStats.signature = nativeStatsSignature(legacy);
    const untouched = JSON.stringify(legacy),
      draft = structuredClone(legacy);
    assert(
      restoreImportedAffixes(draft, codec),
      "Legacy editor draft recovers without reupload"
    );
    assert.equal(
      JSON.stringify(legacy),
      untouched,
      "Opening a cloned editor leaves its source intact"
    );
    restored.equipment[slot] = draft;
    assert.deepEqual(
      raw(await codec.exportCharacter(restored, options(restored))),
      expected
    );
    if (craftId === "Unstoppable Ring") {
      draft.affixes.find((a) => a.id === "ms381").values[0]--;
      const changed = raw(await codec.exportCharacter(restored, options(restored)));
      assert.equal(changed.stats.strength, expected.stats.strength - 1);
      assert.equal(changed.stats.item_cannotbefrozen, 1);
      assert.equal(changed.stats.item_fastermovevelocity, 13);
    }
  }
  console.log(
    `Imported affixes: ${fixtures.length} crafted/rare fixtures, ${cycles} native/JSON cycles, overlapping recipe rolls, legacy editor recovery and real ring edits passed.`
  );
} finally {
  await server.close();
}
