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
        difficulties.forEach((difficulty, index) => {
          build.socketRewards[difficulty] =
            policy === "all" || (policy === "mixed" && index % 2 === 0);
        });
        const before = JSON.stringify(build);
        const bytes = await exportBuild(build, mode);
        const saved = await read(bytes, constants, {
          disableItemEnhancements: true,
          extendedStash: true,
        });
        assert.equal(saved.header.progression, 15);
        assert.equal(saved.attributes.unused_stats, p.attributeBudget(build));
        assert.equal(saved.attributes.unused_skill_points, p.skillBudget(build));
        if (policy !== "mixed") {
          assert.equal(
            saved.attributes.unused_stats,
            89 * 5 + (policy === "all" ? 15 : 0)
          );
          assert.equal(
            saved.attributes.unused_skill_points,
            89 + (policy === "all" ? 12 : 0)
          );
        }
        const native = codec.readCharacter(bytes).profile;
        const life =
          character.life +
          (build.level - 1) * character.lifePerLevel +
          Object.values(build.quests).filter((q) => q.goldenBird).length * 20;
        assert.equal(native.attributes.maxhp, life * 256, "Golden Bird life applied");
        assert.equal(
          native.attributes.hitpoints,
          life * 256,
          "Current life includes reward"
        );
        assert.equal(
          p
            .buildStats(build)
            .resists.every(
              (r) =>
                r.uncapped ===
                -100 + Object.values(build.quests).filter((q) => q.anya).length * 10
            ),
          true,
          "Anya resistances applied once in planner"
        );
        for (const [index, difficulty] of difficulties.entries()) {
          const actual = saved.header[`quests_${sections[index]}`];
          for (const [act, names] of Object.entries(quests)) {
            assert.equal(actual[act].introduced, true);
            assert.equal(actual[act].completed, true);
            for (const quest of names) {
              const socket = quest === "siege_on_harrogath";
              const complete = socket
                ? !build.socketRewards[difficulty]
                : rewards[quest]
                  ? build.quests[difficulty][rewards[quest]]
                  : true;
              assert.equal(
                actual[act][quest].is_completed,
                complete,
                `${character.id}/${mode}/${policy}/${difficulty}/${quest}`
              );
              assert.equal(Boolean(actual[act][quest].closed), socket || complete, quest);
              assert.equal(
                actual[act][quest].is_requirement_completed,
                socket && build.socketRewards[difficulty],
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
        assert.deepEqual(codec.importCharacter(bytes).socketRewards, build.socketRewards);
        assert.equal(JSON.stringify(build), before);
        exports++;
      }
    }
  }
  // Allocated points stay allocated and permanent rewards are not added a second
  // time when a completed hero is imported and exported repeatedly.
  for (const character of plannerClasses) {
    let hero = p.createBuild(character.id);
    hero.charms = [];
    hero.level = 85;
    hero.attributes.vitality = 100;
    const skill = (
      await server.ssrLoadModule("/src/shared/planner.ts")
    ).plannerSkills.find(
      (s) =>
        s.classId === character.id && s.requiredLevel === 1 && s.requires.length === 0
    );
    assert(skill);
    hero.skills[skill.id] = 20;
    for (let cycle = 0; cycle < 3; cycle++) {
      const saved = await read(await exportBuild(hero), constants, {
        disableItemEnhancements: true,
        extendedStash: true,
      });
      assert.equal(
        saved.attributes.unused_stats,
        335,
        "+15 quest stats, minus 100 invested"
      );
      assert.equal(
        saved.attributes.unused_skill_points,
        76,
        "+12 quest skills, minus 20 invested"
      );
      assert.equal(
        saved.attributes.max_hp,
        character.life +
          84 * character.lifePerLevel +
          100 * character.lifePerVitality +
          60,
        "+60 quest life exactly once"
      );
      const questResist = sections.reduce(
        (sum, difficulty) =>
          sum +
          (saved.header[`quests_${difficulty}`].act_v.prison_of_ice.consumed_scroll
            ? 10
            : 0),
        0
      );
      assert.equal(questResist, 30, "All three Anya scrolls applied");
      hero = codec.importCharacter(await exportBuild(hero));
      assert.equal(hero.attributes.vitality, 100);
      assert.equal(hero.skills[skill.id], 20);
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
    header.setUint16(start + 70, [0x1001, 0x1022, 0][difficulty], true);
  }
  original[21] = 7;
  header.setUint32(12, n.saveChecksum(original), true);
  let imported = codec.importCharacter(original);
  const expected = original.slice(413, 701);
  assert.equal(imported.nativeState.questFlags.length, 576);
  assert.equal(imported.nativeState.progression, 7);
  assert.deepEqual(imported.socketRewards, {
    normal: false,
    nightmare: true,
    hell: false,
  });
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
  // Enabling one socket must not advance any other quest or difficulty.
  imported.socketRewards.hell = true;
  const socketChanged = await exportBuild(imported);
  view.setUint16(2 * 96 + 70, 0x1002, true);
  assert.deepEqual(socketChanged.slice(413, 701), expectedChange);
  const socketImported = codec.importCharacter(socketChanged);
  assert.equal(socketImported.socketRewards.hell, true);
  assert.deepEqual(p.decodeBuild(p.encodeBuild(socketImported)), socketImported);
  // Backward-compatible JSON migration preserves consumed, pending and not-started
  // native rewards, while old planner-only JSON receives unused test sockets.
  const legacy = JSON.parse(JSON.stringify(socketImported));
  delete legacy.socketRewards;
  assert.deepEqual(p.parseBuild(legacy).socketRewards, socketImported.socketRewards);
  delete legacy.nativeState;
  assert.deepEqual(p.parseBuild(legacy).socketRewards, {
    normal: true,
    nightmare: true,
    hell: true,
  });
  for (const socketRewards of [null, {}, { normal: true, nightmare: false, hell: 1 }])
    assert.throws(
      () => p.parseBuild({ ...legacy, socketRewards }),
      /socket reward|object/
    );
  // A completed Anya quest with an unconsumed scroll grants no resistance yet.
  const scrollPending = socketChanged.slice();
  const scrollView = new DataView(scrollPending.buffer);
  scrollView.setUint16(413 + 74, 0x1001, true);
  scrollView.setUint32(12, n.saveChecksum(scrollPending), true);
  const pendingBuild = codec.importCharacter(scrollPending);
  assert.equal(pendingBuild.quests.normal.anya, false);
  const pendingExport = await exportBuild(pendingBuild);
  assert.deepEqual(pendingExport.slice(413, 701), scrollPending.slice(413, 701));
  pendingBuild.quests.normal.anya = true;
  const scrollUsed = await exportBuild(pendingBuild);
  assert.equal(new DataView(scrollUsed.buffer).getUint16(413 + 74, true), 0x1081);
  // Radament's Book of Skill can be consumed before talking to Atma (0x801e:
  // RewardPending bit 1 set, RewardGranted bit 0 clear).
  const radamentPending = socketChanged.slice();
  const radView = new DataView(radamentPending.buffer);
  radView.setUint16(413 + 96 + 18, 0x801e, true);
  radView.setUint32(12, n.saveChecksum(radamentPending), true);
  const radImported = codec.importCharacter(radamentPending);
  assert.equal(radImported.quests.nightmare.radament, true);
  assert.equal(p.skillBudget(radImported), 89 + 12);
  const radExport = await exportBuild(radImported);
  assert.deepEqual(radExport.slice(413, 701), radamentPending.slice(413, 701));
  assert.equal(codec.importCharacter(radExport).quests.nightmare.radament, true);
  // If Radament was killed (0x801e) but the Book of Skill was not consumed,
  // total skill points stay at the lower budget and radament remains false.
  radImported.quests.nightmare.radament = false;
  const radUnusedExport = await exportBuild(radImported);
  assert.equal(
    new DataView(radUnusedExport.buffer).getUint16(413 + 96 + 18, true),
    0x801e
  );
  assert.equal(codec.importCharacter(radUnusedExport).quests.nightmare.radament, false);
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
    `Quests: ${exports} exports / 8 classes / 2 modes; Larzuk pending/used/unfinished states, legacy JSON, +12 skills/+15 stats/+60 life/+30 resists, unconsumed Anya scroll and repeated roundtrips passed.`
  );
} finally {
  await server.close();
}
