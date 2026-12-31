import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { createPinia, setActivePinia } from "pinia";
import { read } from "@d2runewizard/d2s";
import { constants as defaults } from "@d2runewizard/d2s/lib/data/versions/105_constant_data.js";
const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
try {
  const p = await server.ssrLoadModule("/src/utils/planner.ts");
  const n = await server.ssrLoadModule("/src/utils/planner-game-save.ts");
  const { applyItemRoll } = await server.ssrLoadModule(
    "/src/utils/planner-item-catalog.ts"
  );
  const { inheritRunewordBase } = await server.ssrLoadModule(
    "/src/utils/planner-base-skills.ts"
  );
  const { plannerSkills } = await server.ssrLoadModule("/src/shared/planner.ts");
  const { useRunewordsStore } = await server.ssrLoadModule("/src/store/runewords.ts");
  setActivePinia(createPinia());
  const words = useRunewordsStore().sortedRunewords;
  const data = JSON.parse(await readFile("public/data/planner-save/data.json")),
    codec = n.createGameSaveExporter(
      data,
      JSON.parse(await readFile("public/data/planner-save/strings.json"))
    ),
    constants = structuredClone(defaults);
  for (const [name, s] of Object.entries(data.itemStatCost))
    constants.magical_properties[s.id] = {
      ...constants.magical_properties[s.id],
      s: name,
      sB: s.savebits,
      sA: s.saveadd,
      sP: s.saveparambits,
      cB: s.csvbits,
      e: s.encode ?? constants.magical_properties[s.id]?.e,
    };
  let cases = 0;
  for (const [classId, wordName, type, preferred, skillNames, tab] of [
    ["sorceress", "Leaf", "staf", "sst", ["Fire Ball"]],
    ["paladin", "Holy Thunder", "scep", "wsp", ["Holy Shock"]],
    ["necromancer", "White", "wand", "bwn", ["Bone Spear"]],
    ["barbarian", "Delirium", "phlm", null, ["Battle Orders", "Shout", "Battle Command"]],
    ["druid", "Metamorphosis", "pelt", null, ["Fury"]],
    ["assassin", "Chaos", "h2h2", "7ar", ["Lightning Sentry"]],
    ["amazon", "Faith", "abow", "amc", [], 0],
    ["warlock", "Rhyme", "grim", null, ["Abyss"]],
  ]) {
    const word = words.find((w) => w.name.en === wordName);
    assert(word, wordName);
    const build = { ...p.createBuild(classId), charms: [] };
    let item = {
      name: wordName,
      quality: "runeword",
      runewordId: word.id,
      baseKind: ["pelt", "phlm"].includes(type)
        ? "armor"
        : type === "grim"
          ? "shield"
          : "weapon",
      requiredLevel: word.level,
      itemLevel: 99,
      bonuses: {},
      notes: "",
      propertyRoll: 1,
    };
    const choices = codec.choices({ key: "stash.0", owner: "stash", item }, build);
    const base =
      choices.find((c) => c.base === preferred) ||
      choices.find((c) => codec.gd.items[c.base].type === type);
    assert(base, `${classId} ${wordName} base`);
    item.baseCode = base.base;
    if (skillNames.length)
      item.baseSkills = Object.fromEntries(
        skillNames.map((name) => {
          const skill = plannerSkills.find(
            (s) => s.classId === classId && s.name.en === name
          );
          assert(skill, `${classId} ${name}`);
          return [skill.id, 3];
        })
      );
    if (tab !== undefined) item.baseSkillTab = { tab, value: 3 };
    const blank = { ...item, quality: "normal", ethereal: true };
    delete blank.runewordId;
    const replacement = { ...item };
    delete replacement.baseCode;
    delete replacement.baseSkills;
    delete replacement.baseSkillTab;
    inheritRunewordBase(
      replacement,
      blank,
      choices.map((row) => row.base)
    );
    assert.equal(
      replacement.baseCode,
      blank.baseCode,
      `${classId}: keeps chosen runeword base`
    );
    assert.equal(replacement.ethereal, true);
    assert.deepEqual(replacement.baseSkills, blank.baseSkills);
    assert.deepEqual(replacement.baseSkillTab, blank.baseSkillTab);
    if (blank.baseSkills) assert.notEqual(replacement.baseSkills, blank.baseSkills);
    if (blank.baseSkillTab) assert.notEqual(replacement.baseSkillTab, blank.baseSkillTab);
    const incompatible = { ...replacement };
    inheritRunewordBase(
      incompatible,
      { ...blank, baseCode: "hax" },
      choices.map((row) => row.base).filter((code) => code !== "hax")
    );
    assert.deepEqual(
      incompatible,
      replacement,
      "Unrelated bases are not carried to runewords"
    );
    Object.assign(item, codec.itemBonuses(item, classId));
    const inherent = structuredClone({ skills: item.baseSkills, tab: item.baseSkillTab });
    for (const preset of [0, 1]) {
      applyItemRoll(codec, item, preset, classId);
      assert.deepEqual(
        { skills: item.baseSkills, tab: item.baseSkillTab },
        inherent,
        "Roll presets keep base skills and automods"
      );
    }
    item = p.parsePlannerItem(item);
    build.stash = [item];
    assert.deepEqual(p.decodeBuild(p.encodeBuild(build)), build);
    let current = build;
    for (let cycle = 0; cycle < 3; cycle++) {
      const options = {
        name: "BaseSkills",
        choices: Object.fromEntries(
          n.gameSaveEntries(current).map((e) => [e.key, codec.defaultChoice(e, current)])
        ),
        rolls: {},
      };
      const bytes = await codec.exportCharacter(current, options);
      const raw = await read(bytes, constants, {
        disableItemEnhancements: true,
        extendedStash: true,
      });
      const actual = raw.items[0];
      assert.equal(bytes[248], 3);
      for (const [id, value] of Object.entries(item.baseSkills || {}))
        assert(
          actual.magic_attributes.some(
            (s) =>
              s.id === data.itemStatCost.item_singleskill.id &&
              s.values[0] === Number(id) &&
              s.values[1] === value
          ),
          `${classId} base skill written separately from runeword`
        );
      if (tab !== undefined)
        assert(
          actual.magic_attributes.some(
            (s) =>
              s.id === data.itemStatCost.item_addskill_tab.id &&
              s.values[0] === tab &&
              s.values.at(-1) === 3
          )
        );
      current = codec.importCharacter(bytes);
      assert.deepEqual(
        current.stash[0].baseSkills,
        item.baseSkills,
        `${classId} staff skills survive cycle ${cycle}`
      );
      assert.deepEqual(
        current.stash[0].baseSkillTab,
        item.baseSkillTab,
        `${classId} auto skill tab survives cycle ${cycle}`
      );
      cases++;
    }
    const invalid = {
      ...item,
      baseSkills: { [plannerSkills.find((s) => s.classId !== classId).id]: 3 },
    };
    assert.throws(() => p.parsePlannerItem(invalid));
    if (item.baseSkills) {
      const id = Object.keys(item.baseSkills)[0];
      assert.throws(() => p.parsePlannerItem({ ...item, baseSkills: { [id]: 4 } }));
    }
    assert.throws(() =>
      p.parsePlannerItem({ ...item, baseCode: "crs", baseSkillTab: { tab: 0, value: 3 } })
    );
  }
  // A magic class helm has both random affixes and native staffmods. Keep the
  // skill-tab prefix separate so reimported combat calculations do not lose it.
  const damage = await server.ssrLoadModule("/src/utils/planner-damage.ts");
  let magicBuild = p.createBuild("barbarian");
  magicBuild.level = 99;
  magicBuild.charms = [];
  magicBuild.attributes.strength = 100;
  magicBuild.skills = { 130: 1, 137: 1, 138: 1, 146: 1, 149: 1, 154: 20 };
  magicBuild.equipment = {
    head: {
      name: "Echoing Savage Helmet of the Whale",
      quality: "magic",
      baseCode: "ba9",
      itemLevel: 99,
      requiredLevel: 45,
      bonuses: {},
      notes: "",
      affixes: [
        { id: "mp488", values: [0] },
        { id: "ms319", values: [100] },
      ],
      baseSkills: { 138: 3, 149: 3, 154: 3 },
      sockets: 2,
      socketedItems: ["r32", "r13"],
    },
  };
  for (let cycle = 0; cycle < 3; cycle++) {
    const bytes = await codec.exportCharacter(magicBuild, {
      name: "JumperCheck",
      choices: Object.fromEntries(
        n
          .gameSaveEntries(magicBuild)
          .map((entry) => [entry.key, codec.defaultChoice(entry, magicBuild)])
      ),
      rolls: {},
    });
    const independent = await read(bytes, constants, {
      disableItemEnhancements: true,
      extendedStash: true,
    });
    const helm = independent.items.find((item) => item.type === "ba9");
    assert(
      helm.magic_attributes.some(
        (stat) =>
          stat.id === data.itemStatCost.item_addskill_tab.id &&
          stat.values[0] === 2 &&
          stat.values[1] === 4 &&
          stat.values.at(-1) === 3
      )
    );
    magicBuild = codec.importCharacter(bytes);
    assert.deepEqual(magicBuild.equipment.head.affixes, [
      { id: "mp488", values: [0] },
      { id: "ms319", values: [100] },
    ]);
    assert.deepEqual(magicBuild.equipment.head.baseSkills, { 138: 3, 149: 3, 154: 3 });
    assert.deepEqual(magicBuild.equipment.head.socketedItems, ["r32", "r13"]);
    assert.equal(p.buildStats(magicBuild, codec).bonuses.life, 100);
    assert.equal(p.buildStats(magicBuild, codec).bonuses.fhr, 20);
    assert.equal(damage.skillCalculationContext(codec, magicBuild).rank(154), 26);
    cases++;
  }
  // Staffmod tier/ilvl, item-type (itypea1), and auto-skilltab alvl/rare incompatibilities.
  const basePelt = {
    name: "Communal Alpha Helm",
    quality: "magic",
    baseCode: "dr6",
    itemLevel: 99,
    requiredLevel: 45,
    bonuses: {},
    notes: "",
    sockets: 2,
    affixes: [{ id: "mp495", values: [0] }],
  };
  assert.deepEqual(
    p.parsePlannerItem({ ...basePelt, baseSkills: { 233: 3, 243: 3 } }).baseSkills,
    { 233: 3, 243: 3 }
  );
  // Tier 2 Werebear (228) cannot spawn at ilvl 37+ (so never alongside Communal on Alpha Helm).
  assert.throws(() =>
    p.parsePlannerItem({ ...basePelt, baseSkills: { 228: 3, 233: 3, 243: 3 } })
  );
  // At ilvl 36, Werebear + Maul + Shock Wave can coexist, but Communal (alvl 60) and T6 Armageddon cannot.
  const lowPelt = { ...basePelt, itemLevel: 36, affixes: [] };
  assert.deepEqual(
    p.parsePlannerItem({ ...lowPelt, baseSkills: { 228: 3, 233: 3, 243: 3 } }).baseSkills,
    { 228: 3, 233: 3, 243: 3 }
  );
  assert.throws(() =>
    p.parsePlannerItem({ ...lowPelt, baseSkills: { 249: 3 } })
  );
  assert.throws(() =>
    p.parsePlannerItem({ ...lowPelt, affixes: [{ id: "mp495", values: [0] }] })
  );
  // Item-type restrictions (skills.txt itypea1): Smite/Holy Shield on scepters,
  // Poison Dagger on wands/heads, weapon combat skills on barb helms, weapon skills on grimoires.
  for (const [baseCode, badSkill, goodSkill, itemLevel] of [
    ["wsp", 97, 106, 20],
    ["wsp", 117, 118, 99],
    ["bwn", 73, 74, 20],
    ["ne1", 73, 74, 20],
    ["ba9", 147, 149, 99],
    ["ba9", 151, 154, 99],
    ["wa1", 385, 373, 10],
    ["wa1", 389, 387, 99],
    ["wa1", 392, 402, 99],
  ]) {
    const sample = {
      name: "Test",
      quality: "normal",
      baseCode,
      itemLevel,
      requiredLevel: 1,
      bonuses: {},
      notes: "",
    };
    assert.throws(
      () => p.parsePlannerItem({ ...sample, baseSkills: { [badSkill]: 3 } }),
      `${baseCode} must reject skill ${badSkill}`
    );
    assert.deepEqual(
      p.parsePlannerItem({ ...sample, baseSkills: { [goodSkill]: 3 } }).baseSkills,
      { [goodSkill]: 3 }
    );
  }
  // Warlock daggers (knif) DO match weap/mele, so weapon skills like Hex: Purge are allowed.
  assert.deepEqual(
    p.parsePlannerItem({
      name: "Kris",
      quality: "normal",
      baseCode: "7kr",
      itemLevel: 41,
      requiredLevel: 1,
      bonuses: {},
      notes: "",
      baseSkills: { 389: 3 },
    }).baseSkills,
    { 389: 3 }
  );
  // Auto-skilltab: Amazon +3 Bow (alvl 60) is magic/normal-only (forbidden on rare/crafted) and uses alvl.
  const amaBow = {
    name: "Stag Bow",
    quality: "normal",
    baseCode: "am1",
    itemLevel: 69,
    requiredLevel: 1,
    bonuses: {},
    notes: "",
  };
  assert.deepEqual(
    p.parsePlannerItem({ ...amaBow, baseSkillTab: { tab: 0, value: 3 } }).baseSkillTab,
    { tab: 0, value: 3 }
  );
  // Stag Bow qlvl 18 -> alvl = ilvl - 9; ilvl 68 gives alvl 59 < 60.
  assert.throws(() =>
    p.parsePlannerItem({ ...amaBow, itemLevel: 68, baseSkillTab: { tab: 0, value: 3 } })
  );
  assert.throws(() =>
    p.parsePlannerItem({ ...amaBow, quality: "rare", baseSkillTab: { tab: 0, value: 3 } })
  );
  assert.deepEqual(
    p.parsePlannerItem({ ...amaBow, quality: "rare", baseSkillTab: { tab: 0, value: 2 } })
      .baseSkillTab,
    { tab: 0, value: 2 }
  );
  console.log(
    `Base skill mods: 8 classes / ${cases} independent native roundtrips, separate runeword/base blocks, tier/ilvl, itypea1 and skilltab validation passed.`
  );
} finally {
  await server.close();
}
