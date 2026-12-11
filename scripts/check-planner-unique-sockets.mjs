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
  let definitions = 0;
  for (const [id, row] of Object.entries(data.uniqueItems)) {
    const item = unique(id),
      base = codec.gd.items[row.code];
    const supported =
      !!(data.weapons[row.code] || data.armor[row.code]) && base?.gemsockets > 0;
    const min = codec.propertyStats(row, row.code, 0).item_numsockets ?? 0;
    const max = codec.propertyStats(row, row.code, 1).item_numsockets ?? 0;
    const expected = supported
      ? max
        ? { min, max }
        : { min: 0, max: 1 }
      : { min: 0, max: 0 };
    assert.deepEqual(s.uniqueSocketRange(item), expected, row.index);
    assert(!s.invalidUniqueSockets(item), "Unspecified sockets retain native defaults");
    assert(!s.invalidUniqueSockets({ ...item, sockets: expected.max }), row.index);
    assert(s.invalidUniqueSockets({ ...item, sockets: expected.max + 1 }), row.index);
    if (expected.min)
      assert(s.invalidUniqueSockets({ ...item, sockets: expected.min - 1 }), row.index);
    if (supported && base.ultracode && codec.gd.items[base.ultracode]?.gemsockets)
      assert.deepEqual(
        s.uniqueSocketRange({ ...item, baseCode: base.ultracode, upgraded: true }),
        expected
      );
    definitions++;
  }
  assert.deepEqual(s.uniqueSocketRange(unique("unique325")), { min: 0, max: 1 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique344")), { min: 1, max: 2 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique379")), { min: 1, max: 2 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique157")), { min: 3, max: 3 });
  assert.deepEqual(s.uniqueSocketRange(unique("unique313")), { min: 3, max: 5 });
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
  for (const [id, count] of [
    ["unique325", 1],
    ["unique344", 2],
    ["unique379", 2],
    ["unique157", 3],
    ["unique313", 5],
    ["unique298", 3],
    ["unique371", 3],
  ]) {
    const candidate = p.createBuild("barbarian");
    candidate.charms = [];
    candidate.stash = [
      { ...unique(id), sockets: count, socketedItems: Array(count).fill("r22") },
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
    `Unique sockets: all ${definitions} definitions and upgraded bases, inherent ranges, ${exports} native boundaries, illegal-export rejection and legacy repair passed.`
  );
} finally {
  await server.close();
}
