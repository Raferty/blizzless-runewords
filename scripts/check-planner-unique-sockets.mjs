import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createServer } from "vite";
import { createPinia, setActivePinia } from "pinia";

globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
try {
  const p = await server.ssrLoadModule("/src/utils/planner.ts");
  const n = await server.ssrLoadModule("/src/utils/planner-game-save.ts");
  const s = await server.ssrLoadModule("/src/utils/planner-unique-sockets.ts");
  const { usePlannerStore } = await server.ssrLoadModule("/src/store/planner.ts");
  const bytes = await readFile("public/data/planner-save/data.json");
  const data = JSON.parse(bytes);
  const rules = JSON.parse(await readFile("src/shared/planner-unique-sockets.json"));
  assert.equal(rules.gameDataSha256, createHash("sha256").update(bytes).digest("hex"));
  const codec = n.createGameSaveExporter(
    data,
    JSON.parse(await readFile("public/data/planner-save/strings.json"))
  );
  const unique = (id) => ({
    name: data.uniqueItems[id].index,
    quality: "unique",
    catalogId: id,
    baseCode: data.uniqueItems[id].code,
    requiredLevel: 1,
    notes: "",
    bonuses: {},
    propertyRoll: 1,
  });
  const setItem = (id) => ({
    name: data.setItems[id].index,
    quality: "set",
    catalogId: id,
    baseCode: data.setItems[id].item,
    requiredLevel: 1,
    notes: "",
    bonuses: {},
    propertyRoll: 1,
  });
  let definitions = 0;
  for (const [id, row] of Object.entries(data.uniqueItems)) {
    const item = unique(id),
      base = codec.gd.items[row.code];
    const cap =
      (data.weapons[row.code] || data.armor[row.code]) && !Number(base?.quest || 0)
        ? codec.baseMaxSockets(row.code)
        : 0;
    const min = Math.min(codec.propertyStats(row, row.code, 0).item_numsockets ?? 0, cap);
    const max = Math.min(codec.propertyStats(row, row.code, 1).item_numsockets ?? 0, cap);
    const expected = cap ? (max ? { min, max } : { min: 0, max: 1 }) : { min: 0, max: 0 };
    assert.deepEqual(s.uniqueSocketRange(item), expected, row.index);
    assert(!s.invalidUniqueSockets(item), "Unspecified sockets retain native defaults");
    assert(!s.invalidUniqueSockets({ ...item, sockets: expected.max }), row.index);
    assert(s.invalidUniqueSockets({ ...item, sockets: expected.max + 1 }), row.index);
    if (expected.min)
      assert(s.invalidUniqueSockets({ ...item, sockets: expected.min - 1 }), row.index);
    if (cap && base.ultracode && codec.baseMaxSockets(base.ultracode))
      assert.deepEqual(
        s.uniqueSocketRange({ ...item, baseCode: base.ultracode, upgraded: true }),
        expected
      );
    definitions++;
  }
  let setDefinitions = 0;
  for (const [id, row] of Object.entries(data.setItems)) {
    const item = setItem(id),
      base = codec.gd.items[row.item];
    const cap =
      (data.weapons[row.item] || data.armor[row.item]) && !Number(base?.quest || 0)
        ? codec.baseMaxSockets(row.item)
        : 0;
    const min = Math.min(codec.propertyStats(row, row.item, 0).item_numsockets ?? 0, cap);
    const max = Math.min(codec.propertyStats(row, row.item, 1).item_numsockets ?? 0, cap);
    const expected = cap ? (max ? { min, max } : { min: 0, max: 1 }) : { min: 0, max: 0 };
    assert.deepEqual(s.uniqueSocketRange(item), expected, row.index);
    assert(!s.invalidUniqueSockets({ ...item, sockets: expected.max }), row.index);
    assert(s.invalidUniqueSockets({ ...item, sockets: expected.max + 1 }), row.index);
    if (expected.min)
      assert(s.invalidUniqueSockets({ ...item, sockets: expected.min - 1 }), row.index);
    setDefinitions++;
  }
  assert.deepEqual(s.uniqueSocketRange(unique("unique325")), { min: 0, max: 1 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique344")), { min: 1, max: 2 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique379")), { min: 1, max: 2 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique157")), { min: 2, max: 2 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique371")), { min: 1, max: 2 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique313")), { min: 3, max: 5 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique126")), { min: 0, max: 0 });
  assert.deepEqual(s.uniqueSocketRange(setItem("set068")), { min: 2, max: 3 });
  assert.deepEqual(s.uniqueSocketRange(setItem("set079")), { min: 0, max: 1 });
  assert.equal(codec.catalogBonuses("unique157", "unique", 1).sockets, 2);
  assert.equal(codec.catalogBonuses("unique371", "unique", 1).sockets, 2);
  assert.equal(codec.catalogBonuses("set068", "set", 1).sockets, 3);
  const { catalogPropertyLines } = await server.ssrLoadModule(
    "/src/utils/planner-item-catalog.ts"
  );
  assert(
    catalogPropertyLines(codec, unique("unique157"), 1).includes("Socketed (2)"),
    "Blade of Ali Baba displays 2 sockets"
  );
  assert(
    catalogPropertyLines(codec, unique("unique371"), 1).includes("Socketed (2)"),
    "Heaven's Light displays 2 sockets at max roll"
  );
  assert(
    catalogPropertyLines(codec, setItem("set068"), 1).includes("Socketed (3)"),
    "Aldur's Rhythm displays 3 sockets at max roll"
  );
  const build = p.createBuild("barbarian");
  build.charms = [];
  build.stash = [
    { ...unique("unique325"), sockets: 3, socketedItems: ["r22", "r22", "r22"] },
  ];
  const legacy = p.parseBuild(build);
  assert.equal(
    legacy.stash[0].socketedItems.length,
    3,
    "Legacy data is preserved for repair"
  );
  setActivePinia(createPinia());
  const store = usePlannerStore();
  assert(store.loadBuild(legacy));
  assert.equal(store.uniqueSocketConflicts.length, 1);
  assert(!store.equipItem("hero", "head", legacy.stash[0]));
  assert.equal(store.message, "uniqueSockets");
  const options = (b) => ({
    name: "Sockets",
    choices: Object.fromEntries(
      n.gameSaveEntries(b).map((e) => [e.key, codec.defaultChoice(e, b)])
    ),
    rolls: {},
  });
  await assert.rejects(
    codec.exportCharacter(legacy, options(legacy)),
    (error) => error.code === "uniqueSockets" && error.detail.includes("Demonhorn")
  );
  let exports = 0;
  for (const [factory, id, count] of [
    [unique, "unique325", 1],
    [unique, "unique344", 2],
    [unique, "unique379", 2],
    [unique, "unique157", 2],
    [unique, "unique313", 5],
    [unique, "unique298", 3],
    [unique, "unique371", 2],
    [setItem, "set068", 3],
    [setItem, "set079", 1],
  ]) {
    const candidate = p.createBuild("barbarian");
    candidate.charms = [];
    candidate.stash = [
      { ...factory(id), sockets: count, socketedItems: Array(count).fill("r22") },
    ];
    const native = await codec.exportCharacter(candidate, options(candidate));
    assert.equal(codec.importCharacter(native).stash[0].sockets, count, id);
    candidate.stash[0].sockets = count + 1;
    await assert.rejects(
      codec.exportCharacter(candidate, options(candidate)),
      (error) => error.code === "uniqueSockets"
    );
    exports++;
  }
  const repaired = p.parseBuild(legacy);
  repaired.stash[0].sockets = 1;
  repaired.stash[0].socketedItems = ["r22"];
  assert(store.loadBuild(repaired));
  assert.equal(store.uniqueSocketConflicts.length, 0);
  assert(store.equipItem("hero", "head", repaired.stash[0]));
  console.log(
    `Unique/set sockets: all ${definitions} uniques, ${setDefinitions} sets and upgraded bases, clamped inherent ranges, ${exports} native boundaries, illegal-export rejection and legacy repair passed.`
  );
} finally {
  await server.close();
}
