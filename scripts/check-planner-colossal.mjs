import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";

const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, value),
};
const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const sockets = await server.ssrLoadModule("/src/utils/planner-sockets.ts");
  const planner = await server.ssrLoadModule("/src/utils/planner.ts");
  const { usePlannerStore } = await server.ssrLoadModule("/src/store/planner.ts");
  const { createGameSaveExporter, gameSaveEntries } = await server.ssrLoadModule(
    "/src/utils/planner-game-save.ts"
  );
  const {
    isColossalJewel,
    colossalJewelCount,
    equippedColossalCount,
    colossalJewelConflicts,
    canEquipColossalItem,
    canSelectSocketInsert,
  } = sockets;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const item = (baseCode, inserts = []) => ({
    name: baseCode,
    baseCode,
    quality: "normal",
    requiredLevel: 1,
    notes: "",
    bonuses: {},
    sockets: inserts.length,
    socketedItems: inserts,
  });
  const build = planner.createBuild("paladin");
  build.level = 92;
  build.charms = [];
  build.equipment = {};
  build.stash = [];
  const thunder = item("cap", ["unique494"]);
  const light = item("crs", ["unique498"]);
  const ordinary = item("crs", ["unique392", "j15ar"]);
  assert.equal(sockets.socketInserts.filter((i) => isColossalJewel(i.code)).length, 6);
  for (const code of ["unique392", "unique399", "j15ar", "j15fr", "r13", null])
    assert.equal(isColossalJewel(code), false);
  assert.equal(colossalJewelCount(item("cap", ["unique494", "unique498"])), 2);

  // The socket picker excludes the edited socket, and ordinary jewels remain usable.
  assert.equal(canSelectSocketInsert(["unique494", null], 1, "unique498"), false);
  assert.equal(canSelectSocketInsert(["unique494", null], 1, "unique494"), false);
  assert.equal(canSelectSocketInsert(["unique494"], 0, "unique498"), true);
  assert.equal(canSelectSocketInsert([], 0, "unique494", 1), false);
  for (const code of [null, "r13", "unique392", "j15ar"])
    assert.equal(canSelectSocketInsert(["unique494"], 0, code, 1), true);

  build.equipment.head = thunder;
  build.stash = [clone(thunder), item("cap", ["unique498"])];
  build.charms = [{ ...clone(thunder), id: "spare", height: 2, position: 0 }];
  assert.equal(equippedColossalCount(build, "hero"), 1);
  assert.equal(equippedColossalCount(build, "hero", "head"), 0);
  assert.equal(
    canEquipColossalItem(build, "hero", "head", item("cap", ["unique498"])),
    true
  );
  assert.equal(canEquipColossalItem(build, "hero", "mainHand", light), false);
  assert.equal(canEquipColossalItem(build, "hero", "swapMain", light), false);
  assert.equal(canEquipColossalItem(build, "hero", "mainHand", ordinary), true);

  // Native export is guarded independently of the editor and store.
  const codec = createGameSaveExporter(
    JSON.parse(await readFile("public/data/planner-save/data.json")),
    JSON.parse(await readFile("public/data/planner-save/strings.json"))
  );
  const options = (b) => ({
    name: "ColossalTest",
    gameMode: "rotw",
    choices: Object.fromEntries(
      gameSaveEntries(b).map((e) => [e.key, codec.defaultChoice(e, b)])
    ),
    rolls: {},
  });
  for (const [slot, value] of [
    ["head", item("cap", ["unique494", "unique498"])],
    ["mainHand", light],
    ["swapMain", item("crs", ["unique494"])],
  ]) {
    const invalid = clone(build);
    invalid.equipment[slot] = value;
    assert.deepEqual(colossalJewelConflicts(invalid), ["hero"]);
    await assert.rejects(
      codec.exportCharacter(invalid, options(invalid)),
      (e) => e.code === "colossalLimit"
    );
  }
  build.mercenary = {
    type: "desert-might",
    level: 91,
    equipment: { head: item("cap", ["unique498"]) },
  };
  assert.deepEqual(colossalJewelConflicts(build), []);
  const bytes = await codec.exportCharacter(build, options(build));
  const imported = codec.importCharacter(bytes);
  assert.equal(equippedColossalCount(imported, "hero"), 1);
  assert.equal(equippedColossalCount(imported, "mercenary"), 1);
  assert.equal(imported.stash.length, 2);
  build.mercenary.equipment.armor = item("ltp", ["unique497"]);
  assert.deepEqual(colossalJewelConflicts(build), ["mercenary"]);
  await assert.rejects(
    codec.exportCharacter(build, options(build)),
    (e) => e.code === "colossalLimit"
  );

  // Failed equips leave both equipped and spare items intact. Existing imports can be repaired.
  setActivePinia(createPinia());
  const store = usePlannerStore();
  const blank = clone(build);
  blank.equipment = {};
  blank.mercenary.equipment = {};
  store.loadBuild(blank);
  assert.equal(store.equipItem("hero", "head", clone(thunder)), true);
  const before = clone(store.build);
  assert.equal(store.equipItem("hero", "mainHand", clone(light)), false);
  assert.deepEqual(clone(store.build), before);
  assert.equal(store.message, "colossalLimit");
  assert.equal(store.equipItem("hero", "head", item("cap", ["unique498"])), true);
  assert.equal(store.equipItem("mercenary", "head", clone(thunder)), true);
  assert.equal(store.equipItem("mercenary", "armor", item("ltp", ["unique497"])), false);

  const legacy = clone(blank);
  legacy.equipment = {
    head: item("cap", ["unique494", "unique498"]),
    mainHand: clone(light),
  };
  assert.equal(store.loadBuild(legacy), true);
  assert.deepEqual([...store.colossalConflicts], ["hero"]);
  await nextTick();
  setActivePinia(createPinia());
  const restored = usePlannerStore();
  assert.equal(equippedColossalCount(restored.build, "hero"), 3);
  assert.equal(restored.equipItem("hero", "head", clone(thunder)), true);
  assert.deepEqual([...restored.colossalConflicts], ["hero"]);
  assert.equal(restored.equipItem("hero", "mainHand", ordinary), true);
  assert.deepEqual([...restored.colossalConflicts], []);
  assert.equal(restored.build.stash.length, 2);
  console.log(
    "Colossal Jewels: picker, all 6 types, swap gear, stash/backpack alternatives, separate mercenary limit, store guard, legacy repair/persistence and native export passed"
  );
} finally {
  await server.close();
}
