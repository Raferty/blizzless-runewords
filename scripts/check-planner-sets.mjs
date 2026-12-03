import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { createServer } from "vite";
const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const p = await server.ssrLoadModule("/src/utils/planner.ts"),
    n = await server.ssrLoadModule("/src/utils/planner-game-save.ts"),
    a = await server.ssrLoadModule("/src/utils/planner-advanced-stats.ts"),
    d = await server.ssrLoadModule("/src/utils/planner-damage.ts"),
    c = await server.ssrLoadModule("/src/utils/planner-item-catalog.ts");
  const { plannerClasses, plannerSkills } = await server.ssrLoadModule(
    "/src/shared/planner.ts"
  );
  const data = JSON.parse(await readFile("public/data/planner-save/data.json")),
    codec = n.createGameSaveExporter(
      data,
      JSON.parse(await readFile("public/data/planner-save/strings.json"))
    );
  const ids = new Map(
    Object.values(data.skills).map((r) => [r.skill.toLowerCase(), r.id])
  );
  let fields = 0;
  for (const [table, sha] of [
    ["setItems", "ecdf7586b04043486a37045ab1391c5d713567b564e7e295d7c59f1367236ae9"],
    ["sets", "67f842a228bda5d0f0bedc75ecb8f89133b41c26067adad5fbbf254f2c7ce232"],
  ]) {
    const bytes = gunzipSync(
      await readFile(new URL("./fixtures/planner/" + table + ".txt.gz", import.meta.url))
    );
    assert.equal(createHash("sha256").update(bytes).digest("hex"), sha);
    const [header, ...lines] = bytes
        .toString("utf8")
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/),
      cols = header.split("\t").map((k) => k.toLowerCase().replace(/[^a-z0-9]/g, ""));
    const rows = new Map(
      lines
        .filter((l) => l.trim())
        .map((l) => {
          const cells = l.split("\t"),
            row = Object.fromEntries(cols.map((k, i) => [k, cells[i] ?? ""]));
          return [row.index, row];
        })
    );
    for (const record of Object.values(data[table])) {
      const row = rows.get(record.index);
      assert(row, record.index);
      for (const [k, v] of Object.entries(row)) {
        if (
          !/^(a?(prop|par|min|max)\d+[ab]?|f(code|param|min|max)\d+|p(code|param|min|max)\d+[ab]|id|index|set|item|lvlreq|addfunc|uiclass)$/.test(
            k
          )
        )
          continue;
        const expected = /^a?par\d/.test(k) ? (ids.get(v.toLowerCase()) ?? v) : v;
        assert.equal(
          String(
            /^a?par\d/.test(k)
              ? (ids.get(String(record[k] ?? "").toLowerCase()) ?? record[k] ?? "")
              : (record[k] ?? "")
          ),
          String(expected) === "0" && record[k] === undefined ? "" : String(expected),
          `${record.index} ${k}`
        );
        fields++;
      }
    }
  }
  const classByNative = {
    ama: "amazon",
    sor: "sorceress",
    nec: "necromancer",
    pal: "paladin",
    bar: "barbarian",
    dru: "druid",
    ass: "assassin",
    war: "warlock",
  };
  const typeHas = (code, wanted, seen = new Set()) => {
    if (code === wanted) return true;
    if (!code || seen.has(code)) return false;
    seen.add(code);
    return ["equiv1", "equiv2"].some((k) =>
      typeHas(data.itemTypes[code]?.[k], wanted, seen)
    );
  };
  const make = (key, classId) => {
    const r = data.setItems[key],
      i = {
        name: r.index,
        catalogId: key,
        baseCode: r.item,
        quality: "set",
        itemLevel: 99,
        requiredLevel: 1,
        bonuses: {},
        notes: "",
      };
    c.applyItemRoll(codec, i, 1, classId);
    return i;
  };
  const assemble = (name, members, mask) => {
    const classId = classByNative[data.sets[name].uiclass] ?? "paladin",
      b = p.createBuild(classId);
    b.level = 99;
    b.charms = [];
    b.attributes = { strength: 300, dexterity: 200, vitality: 0, energy: 0 };
    b.skills = Object.fromEntries(
      plannerSkills.filter((s) => s.classId === classId).map((s) => [s.id, 1])
    );
    for (const [key, r] of members.filter((_, i) => mask & (1 << i))) {
      const type = codec.gd.items[r.item].type,
        has = (t) => typeHas(type, t);
      let slot = has("amul")
        ? "amulet"
        : has("ring")
          ? b.equipment.ringLeft
            ? "ringRight"
            : "ringLeft"
          : has("tors")
            ? "armor"
            : has("boot")
              ? "boots"
              : has("glov")
                ? "gloves"
                : has("belt")
                  ? "belt"
                  : has("shld")
                    ? "offHand"
                    : has("helm") || has("circ")
                      ? "head"
                      : b.equipment.mainHand
                        ? "offHand"
                        : "mainHand";
      assert(!b.equipment[slot], name + " slot " + slot);
      b.equipment[slot] = make(key, classId);
    }
    return b;
  };
  let cases = 0;
  const failures = [];
  for (const name of Object.keys(data.sets)) {
    const members = Object.entries(data.setItems).filter(([, r]) => r.set === name);
    for (let mask = 0; mask < 2 ** members.length; mask++) {
      const b = assemble(name, members, mask),
        s = p.buildStats(b, codec),
        advanced = a.advancedBuildStats(b, codec, "en").stats,
        ctx = d.skillCalculationContext(codec, b);
      try {
        assert.equal(
          s.items.length,
          Object.keys(b.equipment).length,
          name + " all pieces equip"
        );
        for (const [key, stat] of [
          ["allSkills", "item_allskills"],
          ["fcr", "item_fastercastrate"],
          ["fhr", "item_fastergethitrate"],
          ["ias", "item_fasterattackrate"],
          ["frw", "item_fastermovevelocity"],
          ["magicFind", "item_magicbonus"],
          ["fireResist", "fireresist"],
          ["coldResist", "coldresist"],
          ["lightningResist", "lightresist"],
          ["poisonResist", "poisonresist"],
        ])
          assert.equal(
            s.bonuses[key],
            advanced[stat] ?? 0,
            name + " " + mask + " " + key
          );
        for (const skill of plannerSkills.filter((skill) => skill.classId === b.classId))
          assert.equal(
            ctx.rank(skill.id),
            1 +
              s.skillBonus +
              s.treeBonuses[skill.tree] +
              (s.socketSkillBonuses[skill.id] ?? 0),
            name + " skill tree " + skill.id
          );
        const classIndex = plannerClasses.findIndex((c) => c.id === b.classId),
          classStat = "item_addclassskills#" + classIndex;
        assert.equal(
          ctx.stats[classStat] ?? 0,
          s.classSkills,
          name + " class skill projection"
        );
        for (const stat of [
          "item_allskills",
          "item_fastercastrate",
          "item_fastergethitrate",
          "fireresist",
          "coldresist",
          "lightresist",
          "poisonresist",
        ])
          assert.equal(
            ctx.stats[stat] ?? 0,
            advanced[stat] ?? 0,
            name + " calculation " + stat
          );
        for (const [key, max] of [
          ["fireResist", "maxfireresist"],
          ["coldResist", "maxcoldresist"],
          ["lightningResist", "maxlightresist"],
          ["poisonResist", "maxpoisonresist"],
        ])
          assert.equal(
            s.resists.find((r) => r.key === key).cap,
            Math.min(95, 75 + (advanced[max] ?? 0)),
            name + " maximum resistance"
          );
      } catch (e) {
        failures.push(e.message);
      }
      cases++;
    }
  }
  assert.deepEqual(failures, []);
  // Known Blizzless set effects, independent of the shared aggregation path.
  const talMembers = Object.entries(data.setItems).filter(
      ([, r]) => r.set === "Tal Rasha's Wrappings"
    ),
    tal = assemble("Tal Rasha's Wrappings", talMembers, 31);
  assert.equal(p.buildStats(tal, codec).bonuses.fcr, 50);
  assert.equal(p.buildStats(tal, codec).classSkills, 6);
  assert.equal(p.buildStats(tal, codec).bonuses.fireResist, 105);
  assert.equal(d.skillCalculationContext(codec, tal).stats.passive_fire_pierce, 15);
  tal.equipment.swapMain = {
    name: "Sword",
    quality: "normal",
    baseCode: "crs",
    requiredLevel: 1,
    itemLevel: 99,
    bonuses: {},
    notes: "",
  };
  tal.weaponSet = 1;
  assert.equal(p.buildStats(tal, codec).bonuses.fcr, 30);
  assert.equal(p.buildStats(tal, codec).classSkills, 2);
  const civerbMembers = Object.entries(data.setItems).filter(
      ([, r]) => r.set === "Civerb's Vestments"
    ),
    cv = assemble("Civerb's Vestments", civerbMembers, 7);
  assert.equal(p.buildStats(cv, codec).bonuses.allSkills, 1);
  assert.equal(p.buildStats(cv, codec).bonuses.fireResist, 30);
  const supported = assemble("Civerb's Vestments", civerbMembers, 7);
  supported.attributes = { strength: 22, dexterity: 0, vitality: 0, energy: 0 };
  supported.equipment.armor = {
    name: "Splint Mail",
    baseCode: "spl",
    quality: "normal",
    requiredLevel: 1,
    bonuses: {},
    notes: "",
  };
  assert.equal(p.buildStats(supported, codec).attributes.strength, 62);
  assert(
    p.buildStats(supported, codec).items.includes(supported.equipment.armor),
    "Full Civerb strength enables the other armor"
  );
  delete supported.equipment.mainHand;
  assert(
    !p.buildStats(supported, codec).items.includes(supported.equipment.armor),
    "Losing the set removes its attribute support"
  );
  const arcanna = assemble(
    "Arcanna's Tricks",
    Object.entries(data.setItems).filter(([, row]) => row.set === "Arcanna's Tricks"),
    15
  );
  const arcannaAttack = d
    .calculateBuildDamage(codec, arcanna)
    .rows[0].parts.find((part) => part.element === "physical");
  assert.deepEqual(
    [arcannaAttack.min, arcannaAttack.max],
    [172, 401],
    "Arcanna's conditional 250 ED multiplies the weapon base, separately from strength"
  );
  assert(
    a
      .advancedBuildStats(arcanna, codec, "en")
      .groups.flatMap((group) => group.rows)
      .some((row) => row.key.startsWith("item_maxdamage_percent@") && row.amount === 250),
    "Conditional weapon ED is displayed on its weapon"
  );
  const standalone = p.createBuild("barbarian");
  standalone.charms = [];
  standalone.level = 99;
  standalone.attributes.strength = 300;
  standalone.equipment.mainHand = make("set075", "barbarian");
  assert.equal(data.setItems.set075.set, "Immortal King's Stone Crusher");
  assert(p.buildStats(standalone, codec).items.includes(standalone.equipment.mainHand));
  const ring = p.createBuild("paladin");
  ring.charms = [];
  ring.level = 99;
  ring.equipment.ringLeft = make("set052", "paladin");
  ring.equipment.ringRight = make("set052", "paladin");
  assert.equal(p.buildStats(ring, codec).bonuses.life, 40);
  assert.equal(a.advancedBuildStats(ring, codec, "en").stats.item_tohit_perlevel ?? 0, 0);
  const before = p.buildStats(ring, codec);
  ring.stash.push(make("set053", "paladin"));
  assert.deepEqual(p.buildStats(ring, codec).setBonuses, before.setBonuses);
  console.log(
    JSON.stringify({
      sets: 36,
      setItems: 140,
      sourceFields: fields,
      combinations: cases,
      projections: "summary/damage/advanced",
      talCasterFCR: 50,
      talClassSkills: 6,
      civerbAllSkills: 1,
      weaponSwap: true,
      duplicateRings: true,
      stashExcluded: true,
    })
  );
} finally {
  await server.close();
}
