import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { read } from "@d2runewizard/d2s";
import { constants } from "@d2runewizard/d2s/lib/data/versions/105_constant_data.js";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const p = await server.ssrLoadModule("/src/utils/planner.ts");
  const n = await server.ssrLoadModule("/src/utils/planner-game-save.ts");
  const { plannerClasses } = await server.ssrLoadModule("/src/shared/planner.ts");
  const codec = n.createGameSaveExporter(
    JSON.parse(await readFile("public/data/planner-save/data.json")),
    JSON.parse(await readFile("public/data/planner-save/strings.json"))
  );
  const sections = ["normal", "nm", "hell"];
  const difficulties = ["normal", "nightmare", "hell"];
  const quests = {
    act_i: [
      "den_of_evil",
      "sisters_burial_grounds",
      "tools_of_the_trade",
      "the_search_for_cain",
      "the_forgotten_tower",
      "sisters_to_the_slaughter",
    ],
    act_ii: [
      "radaments_lair",
      "the_horadric_staff",
      "tainted_sun",
      "arcane_sanctuary",
      "the_summoner",
      "the_seven_tombs",
    ],
    act_iii: [
      "lam_esens_tome",
      "khalims_will",
      "blade_of_the_old_religion",
      "the_golden_bird",
      "the_blackened_temple",
      "the_guardian",
    ],
    act_iv: ["the_fallen_angel", "terrors_end", "hellforge"],
    act_v: [
      "siege_on_harrogath",
      "rescue_on_mount_arreat",
      "prison_of_ice",
      "betrayal_of_harrogath",
      "rite_of_passage",
      "eve_of_destruction",
    ],
  };
  const rewards = {
    den_of_evil: "den",
    radaments_lair: "radament",
    lam_esens_tome: "lamEsen",
    the_golden_bird: "goldenBird",
    the_fallen_angel: "izual",
    prison_of_ice: "anya",
  };
  const exportBuild = (build, mode = "rotw") =>
    codec.exportCharacter(build, {
      name: "QuestCheck",
      choices: {},
      rolls: {},
      gameMode: mode,
    });
  let exports = 0;
  for (const character of plannerClasses) {
    for (const mode of character.id === "warlock" ? ["rotw"] : ["rotw", "expansion"]) {
      for (const policy of ["all", "none", "mixed"]) {
        const build = p.createBuild(character.id);
        build.charms = [];
        build.level = 90;
        for (const [index, difficulty] of difficulties.entries())
          for (const [i, key] of Object.keys(build.quests[difficulty]).entries())
            build.quests[difficulty][key] =
              policy === "all" || (policy === "mixed" && (index + i) % 2 === 0);
        const before = JSON.stringify(build);
        const bytes = await exportBuild(build, mode);
        const saved = await read(bytes, constants, {
          disableItemEnhancements: true,
          extendedStash: true,
        });
        assert.equal(saved.header.progression, 15);
        assert.equal(saved.attributes.unused_stats, p.attributeBudget(build));
        assert.equal(saved.attributes.unused_skill_points, p.skillBudget(build));
        for (const [index, difficulty] of difficulties.entries()) {
          const actual = saved.header[`quests_${sections[index]}`];
          for (const [act, names] of Object.entries(quests)) {
            assert.equal(actual[act].introduced, true);
            assert.equal(actual[act].completed, true);
            for (const quest of names) {
              const complete = rewards[quest]
                ? build.quests[difficulty][rewards[quest]]
                : true;
              assert.equal(
                actual[act][quest].is_completed,
                complete,
                `${character.id}/${mode}/${policy}/${difficulty}/${quest}`
              );
              assert.equal(Boolean(actual[act][quest].closed), complete, quest);
              assert.equal(
                actual[act][quest].is_requirement_completed,
                false,
                `${quest} reward must not be pending`
              );
            }
          }
          const cain = actual.act_i.the_search_for_cain;
          assert.equal(cain.unk4, true, "Tristram entered");
          assert(!cain.unk10, "Cow King not killed");
          assert(!cain.unk14, "Cain rescued by player, not by rogues");
          assert.equal(
            Boolean(actual.act_v.prison_of_ice.consumed_scroll),
            build.quests[difficulty].anya
          );
        }
        assert.deepEqual(codec.importCharacter(bytes).quests, build.quests);
        assert.equal(JSON.stringify(build), before);
        exports++;
      }
    }
  }
  // A real imported character must not be advanced or lose intermediate flags.
  const build = p.createBuild("barbarian");
  build.level = 90;
  build.charms = [];
  const original = await exportBuild(build);
  const header = new DataView(original.buffer, original.byteOffset, original.byteLength);
  for (let difficulty = 0; difficulty < 3; difficulty++) {
    const start = 413 + 96 * difficulty;
    header.setUint16(start + 8, 0x0014 + difficulty * 0x100, true);
    header.setUint16(start + 36, 0x0024, true);
    header.setUint16(start + 62, 0x8a35, true);
    header.setUint16(start + 94, 0x4231, true);
    header.setUint16(start + 14, 0, true);
  }
  original[21] = 7;
  header.setUint32(12, n.saveChecksum(original), true);
  let imported = codec.importCharacter(original);
  const expected = original.slice(413, 701);
  assert.equal(imported.nativeState.questFlags.length, 576);
  assert.equal(imported.nativeState.progression, 7);
  assert.deepEqual(
    p.decodeBuild(p.encodeBuild(imported)).nativeState,
    imported.nativeState
  );
  for (let cycle = 0; cycle < 3; cycle++) {
    const bytes = await exportBuild(imported);
    assert.deepEqual(bytes.slice(413, 701), expected);
    assert.equal(bytes[21], 7);
    imported = codec.importCharacter(bytes);
  }
  imported.quests.hell.anya = false;
  const changed = await exportBuild(imported);
  const expectedChange = expected.slice();
  const view = new DataView(expectedChange.buffer);
  view.setUint16(2 * 96 + 74, view.getUint16(2 * 96 + 74, true) & ~0x81, true);
  assert.deepEqual(changed.slice(413, 701), expectedChange);
  const changedRead = await read(changed, constants, {
    disableItemEnhancements: true,
    extendedStash: true,
  });
  assert.equal(changedRead.header.quests_hell.act_v.prison_of_ice.is_completed, false);
  assert(!changedRead.header.quests_hell.act_v.prison_of_ice.consumed_scroll);
  for (const questFlags of ["", "0".repeat(574), "g".repeat(576)])
    assert.throws(
      () =>
        p.parseBuild({
          ...imported,
          nativeState: { ...imported.nativeState, questFlags },
        }),
      /quest flags|length/
    );
  assert.throws(() =>
    p.parseBuild({
      ...imported,
      nativeState: { ...imported.nativeState, progression: 256 },
    })
  );
  console.log(
    `Quests: ${exports} exports / 8 classes / 2 modes; 27 campaign quests, Cain/Tristram, Anya scroll, selected rewards and 3 native progress roundtrips passed.`
  );
} finally {
  await server.close();
}
