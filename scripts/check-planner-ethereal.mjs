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
  const { itemEtherealRule, invalidItemEthereal, invalidEtherealItems } =
    await server.ssrLoadModule("/src/utils/planner-ethereal.ts");
  const planner = await server.ssrLoadModule("/src/utils/planner.ts");
  const { usePlannerStore } = await server.ssrLoadModule("/src/store/planner.ts");
  const { createGameSaveExporter, gameSaveEntries } = await server.ssrLoadModule(
    "/src/utils/planner-game-save.ts"
  );
  const rules = JSON.parse(await readFile("src/shared/planner-ethereal.json"));
  const data = JSON.parse(await readFile("public/data/planner-save/data.json"));
  const codec = createGameSaveExporter(
    data,
    JSON.parse(await readFile("public/data/planner-save/strings.json"))
  );
  const clone = (x) => structuredClone(x);
  const unique = (id, ethereal = true) => ({
    name: data.uniqueItems[id].index,
    quality: "unique",
    catalogId: id,
    baseCode: data.uniqueItems[id].code,
    ethereal,
    requiredLevel: 1,
    notes: "",
    bonuses: {},
    propertyRoll: 1,
  });
  const gf = unique("unique261");
  assert.equal(itemEtherealRule(gf), "forbidden");
  assert.equal(
    itemEtherealRule({ ...gf, catalogId: undefined }),
    "forbidden",
    "Legacy name identity"
  );
  for (const id of rules.forbidden) assert(invalidItemEthereal(unique(id)), id);
  for (const id of rules.required) {
    assert.equal(itemEtherealRule(unique(id)), "required");
    assert(!invalidItemEthereal(unique(id)));
  }
  assert(!invalidItemEthereal(unique("unique261", false)));
  const zodUnique = {
    ...unique(
      Object.keys(data.uniqueItems).find(
        (id) =>
          data.uniqueItems[id].index.toLowerCase().replace(/[^a-z]/g, "") ===
          "deathcleaver"
      )
    ),
    sockets: 1,
    socketedItems: ["r33"],
  };
  assert.equal(itemEtherealRule(zodUnique), "optional");
  const botd = {
    name: "Breath of the Dying",
    quality: "runeword",
    runewordId: 103,
    baseCode: "7gd",
    baseKind: "weapon",
    ethereal: true,
    sockets: 6,
    notes: "",
    bonuses: {},
    requiredLevel: 1,
    propertyRoll: 1,
  };
  assert.equal(itemEtherealRule(botd), "optional");
  const crafted = {
    ...gf,
    quality: "crafted",
    catalogId: undefined,
    craftId: "battle_hardened_weapon",
    sockets: 2,
    socketedItems: ["r33", "r27"],
  };
  assert.equal(itemEtherealRule(crafted), "optional");
  // Set items, bows/crossbows, and non-upgraded Phase Blades cannot be ethereal.
  assert.equal(
    itemEtherealRule({
      name: "Tal Rasha's Guardianship",
      quality: "set",
      catalogId: "set083",
      baseCode: "uth",
      ethereal: true,
      requiredLevel: 71,
      notes: "",
      bonuses: {},
    }),
    "forbidden"
  );
  for (const quality of ["normal", "superior", "magic", "rare", "crafted", "runeword"]) {
    assert.equal(
      itemEtherealRule({
        name: "Grand Matron Bow",
        quality,
        baseCode: "amc",
        ethereal: true,
        requiredLevel: 58,
        notes: "",
        bonuses: {},
      }),
      "forbidden",
      `bow ${quality} cannot be ethereal`
    );
  }
  for (const quality of ["normal", "superior", "magic", "runeword"]) {
    assert.equal(
      itemEtherealRule({
        name: "Phase Blade",
        quality,
        baseCode: "7cr",
        ethereal: true,
        requiredLevel: 54,
        notes: "",
        bonuses: {},
      }),
      "forbidden",
      `Phase Blade ${quality} cannot be ethereal`
    );
  }
  for (const quality of ["rare", "crafted"]) {
    assert.equal(
      itemEtherealRule({
        name: "Phase Blade",
        quality,
        baseCode: "7cr",
        ethereal: true,
        requiredLevel: 54,
        notes: "",
        bonuses: {},
      }),
      "optional",
      `Phase Blade ${quality} can be upgraded from ethereal Dimensional Blade`
    );
  }
  const b = planner.createBuild("barbarian");
  b.level = 99;
  b.charms = [];
  b.stash = [];
  b.equipment = {};
  const options = (x) => ({
    name: "EtherealTest",
    gameMode: "rotw",
    rolls: {},
    choices: Object.fromEntries(
      gameSaveEntries(x).map((e) => [e.key, codec.defaultChoice(e, x)])
    ),
  });
  for (const location of ["mainHand", "swapMain", "stash", "inventory", "mercenary"]) {
    const invalid = clone(b);
    if (location === "stash") invalid.stash = [clone(gf)];
    else if (location === "inventory")
      invalid.charms = [{ ...clone(gf), id: "legacy", position: 0, height: 4 }];
    else if (location === "mercenary") invalid.mercenary.equipment.mainHand = clone(gf);
    else invalid.equipment[location] = clone(gf);
    assert.equal(invalidEtherealItems(invalid).length, 1, location);
    await assert.rejects(
      codec.exportCharacter(invalid, options(invalid)),
      (e) => e.code === "etherealUnique"
    );
  }
  for (const item of [
    unique("unique261", false),
    { ...unique("unique333"), propertyRoll: 0 },
    zodUnique,
  ]) {
    const legal = clone(b);
    legal.equipment.mainHand = item;
    const bytes = await codec.exportCharacter(legal, options(legal)),
      restored = codec.importCharacter(bytes);
    assert.equal(restored.equipment.mainHand.ethereal ?? false, item.ethereal);
    assert.equal(invalidEtherealItems(restored).length, 0);
  }
  // Old drafts remain reviewable and repairable; imports are never silently stripped.
  setActivePinia(createPinia());
  const store = usePlannerStore();
  const legacy = clone(b);
  legacy.equipment.mainHand = gf;
  store.loadBuild(legacy);
  assert.equal(store.etherealConflicts.length, 1);
  assert.equal(store.build.equipment.mainHand.ethereal, true);
  assert.equal(store.equipItem("hero", "offHand", gf), false);
  assert.equal(store.message, "etherealUnique");
  assert.equal(store.equipItem("hero", "mainHand", unique("unique261", false)), true);
  assert.equal(store.etherealConflicts.length, 0);
  await nextTick();
  assert(memory.size > 0);
  console.log(
    "Ethereal unique rules: inherent Indestructible, forced-eth exceptions, Zod/crafts/runewords, all locations, native export and legacy repair passed"
  );
} finally {
  await server.close();
}
