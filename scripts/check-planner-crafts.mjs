import process from "node:process";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createServer } from "vite";
import { read } from "@d2runewizard/d2s";
import { constants as defaults } from "@d2runewizard/d2s/lib/data/versions/105_constant_data.js";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
try {
  const {
    plannerCrafts,
    unavailableCrafts,
    craftById,
    createCraftedItem,
    craftAffixMinimum,
    hasRequiredCraftAffixes,
    isRequiredCraftAffix,
    missingCraftWeaponAffixes,
    canAddCraftAffix,
  } = await server.ssrLoadModule("/src/utils/planner-crafts.ts");
  const {
    itemAffixes,
    affixById,
    canAddAffix,
    newAffix,
    affixStats,
    affixRequiredLevel,
  } = await server.ssrLoadModule("/src/utils/planner-affixes.ts");
  const { createGameSaveExporter, gameSaveEntries } = await server.ssrLoadModule(
    "/src/utils/planner-game-save.ts"
  );
  const { createItemCatalog, itemPropertyLines, applyItemRoll, itemRollState } =
    await server.ssrLoadModule("/src/utils/planner-item-catalog.ts");
  const { createBuild, parsePlannerItem, encodeBuild, decodeBuild, buildStats } =
    await server.ssrLoadModule("/src/utils/planner.ts");
  const { itemRequiredLevel } = await server.ssrLoadModule(
    "/src/utils/planner-sockets.ts"
  );
  const bytes = await readFile("public/data/planner-save/data.json");
  const data = JSON.parse(bytes);
  const snapshot = JSON.parse(await readFile("src/shared/planner-crafts.json"));
  assert.equal(
    snapshot.source.gameDataSha256,
    createHash("sha256").update(bytes).digest("hex")
  );
  const native = createGameSaveExporter(
    data,
    JSON.parse(await readFile("public/data/planner-save/strings.json"))
  );
  assert.equal(plannerCrafts.length, 57);
  assert.deepEqual(
    unavailableCrafts.map((row) => [row.recipeKey, row.reason]),
    [["Envenomed Dagger", "disabled"]]
  );
  assert(
    !craftById.has("upgrade_craft_normal_armor"),
    "upgrades do not create new crafts"
  );
  const complete = (item, excludeId) => {
    while (item.affixes.length < craftAffixMinimum(item.itemLevel)) {
      const affix = itemAffixes.find((a) => a.id !== excludeId && canAddAffix(a, item));
      assert(affix, `${item.name} has enough legal affixes`);
      item.affixes.push(newAffix(affix));
    }
    return item;
  };
  const amulet = createCraftedItem(native, "caster_amulet", "amu", 90, "sorceress");
  assert.equal(amulet.itemLevel, 94);
  assert.equal(amulet.propertyRoll, 1);
  assert.equal(amulet.bonuses.fcr, 10);
  assert.equal(amulet.bonuses.mana, 20);
  assert.deepEqual(itemRollState(native, amulet), { min: false, max: true });
  const min = { ...amulet, propertyRoll: 0 };
  assert.equal(native.itemBonuses(min, "sorceress").bonuses.fcr, 5);
  const exact = { ...amulet, propertyValues: { 3: 7 } };
  assert.equal(native.itemBonuses(exact, "sorceress").bonuses.fcr, 7);
  assert(
    itemPropertyLines(native, exact, 90, "sorceress").some((line) => line.includes("7%"))
  );
  const greater = createCraftedItem(native, "great_cast_amu", "amu", 90, "sorceress");
  assert(
    greater.affixes.some((affix) => affix.id === "ms173"),
    "one-based cube preference resolves to Apprentice, not Magus"
  );
  assert.equal(
    (greater.bonuses.fcr ?? 0) + (affixStats(greater).item_fastercastrate ?? 0),
    20
  );
  for (const [id, base, expectedFcr] of [
    ["great_cast_amu", "amu", 20],
    ["ring", "rin", 10],
  ]) {
    const item = createCraftedItem(native, id, base, 90, "sorceress");
    assert.equal(
      (item.bonuses.fcr ?? 0) + affixStats(item).item_fastercastrate,
      expectedFcr
    );
    assert(isRequiredCraftAffix(item, "ms173"));
    assert(hasRequiredCraftAffixes(item));
    const invalid = complete({ ...item, affixes: [] }, "ms173");
    assert(!hasRequiredCraftAffixes(invalid));
    assert.throws(
      () => parsePlannerItem(invalid),
      (err) => err.code === "property" && err.detail.includes("Apprentice")
    );
    const build = createBuild("sorceress");
    build.stash = [{ ...invalid, stashPosition: 0 }];
    await assert.rejects(
      native.exportCharacter(build, saveOptions(build, "expansion")),
      (error) => error.code === "property"
    );
  }
  for (const craft of plannerCrafts) {
    if (["great_cast_amu", "ring"].includes(craft.id)) continue;
    for (const variant of craft.variants) {
      const base = variant.bases.find((code) => code === "rin" || code === "amu");
      if (!base) continue;
      const item = createCraftedItem(native, craft.id, base, 99, "sorceress");
      for (const id of variant.preferredAffixes) assert(!isRequiredCraftAffix(item, id));
    }
  }
  const missile = createCraftedItem(native, "weapon", "amf", 90, "amazon");
  for (const [recipe, base, expectedEd, expectedIas] of [
    ["battle_hardened_weapon", "7fb", 350, 40],
    ["weapon", "7bk", 300, 30],
  ]) {
    const item = createCraftedItem(native, recipe, base, 92, "barbarian");
    assert(isRequiredCraftAffix(item, "mp187"));
    assert(!canAddCraftAffix(affixById.get("mp668"), { ...item, affixes: [] }));
    if (recipe === "weapon") {
      assert(isRequiredCraftAffix(item, "ms165"));
      assert(!canAddCraftAffix(affixById.get("ms168"), { ...item, affixes: [] }));
    }
    for (const id of recipe === "weapon" ? ["mp264"] : ["mp264", "ms168", "mp419"]) {
      const affix = affixById.get(id);
      assert(canAddCraftAffix(affix, item), id);
      item.affixes.push(newAffix(affix));
    }
    while (item.affixes.length < 4) {
      const affix = itemAffixes.find((row) => canAddCraftAffix(row, item));
      assert(affix);
      item.affixes.push(newAffix(affix));
    }
    const stats = {
      ...affixStats(item),
    };
    const fixed = native.propertyStats(
      craftById.get(recipe).variants[0].definition,
      base,
      1
    );
    assert.equal(stats.item_maxdamage_percent + fixed.item_maxdamage_percent, expectedEd);
    assert.equal(
      (stats.item_fasterattackrate || 0) + (fixed.item_fasterattackrate || 0),
      expectedIas
    );
    assert.equal(missingCraftWeaponAffixes(item).length, 0);
    item.sockets = stats.item_numsockets || 0;
    const invalid = structuredClone(item);
    invalid.affixes = invalid.affixes.map((row) =>
      row.id === "mp187" ? newAffix(affixById.get("mp668")) : row
    );
    assert.equal(missingCraftWeaponAffixes(invalid)[0].name, "Vicious");
    const legacy = parsePlannerItem(invalid);
    assert.deepEqual(legacy.affixes, invalid.affixes, "Legacy craft remains repairable");
    const b = createBuild("barbarian");
    b.charms = [];
    b.stash = [{ ...invalid, stashPosition: 0 }];
    await assert.rejects(
      native.exportCharacter(b, saveOptions(b, "expansion")),
      (error) => error.code === "craftAffixes" && error.detail.includes("Vicious")
    );
    b.stash = [{ ...item, stashPosition: 0 }];
    const bytes = await native.exportCharacter(b, saveOptions(b, "expansion"));
    assert.equal(
      missingCraftWeaponAffixes(native.importCharacter(bytes).stash[0]).length,
      0
    );
  }
  const oldMissile = parsePlannerItem({
    ...missile,
    propertyValues: { 1: 40, 3: 60 },
  });
  assert.deepEqual(oldMissile.propertyValues, { 1: 40, 3: 60 });
  assert(
    itemPropertyLines(native, oldMissile, 90, "amazon").some((line) =>
      line.includes("60% Enhanced Damage")
    )
  );
  for (const patch of [
    { craftId: "missing" },
    { baseCode: "hax" },
    { quality: "rare" },
    { ethereal: true },
  ])
    assert.throws(() => parsePlannerItem({ ...amulet, ...patch }));
  const ready = complete(amulet);
  const rerolled = structuredClone(ready);
  const selectedAffixes = rerolled.affixes.map((row) => row.id);
  for (const roll of [0, 1]) {
    applyItemRoll(native, rerolled, roll, "sorceress");
    assert.deepEqual(itemRollState(native, rerolled), {
      min: roll === 0,
      max: roll === 1,
    });
    assert.deepEqual(
      rerolled.affixes.map((row) => row.id),
      selectedAffixes
    );
    for (const row of rerolled.affixes) {
      const definition = itemAffixes.find((affix) => affix.id === row.id);
      definition.mods.forEach((mod, index) => {
        if (mod.variable) assert.equal(row.values[index], roll ? mod.max : mod.min);
      });
    }
  }
  assert.equal(ready.affixes.length, 4);
  assert(
    !itemAffixes.some((affix) => canAddAffix(affix, ready)),
    "four affixes fill a crafted item"
  );
  assert.throws(() =>
    parsePlannerItem({ ...ready, affixes: [...ready.affixes, ready.affixes[0]] })
  );
  assert.equal(
    affixRequiredLevel(ready),
    Math.min(
      98,
      Math.max(
        ...ready.affixes.map(
          (row) => itemAffixes.find((a) => a.id === row.id).requiredLevel
        )
      ) + 22
    )
  );
  const build = createBuild("sorceress");
  build.equipment.amulet = ready;
  assert.deepEqual(decodeBuild(encodeBuild(build)), build);
  assert.equal(
    buildStats(build).bonuses.fcr,
    (ready.bonuses.fcr ?? 0) + (affixStats(ready).item_fastercastrate ?? 0)
  );
  const catalog = createItemCatalog(
    native,
    build,
    { key: "hero.amulet", owner: "hero", slot: "amulet" },
    []
  );
  assert(catalog.items.some((row) => row.craftId === "caster_amulet"));
  assert(
    !catalog.items.some((row) => row.craftId === "caster_belt"),
    "slot restrictions apply to recipes"
  );
  const constants = structuredClone(defaults);
  for (const [name, stat] of Object.entries(data.itemStatCost))
    constants.magical_properties[stat.id] = {
      ...constants.magical_properties[stat.id],
      s: name,
      sB: stat.savebits,
      sA: stat.saveadd,
      sP: stat.saveparambits,
      cB: stat.csvbits,
      dF: 0,
      e: Number(stat.encode ?? constants.magical_properties[stat.id]?.e ?? 0),
    };
  const { itemBonusLines } = await server.ssrLoadModule(
    "/src/utils/planner-item-presentation.ts"
  );
  function saveOptions(build, mode) {
    const options = { name: "CraftTest", gameMode: mode, choices: {}, rolls: {} };
    for (const entry of gameSaveEntries(build)) {
      options.choices[entry.key] = native.defaultChoice(entry, build);
      options.rolls[entry.key] = "planned";
    }
    return options;
  }
  const displayedExtras = new Set();
  let exports = 0;
  for (const craft of plannerCrafts) {
    for (const roll of [0, 1]) {
      for (const variant of craft.variants)
        for (const code of process.argv.includes("--all-bases")
          ? variant.bases
          : variant.bases.slice(0, 1)) {
          const value = createCraftedItem(native, craft.id, code, 99, "sorceress");
          value.ethereal = variant.ethereal;
          value.propertyRoll = roll;
          Object.assign(value, native.itemBonuses(value, "sorceress"));
          complete(value);
          assert.deepEqual(parsePlannerItem(value), value);
          const test = createBuild("sorceress");
          test.stash = [value];
          const mode = roll === 0 ? "expansion" : "rotw";
          const options = saveOptions(test, mode);
          const expected = native.propertyStats(native.itemDefinition(value), code, roll);
          for (const [key, n] of Object.entries(affixStats(value)))
            expected[key] = (expected[key] ?? 0) + n;
          const original = JSON.stringify(test);
          const result = await native.exportCharacter(test, options);
          const saved = await read(result, constants, {
            disableItemEnhancements: true,
            extendedStash: true,
          });
          const item = saved.items.find((item) => item.alt_position_id === 5);
          assert(item, craft.id);
          assert.equal(item.quality, 8, craft.id);
          assert.equal(item.type, code);
          const actual = new Map(
            item.magic_attributes.map((row) => [row.id, row.values])
          );
          for (const stat of [
            "item_fastercastrate",
            "maxmana",
            "maxhp",
            "strength",
            "dexterity",
            "item_allskills",
            "passive_fire_mastery",
            "passive_ltng_mastery",
          ])
            if (expected[stat])
              assert.equal(
                actual.get(data.itemStatCost[stat].id)?.[0],
                expected[stat],
                `${craft.id} ${stat}`
              );
          const importedBuild = (await native.importGameFile(result)).build;
          const imported = importedBuild.stash[0];
          assert.equal(imported.baseCode, code, craft.id);
          assert.equal(imported.quality, "crafted", craft.id);
          assert.equal(Boolean(imported.ethereal), variant.ethereal);
          assert.equal(imported.name, value.name);
          assert.equal(itemRequiredLevel(imported), itemRequiredLevel(value), craft.id);
          assert.equal(importedBuild.gameSave.mode, mode);
          for (const [stat, amount] of Object.entries(imported.importedStats.values)) {
            assert.equal(amount, expected[stat], `${craft.id} imported ${stat}`);
            if (displayedExtras.has(stat)) continue;
            const onlyStat = {
              ...imported,
              craftId: undefined,
              affixes: undefined,
              bonuses: {},
              classBonuses: {},
              importedStats: { ...imported.importedStats, values: { [stat]: amount } },
            };
            // Exercise the opaque fallback separately from a recovered recipe.
            const { nativeStatsSignature } = await server.ssrLoadModule(
              "/src/utils/planner-properties.ts"
            );
            onlyStat.importedStats.signature = nativeStatsSignature(onlyStat);
            for (const lang of ["en", "ru"]) {
              const lines = itemBonusLines(onlyStat, lang, native, 99);
              assert(
                lines.length > 0 &&
                  lines.every((line) => !/undefined|NaN|%[ds]|%\d/.test(line)),
                `${craft.id} missing tooltip for ${stat}: ${lines}`
              );
            }
            displayedExtras.add(stat);
          }
          const decoded = decodeBuild(encodeBuild(importedBuild));
          const second = await native.exportCharacter(
            decoded,
            saveOptions(decoded, mode)
          );
          const reread = await read(second, constants, {
            disableItemEnhancements: true,
            extendedStash: true,
          });
          const copy = reread.items.find((entry) => entry.alt_position_id === 5);
          assert.deepEqual(copy.magical_name_ids, item.magical_name_ids, craft.id);
          const effective = (rows) =>
            rows.filter(
              (row) => row.name !== "item_addclassskills" || row.values[1] !== 0
            );
          assert.deepEqual(
            effective(copy.magic_attributes),
            effective(item.magic_attributes),
            craft.id
          );
          if (["Unstoppable Ring", "Murderous Ring"].includes(craft.id)) {
            const lines = imported.craftId
              ? itemPropertyLines(native, imported, 99, "sorceress")
              : itemBonusLines(imported, "en", native, 99);
            const label =
              craft.id === "Unstoppable Ring"
                ? "Cannot Be Frozen"
                : `${expected.item_deadlystrike}% Deadly Strike`;
            assert(lines.includes(label), `${craft.id}: ${lines.join(", ")}`);
            assert(itemPropertyLines(native, value, 99, "sorceress").includes(label));
            const stat =
              craft.id === "Unstoppable Ring"
                ? "item_cannotbefrozen"
                : "item_deadlystrike";
            assert.equal(actual.get(data.itemStatCost[stat].id)?.[0], expected[stat]);
          }
          assert.equal(JSON.stringify(test), original, "export does not mutate a craft");
          assert(itemRequiredLevel(value) >= value.requiredLevel);
          exports++;
        }
    }
  }
  console.log(
    `Crafts: ${plannerCrafts.length} recipes, ${exports} crafted .d2s import/export round trips, fixed rolls, preferred affixes, limits, JSON/share and slot filters passed`
  );
} finally {
  await server.close();
}
