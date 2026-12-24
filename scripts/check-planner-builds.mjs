import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});

try {
  const planner = await server.ssrLoadModule("/src/utils/planner.ts");
  const shared = await server.ssrLoadModule("/src/shared/planner.ts");
  const native = await server.ssrLoadModule("/src/utils/planner-game-save.ts");
  const sockets = await server.ssrLoadModule("/src/utils/planner-sockets.ts");
  const ethereal = await server.ssrLoadModule("/src/utils/planner-ethereal.ts");
  const uniqueSockets = await server.ssrLoadModule(
    "/src/utils/planner-unique-sockets.ts"
  );
  const crafts = await server.ssrLoadModule("/src/utils/planner-crafts.ts");
  const damage = await server.ssrLoadModule("/src/utils/planner-damage.ts");

  const ourData = JSON.parse(
    await readFile("public/data/planner-save/data.json", "utf8")
  );
  const ourStrings = JSON.parse(
    await readFile("public/data/planner-save/strings.json", "utf8")
  );
  const codec = native.createGameSaveExporter(ourData, ourStrings);
  const manifest = JSON.parse(await readFile("src/shared/planner-builds.json", "utf8"));

  assert(Array.isArray(manifest.builds) && manifest.builds.length >= 30);
  const seenIds = new Set();
  const classCounts = new Map();

  for (const entry of manifest.builds) {
    assert(typeof entry.id === "string" && /^[a-z0-9-]+$/.test(entry.id), entry.id);
    assert(!seenIds.has(entry.id), `Duplicate build id: ${entry.id}`);
    seenIds.add(entry.id);
    assert(
      shared.plannerClasses.some((c) => c.id === entry.classId),
      `Unknown class: ${entry.classId}`
    );
    classCounts.set(entry.classId, (classCounts.get(entry.classId) ?? 0) + 1);
    for (const skillId of entry.skills) {
      assert(
        shared.plannerSkills.some((s) => s.id === skillId && s.classId === entry.classId),
        `Invalid featured skill ${skillId} for ${entry.id}`
      );
    }

    const raw = JSON.parse(
      await readFile(`public/data/planner-builds/${entry.id}.json`, "utf8")
    );
    const parsed = planner.parseBuild(raw);
    assert.equal(parsed.classId, entry.classId, entry.id);
    assert.equal(parsed.level, entry.level, entry.id);
    assert.equal(parsed.name, entry.name, entry.id);
    assert.deepEqual(sockets.colossalJewelConflicts(parsed), [], entry.id);
    assert.deepEqual(ethereal.invalidEtherealItems(parsed), [], entry.id);
    assert.deepEqual(uniqueSockets.invalidUniqueSocketItems(parsed), [], entry.id);
    for (const { item } of native.gameSaveEntries(parsed)) {
      assert.deepEqual(
        crafts.missingCraftWeaponAffixes(item),
        [],
        `${entry.id}:${item.name}`
      );
    }

    const stats = planner.buildStats(parsed, codec);
    assert(Object.values(stats.attributes).every(Number.isFinite), entry.id);
    const calc = damage.calculateBuildDamage(codec, parsed);
    for (const row of calc.rows) {
      assert(
        Number.isFinite(row.min) && Number.isFinite(row.max),
        `${entry.id}:${row.id}`
      );
    }

    const options = {
      name: (parsed.name || "Hero").replace(/[^A-Za-z]/g, "").slice(0, 14) || "Hero",
      gameMode: "rotw",
      rolls: {},
      choices: Object.fromEntries(
        native
          .gameSaveEntries(parsed)
          .map((itemEntry) => [itemEntry.key, codec.defaultChoice(itemEntry, parsed)])
      ),
    };
    const bytes = await codec.exportCharacter(parsed, options);
    const restored = codec.importCharacter(bytes);
    assert.equal(restored.classId, parsed.classId, entry.id);
    assert.equal(restored.level, parsed.level, entry.id);
  }

  for (const cls of shared.plannerClasses) {
    assert((classCounts.get(cls.id) ?? 0) > 0, `No preset builds for ${cls.id}`);
  }

  console.log(
    `Planner preset builds: ${manifest.builds.length} builds across ${classCounts.size} classes passed validation, stats, damage, and .d2s round-trip.`
  );
} finally {
  await server.close();
}
