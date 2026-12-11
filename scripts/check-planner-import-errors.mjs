import assert from "node:assert/strict";
import { createPinia, setActivePinia } from "pinia";
import { createServer } from "vite";

globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
try {
  const { createBuild } = await server.ssrLoadModule("/src/utils/planner.ts");
  const { encodeSharedBuild } = await server.ssrLoadModule("/src/utils/planner-share.ts");
  const { usePlannerStore } = await server.ssrLoadModule("/src/store/planner.ts");
  const { formatImportIssue } = await server.ssrLoadModule(
    "/src/utils/planner-import-error.ts"
  );
  const { GameSaveError, MissingCraftSuffixError } = await server.ssrLoadModule(
    "/src/utils/planner-game-save-error.ts"
  );
  setActivePinia(createPinia());
  const store = usePlannerStore();
  const valid = createBuild("barbarian");
  valid.name = "Keep this draft";
  valid.level = 92;
  valid.charms = [];
  assert(store.loadBuild(valid));
  const previous = JSON.stringify(store.build);
  const helmet = {
    name: "Giant Skull",
    quality: "unique",
    baseCode: "uh9",
    catalogId: "unique379",
    requiredLevel: 63,
    bonuses: {},
    notes: "",
    sockets: 2,
    socketedItems: ["unique497", "unknown-jewel"],
  };
  for (const [path, place, ru, en] of [
    [
      "equipment.head",
      (build) => (build.equipment.head = structuredClone(helmet)),
      "экипировка: шлем",
      "equipment: helm",
    ],
    [
      "stash[0]",
      (build) => (build.stash = [structuredClone(helmet)]),
      "стэш, предмет 1",
      "stash, item 1",
    ],
    [
      "charms[0]",
      (build) =>
        (build.charms = [
          { ...structuredClone(helmet), id: "backpack", position: 0, height: 2 },
        ]),
      "инвентарь, предмет 1",
      "inventory, item 1",
    ],
    [
      "mercenary.equipment.head",
      (build) => (build.mercenary.equipment.head = structuredClone(helmet)),
      "наёмник: шлем",
      "mercenary: helm",
    ],
  ]) {
    const invalid = structuredClone(valid);
    place(invalid);
    assert.equal(store.loadBuild(invalid), false);
    assert.equal(
      JSON.stringify(store.build),
      previous,
      "Rejected imports preserve the entire draft"
    );
    assert.equal(store.importIssue.code, "unknown socket insert");
    assert.equal(store.importIssue.path, path + ".socketedItems[1]");
    assert.equal(store.importIssue.itemName, "Giant Skull");
    assert.equal(store.importIssue.actual, "unknown-jewel");
    for (const [lang, location] of [
      ["ru", ru],
      ["en", en],
    ]) {
      const message = formatImportIssue(store.importIssue, lang);
      for (const text of [
        location,
        "Giant Skull",
        "unknown-jewel",
        path + ".socketedItems[1]",
      ])
        assert(message.includes(text), text);
      assert(message.includes(lang === "ru" ? "сокет 2" : "socket 2"));
    }
  }
  const unsupported = structuredClone(valid);
  unsupported.equipment.head = structuredClone(helmet);
  globalThis.window = {
    location: {
      hash: "#/planner?build=" + (await encodeSharedBuild(unsupported)),
      pathname: "/blizzless-runewords/",
      search: "",
    },
    history: { replaceState: () => {} },
  };
  await store.loadSharedHash();
  assert.equal(store.importIssue.path, "equipment.head.socketedItems[1]");
  assert.equal(JSON.stringify(store.build), previous);
  const illegalLevel = { ...valid, level: 100 };
  assert.equal(store.loadBuild(illegalLevel), false);
  assert.deepEqual(
    { ...store.importIssue },
    { code: "number", path: "level", itemName: undefined, actual: "100", min: 1, max: 99 }
  );
  assert(formatImportIssue(store.importIssue, "ru").includes("от 1 до 99"));
  const illegalItem = structuredClone(valid);
  illegalItem.equipment.head = {
    ...helmet,
    socketedItems: [null, null],
    requiredLevel: 100,
  };
  assert.equal(store.loadBuild(illegalItem), false);
  assert.equal(store.importIssue.path, "equipment.head.requiredLevel");
  illegalItem.equipment.head = {
    ...helmet,
    socketedItems: [null, null],
    baseCode: "zzz",
  };
  assert.equal(store.loadBuild(illegalItem), false);
  assert.equal(store.importIssue.code, "base code");
  assert.equal(store.importIssue.path, "equipment.head.baseCode");
  assert.equal(store.importIssue.actual, "zzz");
  try {
    JSON.parse("{broken JSON");
  } catch (error) {
    store.reportImportError(error);
  }
  assert.equal(store.importIssue.code, "syntax");
  assert(formatImportIssue(store.importIssue, "ru").includes("Некорректный JSON"));
  store.reportImportError(new GameSaveError("unsupportedVersion", "104"));
  assert(formatImportIssue(store.importIssue, "en").includes("Unsupported .d2s version"));
  assert(formatImportIssue(store.importIssue, "en").includes("104"));
  store.reportImportError(new MissingCraftSuffixError("Caster Ring"));
  assert.equal(store.message, "missingCraftSuffix");
  assert(formatImportIssue(store.importIssue, "ru").includes("Caster Ring"));
  assert(formatImportIssue(store.importIssue, "ru").includes("of the Apprentice"));
  store.reportImportError(new Error("Unexpected internal response with private payload"));
  assert(!formatImportIssue(store.importIssue, "ru").includes("private payload"));
  assert(store.loadBuild(valid));
  assert.equal(store.message, "loaded");
  assert.equal(
    store.importIssue,
    undefined,
    "Successful imports clear previous error details"
  );
  assert.equal(JSON.stringify(store.build), previous);
  console.log(
    "Import diagnostics: item/slot/socket/value, both languages, shared links, ranges, JSON syntax, native versions, craft errors and unchanged drafts passed."
  );
} finally {
  await server.close();
}
