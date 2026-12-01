import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { createPinia, setActivePinia } from "pinia";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const { createGameSaveExporter } = await server.ssrLoadModule(
    "/src/utils/planner-game-save.ts"
  );
  const { createItemCatalog, getItemCatalog } = await server.ssrLoadModule(
    "/src/utils/planner-item-catalog.ts"
  );
  const { createBuild } = await server.ssrLoadModule("/src/utils/planner.ts");
  const { useRunewordsStore } = await server.ssrLoadModule("/src/store/runewords.ts");
  setActivePinia(createPinia());
  const words = useRunewordsStore().sortedRunewords;
  const data = JSON.parse(await readFile("public/data/planner-save/data.json"));
  const locale = JSON.parse(await readFile("public/data/planner-save/strings.json"));
  const codec = createGameSaveExporter(data, locale);
  const build = createBuild("paladin");
  const context = { key: "editor", owner: "stash" };
  let choiceCalls = 0;
  const tracked = {
    ...codec,
    choices: (...args) => {
      choiceCalls++;
      return codec.choices(...args);
    },
  };
  const start = performance.now();
  const first = getItemCatalog(tracked, build, context, words);
  const coldMs = performance.now() - start;
  assert(first.items.length > 2400);
  assert.deepEqual(first, createItemCatalog(codec, build, context, words));
  const calls = choiceCalls;
  const warm = performance.now();
  for (let i = 0; i < 100; i++)
    assert.equal(
      getItemCatalog(tracked, build, { ...context, key: String(i) }, [...words]),
      first
    );
  const warmMs = (performance.now() - warm) / 100;
  assert.equal(choiceCalls, calls, "Reopening never rebuilds native choices");
  const before = JSON.stringify(build);
  build.level = 99;
  build.attributes.strength = 50;
  build.stash = [
    {
      name: "Live stash",
      baseCode: "rin",
      quality: "normal",
      bonuses: {},
      requiredLevel: 1,
      notes: "",
    },
  ];
  assert.equal(
    getItemCatalog(tracked, build, context, words),
    first,
    "Live stats and stash do not invalidate static choices"
  );
  assert.notEqual(JSON.stringify(build), before);
  const snapshot = JSON.stringify(build);
  for (const [classId, owner, slot, mercenary, main] of [
    ["barbarian", "hero", "offHand", "barbarian-frenzy", "7pa"],
    ["barbarian", "hero", "offHand", "barbarian-frenzy", "7gd"],
    ["assassin", "hero", "offHand", "barbarian-frenzy", undefined],
    ["paladin", "mercenary", "mainHand", "rogue-cold", undefined],
    ["paladin", "mercenary", "mainHand", "barbarian-frenzy-axes", undefined],
    ["paladin", "charm", undefined, "barbarian-frenzy", undefined],
    ["paladin", "inventory", undefined, "barbarian-frenzy", undefined],
  ]) {
    const b = createBuild(classId);
    b.mercenary.type = mercenary;
    if (main) b.equipment.mainHand = { ...build.stash[0], baseCode: main };
    const c = { key: "different", owner, slot, height: 2, position: 0 };
    const cached = getItemCatalog(codec, b, c, words);
    assert.deepEqual(
      cached,
      createItemCatalog(codec, b, c, words),
      `${classId}/${owner}/${mercenary}/${main}`
    );
  }
  assert.equal(
    JSON.stringify(build),
    snapshot,
    "Catalog construction never edits the build"
  );
  assert.notEqual(getItemCatalog(tracked, build, context, words.slice(1)), first);
  assert.notEqual(
    getItemCatalog(
      tracked,
      build,
      context,
      words.map((w) => ({ ...w }))
    ),
    first
  );
  assert.notEqual(
    getItemCatalog(codec, build, context, words),
    first,
    "Native instances are isolated"
  );

  // Editing the same object must invalidate native runeword resolution, even
  // when a missing definition was cached. Compare against an uncached copy.
  const item = {
    name: "Spirit",
    quality: "runeword",
    baseKind: "weapon",
    bonuses: {},
    requiredLevel: 1,
    notes: "",
  };
  const choices = (candidate) => codec.choices({ ...context, item: candidate }, build);
  const transitions = [
    {},
    { baseKind: "shield" },
    { name: "Enigma", baseKind: "armor" },
    { name: "Unknown runeword" },
    { name: "Spirit", baseKind: "weapon" },
    { runewordId: words.find((w) => w.name.en === "Grief").id },
    { runewordId: words.find((w) => w.name.en === "Enigma").id, baseKind: "armor" },
    { runewordId: undefined, name: "Spirit", baseKind: "shield" },
  ];
  for (const transition of transitions) {
    Object.assign(item, transition);
    assert.deepEqual(choices(item), choices({ ...item }), JSON.stringify(transition));
  }
  // Evict old contexts instead of retaining arbitrary numbers of catalogs.
  const old = getItemCatalog(codec, build, context, []);
  for (let i = 1; i <= 25; i++)
    getItemCatalog(codec, build, { ...context, position: i }, []);
  assert.notEqual(getItemCatalog(codec, build, context, []), old);
  console.log(
    JSON.stringify({
      items: first.items.length,
      coldMs,
      warmMs,
      contexts: 7,
      runewordEdits: transitions.length,
    })
  );
} finally {
  await server.close();
}
