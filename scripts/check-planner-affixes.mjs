import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createServer } from "vite";
const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
try {
  const a = await server.ssrLoadModule("/src/utils/planner-affixes.ts");
  const p = await server.ssrLoadModule("/src/utils/planner.ts");
  const { itemRequiredLevel } = await server.ssrLoadModule(
    "/src/utils/planner-sockets.ts"
  );
  const { createGameSaveExporter } = await server.ssrLoadModule(
    "/src/utils/planner-game-save.ts"
  );
  const { definitionPropertyLines } = await server.ssrLoadModule(
    "/src/utils/planner-item-catalog.ts"
  );
  const bytes = await readFile(
    new URL("../public/data/planner-save/data.json", import.meta.url)
  );
  const data = JSON.parse(bytes),
    locale = JSON.parse(
      await readFile(new URL("../public/data/planner-save/strings.json", import.meta.url))
    );
  const generated = JSON.parse(
    await readFile(new URL("../src/shared/planner-affixes.json", import.meta.url))
  );
  assert.equal(
    generated.gameDataSha256,
    createHash("sha256").update(bytes).digest("hex")
  );
  assert.equal(
    data.magicPrefix.mp420.rare,
    undefined,
    "Blank Blizzless cells must not inherit vanilla flags"
  );
  assert.equal(
    data.magicPrefix.mp420.mod1min,
    undefined,
    "Socket param must not inherit a vanilla roll"
  );
  assert.equal(data.magicPrefix.mp667.itype2, undefined, "No inherited item types");
  const native = createGameSaveExporter(data, locale);
  // Socket-affix values are encoded in the item header, not magic_attributes.
  for (const [baseCode, prefix, sockets] of [
    ["spl", "mp419", 1],
    ["crs", "mp420", 3],
    ["crs", "mp421", 4],
    ["xkp", "mp420", 2],
  ]) {
    const item = {
      name: native.gd.items[baseCode].name,
      baseCode,
      quality: "magic",
      itemLevel: 99,
      requiredLevel: 1,
      sockets,
      bonuses: {},
      notes: "",
      affixes: [a.newAffix(a.affixById.get(prefix))],
    };
    item.affixes[0].values = a.affixById
      .get(prefix)
      .mods.map((mod) => (mod.variable ? sockets : 0));
    const suffix = a.itemAffixes.find(
      (row) => row.kind === "suffix" && a.canAddAffix(row, item)
    );
    assert(suffix);
    item.affixes.push(a.newAffix(suffix));
    item.name = a.magicItemName(item, item.name);
    const build = p.createBuild("barbarian");
    Object.assign(build, { level: 99, charms: [], equipment: {}, stash: [item] });
    const options = { name: "SocketAffix", choices: { "stash.0": baseCode }, rolls: {} };
    let bytes = await native.exportCharacter(build, options);
    const raw = native.readCharacter(bytes);
    assert.equal(raw.items[raw.profile.stash[0]].sockets, sockets);
    assert.equal(raw.items[raw.profile.stash[0]].stats.item_numsockets, undefined);
    for (let cycle = 0; cycle < 2; cycle++) {
      const restored = native.importCharacter(bytes);
      assert.deepEqual(restored.stash[0].affixes, item.affixes);
      assert.equal(restored.stash[0].name, item.name);
      assert.equal(restored.stash[0].sockets, sockets);
      bytes = await native.exportCharacter(
        p.parseBuild(JSON.parse(JSON.stringify(restored))),
        options
      );
    }
  }
  const base = {
    name: "Bone Visage",
    quality: "magic",
    baseCode: "uh9",
    itemLevel: 99,
    requiredLevel: 63,
    sockets: 0,
    notes: "",
    bonuses: {},
  };
  let cases = 0;
  for (const affix of a.itemAffixes) {
    for (const roll of [0, 0.5, 1]) {
      const row = {
        id: affix.id,
        values: affix.mods.map((m) =>
          m.variable ? Math.floor(m.min + (m.max - m.min) * roll) : 0
        ),
      };
      const stats = a.affixStats({ ...base, affixes: [row] });
      assert.deepEqual(
        stats,
        native.propertyStats(a.affixDefinition(affix, row.values), "", 1),
        affix.id
      );
      assert(
        definitionPropertyLines(native, a.affixDefinition(affix, row.values), 1, 90)
          .length,
        affix.id
      );
      cases++;
    }
  }
  const choose = (code, kind, item = base) =>
    a.itemAffixes.find(
      (f) =>
        f.kind === kind && a.canAddAffix(f, item) && f.mods.some((m) => m.code === code)
    );
  const defense = choose("ac%", "prefix"),
    life = choose("hp", "suffix");
  assert(defense && life);
  const magic = { ...base, affixes: [a.newAffix(defense), a.newAffix(life)] };
  assert.deepEqual(p.parsePlannerItem(magic).affixes, magic.affixes);
  assert.equal(a.itemAffixes.filter((f) => a.canAddAffix(f, magic)).length, 0);
  assert.throws(() =>
    p.parsePlannerItem({ ...magic, affixes: [...magic.affixes, a.newAffix(defense)] })
  );
  assert.throws(() => p.parsePlannerItem({ ...magic, quality: "normal" }));
  assert.throws(() =>
    p.parsePlannerItem({ ...magic, affixes: [{ id: "mp9999", values: [] }] })
  );
  for (const v of [-9999, 999999, 1.1, null, "1"])
    assert.throws(() =>
      p.parsePlannerItem({ ...magic, affixes: [{ id: defense.id, values: [v] }] })
    );
  assert.equal(a.affixLevel({ ...base, itemLevel: 1 }), 69);
  assert.equal(a.affixLevel({ ...base, baseCode: "ci3", itemLevel: 1 }), 99);
  assert(!a.canBeRare("cm3"));
  const six = { ...base, quality: "rare", affixes: [] };
  for (const kind of ["prefix", "suffix"])
    for (let i = 0; i < 3; i++) {
      const next = a.itemAffixes.find(
        (f) =>
          a.canAddAffix(f, six) &&
          f.kind === kind &&
          !f.mods.some((m) => m.code === "sock")
      );
      assert(next);
      six.affixes.push(a.newAffix(next));
    }
  assert.equal(p.parsePlannerItem(six).affixes.length, 6);
  assert(!a.itemAffixes.some((f) => a.canAddAffix(f, six)));
  // Blizzless permits Grandmaster's on Rare: flat ED is 300 + 200, not vanilla 450.
  const cruel = a.affixById.get("mp193"),
    grandmaster = a.affixById.get("mp264");
  assert(cruel.rare && grandmaster.rare);
  for (const [quality, affixes, expected] of [
    ["magic", [a.newAffix(cruel)], 300],
    ["rare", [a.newAffix(cruel), a.newAffix(grandmaster)], 500],
  ]) {
    const item = { ...base, baseCode: "crs", quality, affixes };
    assert.equal(a.affixStats(p.parsePlannerItem(item)).item_maxdamage_percent, expected);
    assert.equal(a.affixStats(item).item_mindamage_percent, expected);
    const invalid = structuredClone(item);
    invalid.affixes[0].values[0] = 301;
    assert.throws(() => p.parsePlannerItem(invalid));
  }
  assert.throws(() =>
    p.parsePlannerItem({
      ...base,
      baseCode: "crs",
      affixes: [a.newAffix(cruel), a.newAffix(grandmaster)],
    })
  );
  assert.throws(() =>
    p.parsePlannerItem({
      ...base,
      baseCode: "crs",
      quality: "rare",
      affixes: [a.newAffix(cruel), a.newAffix(a.affixById.get("mp668"))],
    })
  );
  for (const [baseCode, stat, magicMax, rareMax] of [
    ["jew", "item_maxdamage_percent", 40, 30],
    ["jew", "item_fasterattackrate", 15, 0],
    ["uth", "maxhp", 100, 60],
    ["uth", "item_armor_percent", 200, 200],
    ["rin", "dexterity", 20, 15],
    ["lgl", "item_addskill_tab#2", 3, 2],
  ])
    for (const [quality, expected] of [
      ["magic", magicMax],
      ["rare", rareMax],
    ]) {
      const pool = a.itemAffixes.filter((f) =>
        a.affixFits(f, { ...base, baseCode, quality })
      );
      assert.equal(
        Math.max(
          0,
          ...pool.map(
            (f) =>
              a.affixStats({
                ...base,
                baseCode,
                quality,
                affixes: [a.newAffix(f)],
              })[stat] ?? 0
          )
        ),
        expected,
        `${quality}/${baseCode}/${stat} maximum single affix`
      );
    }
  const jewel = { ...base, baseCode: "jew", quality: "rare", affixes: [] };
  assert.equal(a.affixCountLimit(jewel), 4);
  for (const kind of ["prefix", "prefix", "suffix", "suffix"]) {
    const next = a.itemAffixes.find((f) => f.kind === kind && a.canAddAffix(f, jewel));
    assert(next);
    jewel.affixes.push(a.newAffix(next));
  }
  assert.equal(p.parsePlannerItem(jewel).affixes.length, 4);
  assert(!a.itemAffixes.some((f) => a.canAddAffix(f, jewel)));
  const fifth = a.itemAffixes.find(
    (f) =>
      a.affixFits(f, jewel) &&
      !jewel.affixes.some(({ id }) => {
        const selected = a.affixById.get(id);
        return selected.kind === f.kind && selected.group === f.group;
      })
  );
  assert(fifth);
  assert.throws(() =>
    p.parsePlannerItem({ ...jewel, affixes: [...jewel.affixes, a.newAffix(fifth)] })
  );
  for (const [quality, count] of [
    ["magic", 2],
    ["rare", 1],
  ]) {
    const item = { ...base, quality, sockets: count, affixes: [] };
    assert.equal(a.affixSocketLimit(item), count);
    assert.equal(p.parsePlannerItem(item).sockets, count);
    assert.throws(() => p.parsePlannerItem({ ...item, sockets: count + 1 }));
  }
  const thresholdBuild = p.createBuild("barbarian");
  Object.assign(thresholdBuild, { charms: [], equipment: {}, level: 99 });
  const thresholdOptions = {
    name: "Thresholds",
    gameMode: "rotw",
    choices: { "stash.0": "crs" },
    rolls: {},
  };
  for (const [quality, prefixIds, sockets, ed] of [
    ["magic", ["mp193"], 2, 300],
    ["rare", ["mp193", "mp264", "mp419"], 2, 500],
    ["magic", ["mp421"], 4, 0],
  ]) {
    const item = {
      ...base,
      baseCode: "crs",
      name: quality === "rare" ? native.randomRareName("crs") : "Crystal Sword",
      quality,
      sockets,
      affixes: prefixIds.map((id) => a.newAffix(a.affixById.get(id))),
    };
    thresholdBuild.stash = [item];
    const bytes = await native.exportCharacter(thresholdBuild, thresholdOptions);
    const restored = native.importCharacter(bytes).stash[0];
    assert.equal(a.affixStats(restored).item_maxdamage_percent ?? 0, ed);
    assert.equal(restored.sockets, sockets);
    await assert.rejects(
      native.exportCharacter(
        { ...thresholdBuild, stash: [{ ...item, sockets: sockets + 1 }] },
        thresholdOptions
      ),
      (error) => error.code === "base" || error.message === "affix sockets"
    );
    if (a.affixSockets(item))
      await assert.rejects(
        native.exportCharacter(
          { ...thresholdBuild, stash: [{ ...item, sockets: 0 }] },
          thresholdOptions
        ),
        (error) => error.code === "base" || error.message === "affix sockets"
      );
  }
  const build = p.createBuild("paladin");
  build.equipment.head = magic;
  const blank = p.createBuild("paladin");
  assert.equal(
    p.buildStats(build).life - p.buildStats(blank).life,
    a.affixStats(magic).maxhp
  );
  build.mercenary.equipment.head = magic;
  build.stash = [magic];
  assert.equal(
    p.buildStats(build).life - p.buildStats(blank).life,
    a.affixStats(magic).maxhp,
    "Merc/stash excluded"
  );
  assert.deepEqual(p.decodeBuild(p.encodeBuild(build)), p.parseBuild(build));
  assert.equal(
    itemRequiredLevel(magic),
    Math.max(63, defense.requiredLevel, life.requiredLevel)
  );
  const skiller = {
    name: "Grand Charm",
    quality: "magic",
    baseCode: "cm3",
    itemLevel: 99,
    requiredLevel: 1,
    bonuses: {},
    notes: "",
    sockets: 0,
  };
  const skillAffix = a.itemAffixes.find(
    (f) =>
      a.affixFits(f, skiller) &&
      f.mods.some((m) => m.code === "skilltab" && m.param === 11)
  );
  assert(skillAffix);
  skiller.affixes = [a.newAffix(skillAffix)];
  build.equipment = {};
  build.charms = [{ ...skiller, id: "test", height: 3, position: 0 }];
  assert.equal(p.buildStats(build).treeBonuses[2], 1);
  assert.equal(p.buildStats(build).treeBonuses[0], 0);
  const grandCharms = [
    [
      { id: "mp252", values: [76, 10] },
      { id: "ms338", values: [45] },
    ],
    [
      { id: "mp252", values: [58, 8] },
      { id: "ms338", values: [42] },
    ],
    [
      { id: "mp252", values: [65, 10] },
      { id: "ms677", values: [3] },
    ],
    [a.newAffix(skillAffix), { id: "ms338", values: [45] }],
    [a.newAffix(a.affixById.get("mp430")), { id: "ms338", values: [45] }],
    [a.newAffix(a.affixById.get("mp491")), a.newAffix(a.affixById.get("ms334"))],
  ];
  const charmBuild = p.createBuild("barbarian");
  charmBuild.charms = grandCharms.map((affixes, position) => ({
    ...skiller,
    affixes,
    position,
    height: 3,
    id: `gc-${position}`,
  }));
  const charmChoices = Object.fromEntries(
    charmBuild.charms.map(({ id, baseCode }) => [`charm.${id}`, baseCode])
  );
  const exported = await native.exportCharacter(charmBuild, {
    name: "CharmTest",
    choices: charmChoices,
    rolls: {},
  });
  const imported = native.importCharacter(exported).charms;
  assert.equal(imported.length, grandCharms.length);
  imported.forEach((charm, index) => {
    const original = charmBuild.charms[index];
    assert.deepEqual(
      charm.affixes.map(({ id }) => id),
      original.affixes.map(({ id }) => id)
    );
    assert.deepEqual(a.affixStats(charm), a.affixStats(original));
    assert.deepEqual(charm.bonuses, {}, "Affix bonuses must only be counted once");
    assert.equal(itemRequiredLevel(charm), itemRequiredLevel(original));
    const prefix = original.affixes.find(
      ({ id }) => a.affixById.get(id).kind === "prefix"
    );
    const suffix = original.affixes.find(
      ({ id }) => a.affixById.get(id).kind === "suffix"
    );
    assert.equal(
      charm.name,
      `${a.affixById.get(prefix.id).name} Grand Charm ${a.affixById.get(suffix.id).name}`,
      "Imported names must resolve the same game strings as the affix editor"
    );
  });
  assert.deepEqual(imported[0].affixes, grandCharms[0]);
  assert.deepEqual(imported[1].affixes, grandCharms[1]);
  assert.equal(imported[4].name, "Acrobatic Grand Charm of Vita");
  assert.equal(imported[5].name, "Natural Grand Charm of Sustenance");
  assert.deepEqual(
    imported[0].affixes.flatMap(({ id, values }) =>
      definitionPropertyLines(
        native,
        a.affixDefinition(a.affixById.get(id), values),
        1,
        99
      )
    ),
    ["+76 to Attack Rating", "+10 to Maximum Damage", "+45 to Life"]
  );
  const sockets = a.itemAffixes.find(
    (f) => a.affixFits(f, base) && f.mods.some((m) => m.code === "sock" && m.max === 3)
  );
  assert(sockets);
  assert.throws(() => p.parsePlannerItem({ ...base, affixes: [a.newAffix(sockets)] }));
  assert.equal(
    p.parsePlannerItem({ ...base, sockets: 3, affixes: [a.newAffix(sockets)] }).sockets,
    3
  );
  // Socket limits depend on itemLevel (maxsock1 / maxsock25 / maxsock40).
  assert.equal(a.baseMaxSocketsForLevel("crs", 25), 3);
  assert.equal(a.baseMaxSocketsForLevel("crs", 26), 4);
  assert.equal(a.baseMaxSocketsForLevel("crs", 40), 4);
  assert.equal(a.baseMaxSocketsForLevel("crs", 41), 6);
  assert.equal(a.baseMaxSocketsForLevel("dr6", 25), 2);
  assert.equal(a.baseMaxSocketsForLevel("dr6", 26), 3);
  assert.equal(a.baseMaxSocketsForLevel("rin", 99), 0);
  assert.equal(a.baseMaxSocketsForLevel("amu", 99), 0);
  assert.throws(() =>
    p.parsePlannerItem({
      name: "Crystal Sword",
      quality: "normal",
      baseCode: "crs",
      itemLevel: 25,
      requiredLevel: 1,
      sockets: 4,
      bonuses: {},
      notes: "",
    })
  );
  assert.equal(
    p.parsePlannerItem({
      name: "Crystal Sword",
      quality: "normal",
      baseCode: "crs",
      itemLevel: 26,
      requiredLevel: 1,
      sockets: 4,
      bonuses: {},
      notes: "",
    }).sockets,
    4
  );
  // Automod level uses affixLevel(item), not raw itemLevel (Sacred Targe qlvl 63:
  // ilvl 74 -> alvl 49 < 50; ilvl 75 -> alvl 51 >= 50 for +35-45 All Res).
  const sacredTarge = {
    name: "Sacred Targe",
    quality: "normal",
    baseCode: "pab",
    requiredLevel: 47,
    bonuses: {},
    notes: "",
  };
  assert(
    !native
      .baseModifierOptions({ ...sacredTarge, itemLevel: 74 }, "automod")
      .some((row) => row.definition.prop1 === "res-all" && row.ranges[0].max === 45)
  );
  assert(
    native
      .baseModifierOptions({ ...sacredTarge, itemLevel: 75 }, "automod")
      .some((row) => row.definition.prop1 === "res-all" && row.ranges[0].max === 45)
  );
  console.log(
    `Affixes: ${a.itemAffixes.length} definitions, ${cases} property rolls; quality/type/group/count, level, sockets, automod alvl, JSON, summary, skill-tree bonuses and Grand Charm import passed.`
  );
} finally {
  await server.close();
}
