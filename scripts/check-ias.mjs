import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});

try {
  const nav = await server.ssrLoadModule("/src/utils/navigation.ts");
  const data = await server.ssrLoadModule("/src/shared/ias-data.ts");
  const calc = await server.ssrLoadModule("/src/utils/ias-calculator.ts");
  const types = await server.ssrLoadModule("/src/types/ias.ts");

  const C = types.IAS_CHARACTER;
  const WF = types.IAS_WEREFORM;
  const TV = types.IAS_TABLE_VARIABLE;

  // 1. Route parsing
  assert.deepEqual(nav.parseCatalogHash("#/ias"), { section: "ias" });
  assert.deepEqual(nav.parseCatalogHash("#/ias?data=0-0-None"), { section: "ias" });
  assert.deepEqual(nav.parseCatalogHash("#/planner"), { section: "planner" });

  // 2. Data completeness (Warren1001 v1.2.6 / D2R 3.3)
  assert.equal(data.IAS_WEAPONS.length, 292, "All 292 weapons including None");
  assert.equal(data.IAS_SKILLS_LIST.length, 38, "All 38 skills including Warlock skills");
  assert.equal(data.IAS_CHARACTERS.length, 12, "8 playable classes + 4 mercenaries");

  // 3. Exact diminishing returns skill formulas (v1.2.2+ D2R rounding)
  assert.equal(data.IAS_SPEED_SKILLS.FANATICISM.getEiasFromLevel(1), 14);
  assert.equal(data.IAS_SPEED_SKILLS.FANATICISM.getEiasFromLevel(15), 33);
  assert.equal(data.IAS_SPEED_SKILLS.FANATICISM.getEiasFromLevel(20), 35);
  assert.equal(data.IAS_SPEED_SKILLS.BURST_OF_SPEED.getEiasFromLevel(1), 21);
  assert.equal(data.IAS_SPEED_SKILLS.WEREWOLF.getEiasFromLevel(20), 68);
  assert.equal(data.IAS_SPEED_SKILLS.MAUL.getEiasFromLevel(1), 9);
  assert.equal(data.IAS_SPEED_SKILLS.MAUL.getEiasFromLevel(20), 39);
  assert.equal(data.IAS_SPEED_SKILLS.PURGE.getEiasFromLevel(1), 10);
  assert.equal(data.IAS_SPEED_SKILLS.PURGE.getEiasFromLevel(21), 30);
  assert.equal(data.IAS_SPEED_SKILLS.PURGE.getEiasFromLevel(40), 30);
  assert.equal(data.IAS_SPEED_SKILLS.HOLY_FREEZE.getEiasFromLevel(20), 50);

  // 4. Canonical D2R breakpoint checks
  const bps = (patch) => {
    const res = calc.calculateIasResult({ ...calc.createDefaultIasState(), ...patch });
    return res.tables.map((t) => t.rows.map((r) => [r.value, r.fpa]));
  };

  // Amazon Standard + Grand Matron Bow [10] with Fanaticism lvl 15 (famous 92 IAS = 7fpa)
  const gmbFana15 = bps({
    character: C.AMAZON,
    skill: "Standard",
    primaryWeapon: "Grand Matron Bow",
    fanaticism: 15,
  });
  assert.equal(gmbFana15.length, 1);
  assert.deepEqual(gmbFana15[0], [
    [0, 11],
    [6, 10],
    [22, 9],
    [46, 8],
    [92, 7],
  ]);

  // Amazon Strafe + Grand Matron Bow [10] (single table for Bow)
  const gmbStrafe = bps({
    character: C.AMAZON,
    skill: "Strafe",
    primaryWeapon: "Grand Matron Bow",
  });
  assert.equal(gmbStrafe.length, 1);
  assert.equal(gmbStrafe[0][0][0], 0);
  assert.equal(gmbStrafe[0].at(-1)[1], "4+(2)+6");

  // Amazon Strafe + Demon Crossbow [-60] (two tables: even & odd arrows)
  const xbowStrafe = bps({
    character: C.AMAZON,
    skill: "Strafe",
    primaryWeapon: "Demon Crossbow",
  });
  assert.equal(xbowStrafe.length, 2);

  // Paladin Zeal + Phase Blade [-30] with Fanaticism lvl 20 -> 11 IAS for (4)+8
  const palaZeal = bps({
    character: C.PALADIN,
    skill: "Zeal",
    primaryWeapon: "Phase Blade",
    fanaticism: 20,
  });
  assert.equal(palaZeal.length, 1);
  assert.deepEqual(palaZeal[0], [
    [0, "(5)+9"],
    [3, "(5)+8"],
    [11, "(4)+8"],
  ]);

  // Paladin Smite + Phase Blade [-30] with Fanaticism lvl 20 -> 8 IAS for 6fpa
  const palaSmite = bps({
    character: C.PALADIN,
    skill: "Smite",
    primaryWeapon: "Phase Blade",
    fanaticism: 20,
  });
  assert.deepEqual(palaSmite[0], [
    [0, 7],
    [8, 6],
  ]);

  // Assassin Laying Traps + Greater Talons [-30] (famous 42 IAS = 9fpa)
  const sinTraps = bps({
    character: C.ASSASSIN,
    skill: "Laying Traps",
    primaryWeapon: "Greater Talons",
  });
  assert.deepEqual(sinTraps[0], [
    [0, 12],
    [5, 11],
    [20, 10],
    [42, 9],
  ]);

  // Assassin Dual-Wield Standard with Greater Talons (A1/A2 match in 2.5+ -> Primary + Off-hand)
  const sinStdDw = bps({
    character: C.ASSASSIN,
    skill: "Standard",
    primaryWeapon: "Greater Talons",
    secondaryWeapon: "Runic Talons",
  });
  assert.equal(sinStdDw.length, 2);

  // Paladin Standard with Colossus Blade (2HS has distinct A1=18 and A2=19 -> 2 tables)
  const pala2hs = bps({
    character: C.PALADIN,
    skill: "Standard",
    primaryWeapon: "Colossus Blade",
  });
  assert.equal(pala2hs.length, 2);

  // Barbarian Frenzy Primary WIAS and Secondary WIAS symmetry
  const frenzyPrimary = bps({
    character: C.BARBARIAN,
    skill: "Frenzy",
    primaryWeapon: "Phase Blade",
    secondaryWeapon: "Berserker Axe",
    secondaryWeaponIAS: 40,
    ias: 20,
    frenzy: 20,
    tableVariable: TV.PRIMARY_WEAPON_IAS,
  });
  const frenzySecondary = bps({
    character: C.BARBARIAN,
    skill: "Frenzy",
    primaryWeapon: "Phase Blade",
    secondaryWeapon: "Berserker Axe",
    primaryWeaponIAS: 40,
    ias: 20,
    frenzy: 20,
    tableVariable: TV.SECONDARY_WEAPON_IAS,
  });
  assert.deepEqual(frenzyPrimary[0], [
    [0, 11],
    [60, 10],
  ]);
  assert.deepEqual(frenzySecondary[0], frenzyPrimary[0]);

  // Assassin Werebear Claw Standard (v1.2.5) & Kick Claw (v1.2.6)
  assert.deepEqual(
    bps({
      character: C.ASSASSIN,
      wereform: WF.WEREBEAR,
      skill: "Standard",
      primaryWeapon: "Greater Talons",
    })[0],
    [
      [0, 10],
      [8, 9],
      [26, 8],
      [60, 7],
      [138, 6],
    ]
  );
  assert.deepEqual(
    bps({
      character: C.ASSASSIN,
      skill: "Kick",
      primaryWeapon: "Greater Talons",
    })[0],
    [
      [0, 10],
      [2, 9],
      [18, 8],
      [46, 7],
    ]
  );

  // Barbarian Dual-Wield Whirlwind produces 3 tables (Primary, Secondary, Combined)
  const barbWwDw = bps({
    character: C.BARBARIAN,
    skill: "Whirlwind",
    primaryWeapon: "Phase Blade",
    secondaryWeapon: "Berserker Axe",
    primaryWeaponIAS: 30,
    secondaryWeaponIAS: 30,
  });
  assert.equal(barbWwDw.length, 3);

  // Warlock Cleave & Mirrored Blades + Hex: Purge
  const warlockCleave = bps({
    character: C.WARLOCK,
    skill: "Cleave",
    primaryWeapon: "Phase Blade",
    cleave: 20,
    purge: 21,
  });
  assert.equal(warlockCleave.length, 1);
  assert(warlockCleave[0].length >= 1);

  const warlockMb = bps({
    character: C.WARLOCK,
    skill: "Mirrored Blades",
    primaryWeapon: "Phase Blade",
    mirroredBlades: 20,
  });
  assert.equal(warlockMb.length, 1);
  assert(warlockMb[0].length >= 1);

  // Desert Mercenary Jab + Thresher [-10]
  const mercJab = bps({
    character: C.DESERT_MERCENARY,
    skill: "Jab",
    primaryWeapon: "Thresher",
  });
  assert.deepEqual(mercJab[0], [
    [0, 13],
    [8, 12],
    [22, 11],
    [42, 10],
    [75, 9],
    [142, 8],
  ]);

  // 5. Link encode/decode round-trip (including hyphenated weapon names)
  const complexState = calc.normalizeIasState({
    ...calc.createDefaultIasState(),
    character: C.BARBARIAN,
    skill: "Whirlwind",
    primaryWeapon: "Two-Handed Sword",
    secondaryWeapon: "Phase Blade",
    primaryWeaponIAS: 40,
    secondaryWeaponIAS: 35,
    fanaticism: 15,
    frenzy: 12,
    holyFreeze: 10,
    slowedBy: 20,
    decrepify: true,
    chilled: true,
    lethargy: true,
  });
  const encoded = calc.encodeIasLinkData(complexState);
  const decoded = calc.decodeIasLinkData(encoded);
  assert.deepEqual(decoded, complexState, "Link data round-trip preserves hyphenated weapons");

  // Switching character resets weapons, wereform, skill, buffs and debuffs
  const resetToDruid = calc.createStateForCharacter(C.DRUID);
  assert.equal(resetToDruid.character, C.DRUID);
  assert.equal(resetToDruid.wereform, WF.HUMAN);
  assert.equal(resetToDruid.skill, "Standard");
  assert.equal(resetToDruid.primaryWeapon, "None");
  assert.equal(resetToDruid.secondaryWeapon, "None");
  assert.equal(resetToDruid.fanaticism, 0);
  assert.equal(resetToDruid.decrepify, false);

  // 6. Exhaustive smoke test across all characters x wereforms x skills
  let combinations = 0;
  for (const charInfo of data.IAS_CHARACTERS) {
    const wereforms =
      charInfo.group === "class" ? [WF.HUMAN, WF.WEREBEAR, WF.WEREWOLF] : [WF.HUMAN];
    for (const wereform of wereforms) {
      const { classSkills, oskills } = calc.getAvailableSkills(charInfo.id, wereform);
      for (const skill of [...classSkills, ...oskills]) {
        const baseState = calc.normalizeIasState({
          ...calc.createDefaultIasState(),
          character: charInfo.id,
          wereform,
          skill,
        });
        for (const tv of calc.getAvailableTableVariables(baseState)) {
          const state = calc.normalizeIasState({ ...baseState, tableVariable: tv });
          const res = calc.calculateIasResult(state);
          assert(res.tables.length >= 1, `No tables for ${charInfo.id}/${wereform}/${skill}/${tv}`);
          for (const table of res.tables) {
            assert(table.rows.length >= 1, `Empty table for ${charInfo.id}/${wereform}/${skill}/${tv}`);
            for (const row of table.rows) {
              assert(Number.isFinite(row.value), `Non-finite value in ${table.id}`);
              assert(Number.isFinite(row.eias), `Non-finite eias in ${table.id}`);
            }
          }
          combinations++;
        }
      }
    }
  }

  console.log(
    `IAS Calculator checks passed: ${data.IAS_WEAPONS.length} weapons, ${data.IAS_SKILLS_LIST.length} skills, ${combinations} character/wereform/skill/variable combinations verified.`
  );
} finally {
  await server.close();
}
