import {
  AMAZON_ONLY_WEAPONS,
  IAS_CHARACTER_MAP,
  IAS_LIMITS,
  IAS_LINK_SEPARATOR,
  IAS_SKILL_MAP,
  IAS_SPEED_SKILLS,
  IAS_TABLE_VARIABLES,
  IAS_WEAPON_MAP,
  IAS_WEAPONS,
  IAS_WEAPON_TYPES,
  getTableVariableSkillCalc,
} from "@/shared/ias-data";
import {
  IAS_CHARACTER,
  IAS_TABLE_VARIABLE,
  IAS_WEREFORM,
  type IasBreakpointRow,
  type IasBreakpointTable,
  type IasCalculationResult,
  type IasCharacterId,
  type IasNotice,
  type IasSkillDefinition,
  type IasSkillName,
  type IasState,
  type IasTableVariableId,
  type IasVisibility,
  type IasWeapon,
  type IasWeaponTypeId,
  type IasWereformId,
} from "@/types/ias";
import type { LocalizedName } from "@/types/runeword";

const C = IAS_CHARACTER;
const WF = IAS_WEREFORM;
const TV = IAS_TABLE_VARIABLE;

type EiasTuple = readonly [
  eias: number,
  sias: number,
  wsm1: number,
  wsm2: number,
  ieias: number,
  gias: number,
  wias1: number,
  wias2: number,
];

interface RawBreakpointTable {
  eiasValues: EiasTuple;
  entries: [number, number | string][];
}

export function trun(value: number): number {
  const truncated = value >= 0 ? Math.floor(value) : Math.ceil(value);
  return Object.is(truncated, -0) ? 0 : truncated;
}

export function convertIAStoEIAS(ias: number): number {
  return trun((120 * ias) / (120 + ias));
}

export function convertEIAStoIAS(eias: number): number {
  return Math.ceil((120 * eias) / (120 - eias));
}

export function clampInt(value: number, min: number, max?: number): number {
  if (!Number.isFinite(value)) return min;
  const rounded = Math.trunc(value);
  if (rounded < min) return min;
  if (max !== undefined && rounded > max) return max;
  return rounded;
}

export function isPlayableCharacter(character: IasCharacterId): boolean {
  return (
    character === C.AMAZON ||
    character === C.ASSASSIN ||
    character === C.BARBARIAN ||
    character === C.DRUID ||
    character === C.NECROMANCER ||
    character === C.PALADIN ||
    character === C.SORCERESS ||
    character === C.WARLOCK
  );
}

export function isMercenary(character: IasCharacterId): boolean {
  return !isPlayableCharacter(character);
}

export function getSkillDef(name: IasSkillName): IasSkillDefinition {
  return IAS_SKILL_MAP.get(name) ?? IAS_SKILL_MAP.get("Standard")!;
}

export function getWeaponDef(name: string): IasWeapon {
  return IAS_WEAPON_MAP.get(name) ?? IAS_WEAPON_MAP.get("None")!;
}

function isDualWieldedSequenceSkill(skill: IasSkillDefinition): boolean {
  return skill.isDualWieldOnly && skill.isSequence;
}

function canWeaponBeThrown(weapon: IasWeapon): boolean {
  return weapon.itemClass === "Throwing" || weapon.itemClass === "Javelin";
}

function getFramesPerDirectionForType(
  typeId: IasWeaponTypeId,
  character: IasCharacterId
): number {
  const value = IAS_WEAPON_TYPES[typeId].frameData.get(character);
  if (value === undefined) return 16;
  return typeof value === "number" ? value : value[0];
}

function hasAlternateAnimationForType(
  typeId: IasWeaponTypeId,
  character: IasCharacterId
): boolean {
  const value = IAS_WEAPON_TYPES[typeId].frameData.get(character);
  return typeof value !== "number" && value !== undefined && value.length === 3;
}

function getAlternateFramesPerDirectionForType(
  typeId: IasWeaponTypeId,
  character: IasCharacterId
): number {
  const value = IAS_WEAPON_TYPES[typeId].frameData.get(character);
  return typeof value !== "number" && value !== undefined ? value[1] : 16;
}

function getActionFrameForType(
  typeId: IasWeaponTypeId,
  character: IasCharacterId
): number {
  const value = IAS_WEAPON_TYPES[typeId].frameData.get(character);
  if (value === undefined) return 8;
  return typeof value === "number" ? value : value[value.length - 1];
}

export function createDefaultIasState(): IasState {
  return {
    character: C.AMAZON,
    wereform: WF.HUMAN,
    skill: "Standard",
    tableVariable: TV.IAS,
    primaryWeapon: "None",
    isOneHanded: false,
    primaryWeaponIAS: 0,
    secondaryWeapon: "None",
    secondaryWeaponIAS: 0,
    ias: 0,
    fanaticism: 0,
    burstOfSpeed: 0,
    werewolf: 0,
    maul: 0,
    frenzy: 0,
    markOfBear: false,
    purge: 0,
    cleave: 1,
    mirroredBlades: 1,
    holyFreeze: 0,
    slowedBy: 0,
    decrepify: false,
    chilled: false,
    lethargy: false,
  };
}

export function createStateForCharacter(character: IasCharacterId): IasState {
  return normalizeIasState({ ...createDefaultIasState(), character });
}

export function getAvailableSkills(
  character: IasCharacterId,
  wereform: IasWereformId
): { classSkills: IasSkillName[]; oskills: IasSkillName[] } {
  const classSkills: IasSkillName[] = ["Standard"];

  if (isPlayableCharacter(character)) {
    if (wereform === WF.HUMAN) classSkills.push("Throw");
    classSkills.push("Kick");
  }

  switch (character) {
    case C.AMAZON:
      if (wereform === WF.HUMAN) {
        classSkills.push("Strafe", "Jab", "Impale", "Fend", "Dodge");
      } else if (wereform === WF.WEREWOLF) {
        classSkills.push("Fury", "Rabies", "Feral Rage", "Hunger");
      }
      break;
    case C.ASSASSIN:
      if (wereform === WF.HUMAN) {
        classSkills.push(
          "Laying Traps",
          "Dragon Talon",
          "Tiger Strike",
          "Cobra Strike",
          "Phoenix Strike",
          "Fists of Fire",
          "Claws of Thunder",
          "Blades of Ice",
          "Dragon Tail",
          "Dragon Claw"
        );
      } else if (wereform === WF.WEREWOLF) {
        classSkills.push("Fury", "Rabies", "Feral Rage", "Hunger");
      }
      break;
    case C.BARBARIAN:
      if (wereform === WF.HUMAN) {
        classSkills.push(
          "Frenzy",
          "Double Swing",
          "Whirlwind",
          "Concentrate",
          "Berserk",
          "Bash",
          "Stun",
          "Double Throw"
        );
      } else if (wereform === WF.WEREWOLF) {
        classSkills.push("Fury", "Rabies", "Feral Rage", "Hunger");
      }
      break;
    case C.DRUID:
      if (wereform === WF.WEREWOLF) {
        classSkills.push("Fury", "Rabies", "Feral Rage", "Hunger");
      } else if (wereform === WF.WEREBEAR) {
        classSkills.push("Hunger");
      }
      break;
    case C.PALADIN:
      if (wereform === WF.HUMAN) {
        classSkills.push("Smite", "Zeal", "Sacrifice", "Vengeance", "Conversion");
      } else if (wereform === WF.WEREWOLF) {
        classSkills.push("Fury", "Rabies", "Feral Rage", "Hunger");
      }
      break;
    case C.NECROMANCER:
    case C.SORCERESS:
      if (wereform === WF.WEREWOLF) {
        classSkills.push("Fury", "Rabies", "Feral Rage", "Hunger");
      }
      break;
    case C.WARLOCK:
      if (wereform === WF.HUMAN) {
        classSkills.push("Cleave", "Mirrored Blades");
      }
      break;
    case C.DESERT_MERCENARY:
      classSkills.push("Jab");
      break;
    case C.BASH_BARBARIAN:
      classSkills.push("Bash", "Stun");
      break;
    case C.FRENZY_BARBARIAN:
      classSkills.push("Frenzy", "Taunt");
      break;
    case C.ROGUE_SCOUT:
      break;
  }

  const oskills: IasSkillName[] = [];
  if (isPlayableCharacter(character)) {
    if (character === C.ASSASSIN && !classSkills.includes("Whirlwind")) {
      oskills.push("Whirlwind");
    }
    if (wereform === WF.HUMAN && !classSkills.includes("Zeal")) {
      oskills.push("Zeal");
    } else if (
      wereform === WF.WEREWOLF &&
      character === C.BARBARIAN &&
      !classSkills.includes("Feral Rage")
    ) {
      oskills.push("Feral Rage");
    }
  }

  return { classSkills, oskills };
}

export function canWeaponBeEquipped(
  weapon: IasWeapon,
  character: IasCharacterId,
  skillName: IasSkillName,
  isSecondary: boolean
): boolean {
  const { name, type: weaponType, itemClass } = weapon;
  const typeDef = IAS_WEAPON_TYPES[weaponType];

  if (weaponType === "UNARMED" && (skillName === "Standard" || isMercenary(character))) {
    return true;
  }
  if (character === C.ROGUE_SCOUT && weaponType !== "BOW") return false;
  if (
    character === C.DESERT_MERCENARY &&
    itemClass !== "Polearm" &&
    itemClass !== "Spear" &&
    itemClass !== "Javelin"
  ) {
    return false;
  }
  if (character === C.BASH_BARBARIAN && itemClass !== "Sword") return false;
  if (character === C.FRENZY_BARBARIAN && !(itemClass === "Sword" && typeDef.isOneHand)) {
    return false;
  }
  if (character !== C.ASSASSIN && weaponType === "CLAW") return false;
  if (
    character !== C.AMAZON &&
    character !== C.ROGUE_SCOUT &&
    AMAZON_ONLY_WEAPONS.has(name)
  ) {
    return false;
  }
  if (character !== C.SORCERESS && itemClass === "Orb") return false;
  if (character !== C.PALADIN && skillName === "Zeal" && !typeDef.isMelee) return false;
  if (skillName === "Throw" && !canWeaponBeThrown(weapon)) return false;
  if (
    isSecondary &&
    character === C.ASSASSIN &&
    !(weaponType === "UNARMED" || weaponType === "CLAW")
  ) {
    return false;
  }
  if (
    isSecondary &&
    character === C.BARBARIAN &&
    !(weaponType === "UNARMED" || typeDef.isOneHand || weaponType === "TWO_HANDED_SWORD")
  ) {
    return false;
  }
  if (skillName === "Strafe" && !(weaponType === "BOW" || weaponType === "CROSSBOW")) {
    return false;
  }
  if (
    character === C.AMAZON &&
    (skillName === "Jab" || skillName === "Impale" || skillName === "Fend") &&
    !(itemClass === "Javelin" || itemClass === "Spear")
  ) {
    return false;
  }
  if (skillName === "Dragon Claw" && weaponType !== "CLAW") return false;
  if (
    (skillName === "Tiger Strike" ||
      skillName === "Cobra Strike" ||
      skillName === "Phoenix Strike") &&
    !typeDef.isMelee
  ) {
    return false;
  }
  if (
    character === C.ASSASSIN &&
    (skillName === "Fists of Fire" ||
      skillName === "Claws of Thunder" ||
      skillName === "Blades of Ice" ||
      skillName === "Whirlwind") &&
    !((isSecondary && weaponType === "UNARMED") || weaponType === "CLAW")
  ) {
    return false;
  }
  if (
    character === C.BARBARIAN &&
    (skillName === "Double Swing" || skillName === "Frenzy") &&
    (weaponType === "UNARMED" ||
      !(typeDef.isOneHand || weaponType === "TWO_HANDED_SWORD"))
  ) {
    return false;
  }
  if (skillName === "Double Throw" && !canWeaponBeThrown(weapon)) return false;
  if (skillName === "Cleave" && (!typeDef.isMelee || weaponType === "UNARMED")) {
    return false;
  }
  if (skillName === "Mirrored Blades" && weaponType === "UNARMED") return false;
  return true;
}

export function getAvailablePrimaryWeapons(
  character: IasCharacterId,
  skillName: IasSkillName
): IasWeapon[] {
  return IAS_WEAPONS.filter((weapon) =>
    canWeaponBeEquipped(weapon, character, skillName, false)
  );
}

export function isSecondaryWeaponAvailable(state: IasState): boolean {
  const skill = getSkillDef(state.skill);
  if (skill.isDualWieldOnly) return true;
  if (!skill.canDualWield) return false;
  const primaryType = getWeaponDef(state.primaryWeapon).type;
  if (state.character === C.ASSASSIN && primaryType === "CLAW") return true;
  if (
    (state.character === C.BARBARIAN || state.character === C.FRENZY_BARBARIAN) &&
    (primaryType === "ONE_HANDED_SWINGING" ||
      primaryType === "ONE_HANDED_THRUSTING" ||
      primaryType === "TWO_HANDED_SWORD")
  ) {
    return true;
  }
  return false;
}

export function getAvailableSecondaryWeapons(
  character: IasCharacterId,
  skillName: IasSkillName
): IasWeapon[] {
  if (character === C.BARBARIAN || character === C.FRENZY_BARBARIAN) {
    return IAS_WEAPONS.filter((weapon) => {
      const typeDef = IAS_WEAPON_TYPES[weapon.type];
      const allowedHand =
        (typeDef.isOneHand && weapon.type !== "CLAW") ||
        (character === C.BARBARIAN && weapon.type === "TWO_HANDED_SWORD");
      return allowedHand && canWeaponBeEquipped(weapon, character, skillName, true);
    });
  }
  if (character === C.ASSASSIN) {
    return IAS_WEAPONS.filter((weapon) =>
      canWeaponBeEquipped(weapon, character, skillName, true)
    );
  }
  return [];
}

export function isSecondWeaponSet(state: IasState): boolean {
  if (!isSecondaryWeaponAvailable(state)) return false;
  return getWeaponDef(state.secondaryWeapon).type !== "UNARMED";
}

function usesWeaponIasTableVariables(state: IasState): boolean {
  const skill = getSkillDef(state.skill);
  if (skill.isDualWieldOnly) return true;
  return (
    skill.canDualWield &&
    isSecondWeaponSet(state) &&
    state.skill !== "Whirlwind" &&
    state.skill !== "Standard"
  );
}

export function getAvailableTableVariables(state: IasState): IasTableVariableId[] {
  const dualWieldWias = usesWeaponIasTableVariables(state);
  const available: IasTableVariableId[] = [];
  for (const item of IAS_TABLE_VARIABLES) {
    switch (item.id) {
      case TV.EIAS:
      case TV.FANATICISM:
        available.push(item.id);
        break;
      case TV.IAS:
        if (!dualWieldWias) available.push(item.id);
        break;
      case TV.PRIMARY_WEAPON_IAS:
      case TV.SECONDARY_WEAPON_IAS:
        if (dualWieldWias) available.push(item.id);
        break;
      case TV.BURST_OF_SPEED:
        if (state.character === C.ASSASSIN) available.push(item.id);
        break;
      case TV.WEREWOLF:
        if (state.wereform === WF.WEREWOLF) available.push(item.id);
        break;
      case TV.FRENZY:
        if (state.character === C.BARBARIAN || state.character === C.FRENZY_BARBARIAN) {
          available.push(item.id);
        }
        break;
      case TV.MAUL:
        if (state.wereform === WF.WEREBEAR && state.character === C.DRUID) {
          available.push(item.id);
        }
        break;
    }
  }
  return available;
}

export function normalizeIasState(raw: IasState): IasState {
  const next: IasState = { ...raw };

  if (!IAS_CHARACTER_MAP.has(next.character)) {
    next.character = C.AMAZON;
  }

  if (isMercenary(next.character)) {
    next.wereform = WF.HUMAN;
  } else if (
    next.wereform !== WF.HUMAN &&
    next.wereform !== WF.WEREBEAR &&
    next.wereform !== WF.WEREWOLF
  ) {
    next.wereform = WF.HUMAN;
  }

  const { classSkills, oskills } = getAvailableSkills(next.character, next.wereform);
  const allSkills = [...classSkills, ...oskills];
  if (!allSkills.includes(next.skill)) {
    next.skill = allSkills[0] ?? "Standard";
  }

  const primaryWeapons = getAvailablePrimaryWeapons(next.character, next.skill);
  if (!primaryWeapons.some((w) => w.name === next.primaryWeapon)) {
    next.primaryWeapon = primaryWeapons[0]?.name ?? "None";
  }

  if (isSecondaryWeaponAvailable(next)) {
    const secondaryWeapons = getAvailableSecondaryWeapons(next.character, next.skill);
    if (!secondaryWeapons.some((w) => w.name === next.secondaryWeapon)) {
      next.secondaryWeapon = secondaryWeapons[0]?.name ?? "None";
    }
  } else {
    next.secondaryWeapon = "None";
  }

  if (next.skill === "Dodge") {
    next.tableVariable = TV.FANATICISM;
  } else {
    const allowedVars = getAvailableTableVariables(next);
    if (!allowedVars.includes(next.tableVariable)) {
      if (usesWeaponIasTableVariables(next)) {
        next.tableVariable = TV.PRIMARY_WEAPON_IAS;
      } else {
        next.tableVariable = TV.IAS;
      }
    }
  }

  next.primaryWeaponIAS = clampInt(next.primaryWeaponIAS, 0, IAS_LIMITS.MAX_IAS_WEAPON);
  next.secondaryWeaponIAS = clampInt(
    next.secondaryWeaponIAS,
    0,
    IAS_LIMITS.MAX_IAS_WEAPON
  );
  next.ias = clampInt(next.ias, 0, 500);
  next.fanaticism = clampInt(next.fanaticism, 0, IAS_LIMITS.MAX_SKILL_LEVEL);
  next.burstOfSpeed = clampInt(next.burstOfSpeed, 0, IAS_LIMITS.MAX_SKILL_LEVEL);
  next.werewolf = clampInt(next.werewolf, 0, IAS_LIMITS.MAX_SKILL_LEVEL);
  next.maul = clampInt(next.maul, 0, IAS_LIMITS.MAX_SKILL_LEVEL);
  next.frenzy = clampInt(next.frenzy, 0, IAS_LIMITS.MAX_SKILL_LEVEL);
  next.purge = clampInt(next.purge, 0, IAS_LIMITS.MAX_SKILL_LEVEL);
  next.cleave = clampInt(next.cleave, 1, IAS_LIMITS.MAX_SKILL_LEVEL);
  next.mirroredBlades = clampInt(next.mirroredBlades, 1, IAS_LIMITS.MAX_SKILL_LEVEL);
  next.holyFreeze = clampInt(next.holyFreeze, 0, IAS_LIMITS.MAX_SKILL_LEVEL);
  next.slowedBy = clampInt(next.slowedBy, 0, IAS_LIMITS.MAX_SLOWED_BY);

  return next;
}

export function getIasVisibility(state: IasState): IasVisibility {
  const playable = isPlayableCharacter(state.character);
  const skill = getSkillDef(state.skill);
  const primaryWeapon = getWeaponDef(state.primaryWeapon);
  const isDodge = state.skill === "Dodge";
  const isEiasTable = state.tableVariable === TV.EIAS;
  const secondaryWeaponVisible = !isDodge && isSecondaryWeaponAvailable(state);
  const secondSet = secondaryWeaponVisible && isSecondWeaponSet(state);

  return {
    wereform: playable && !isDodge,
    wereformWerewolf: playable,
    tableVariable: !isDodge,
    primaryWeapon: !isDodge,
    isOneHanded:
      !isDodge &&
      state.character === C.BARBARIAN &&
      primaryWeapon.type === "TWO_HANDED_SWORD" &&
      !isDualWieldedSequenceSkill(skill) &&
      state.skill !== "Whirlwind" &&
      !secondSet,
    primaryWeaponIAS:
      !isDodge &&
      !isEiasTable &&
      secondSet &&
      state.tableVariable !== TV.PRIMARY_WEAPON_IAS,
    secondaryWeapon: secondaryWeaponVisible,
    secondaryWeaponIAS:
      !isDodge &&
      !isEiasTable &&
      secondSet &&
      state.tableVariable !== TV.SECONDARY_WEAPON_IAS,
    ias: !isDodge && !isEiasTable && state.tableVariable !== TV.IAS,
    fanaticism: !isDodge && !isEiasTable && state.tableVariable !== TV.FANATICISM,
    burstOfSpeed: !isEiasTable && state.tableVariable !== TV.BURST_OF_SPEED,
    werewolf:
      !isDodge &&
      !isEiasTable &&
      state.wereform === WF.WEREWOLF &&
      state.tableVariable !== TV.WEREWOLF,
    maul:
      !isDodge &&
      !isEiasTable &&
      state.wereform === WF.WEREBEAR &&
      state.character === C.DRUID &&
      state.tableVariable !== TV.MAUL,
    frenzy:
      !isDodge &&
      !isEiasTable &&
      (state.character === C.BARBARIAN || state.character === C.FRENZY_BARBARIAN) &&
      state.tableVariable !== TV.FRENZY,
    markOfBear: playable && !isEiasTable,
    purge: !isDodge && !isEiasTable && state.character === C.WARLOCK,
    cleave: !isEiasTable && state.skill === "Cleave",
    mirroredBlades: !isEiasTable && state.skill === "Mirrored Blades",
    holyFreeze: !isEiasTable,
    slowedBy: !isEiasTable,
    decrepify: !isDodge && !isEiasTable,
    chilled: !isEiasTable,
    lethargy: !isDodge && !isEiasTable,
  };
}

function getMaxAccelerationIncrease(state: IasState): number {
  const primaryWeapon = getWeaponDef(state.primaryWeapon);
  const primaryType = IAS_WEAPON_TYPES[primaryWeapon.type];
  switch (state.tableVariable) {
    case TV.EIAS:
      return IAS_LIMITS.MAX_EIAS;
    case TV.IAS:
      if (isPlayableCharacter(state.character)) {
        return primaryType.isOneHand ||
          state.character === C.BARBARIAN ||
          state.character === C.FRENZY_BARBARIAN
          ? IAS_LIMITS.MAX_IAS_ACCELERATION_CHARACTER
          : IAS_LIMITS.MAX_IAS_ACCELERATION_CHARACTER_TWO_HANDED;
      }
      return IAS_LIMITS.MAX_IAS_ACCELERATION_MERCENARY;
    case TV.PRIMARY_WEAPON_IAS:
    case TV.SECONDARY_WEAPON_IAS:
      return IAS_LIMITS.MAX_IAS_ACCELERATION_WEAPON;
    case TV.FANATICISM:
      return IAS_SPEED_SKILLS.FANATICISM.max;
    case TV.BURST_OF_SPEED:
      return IAS_SPEED_SKILLS.BURST_OF_SPEED.max;
    case TV.WEREWOLF:
      return IAS_SPEED_SKILLS.WEREWOLF.max;
    case TV.MAUL:
      return IAS_SPEED_SKILLS.MAUL.max;
    case TV.FRENZY:
      return IAS_SPEED_SKILLS.FRENZY.max;
    default:
      return IAS_LIMITS.MAX_IAS_ACCELERATION_CHARACTER;
  }
}

function getWeaponIAS(
  state: IasState,
  visibility: IasVisibility,
  isPrimary: boolean
): number {
  if (isPrimary && !visibility.primaryWeaponIAS) return 0;
  if (!isPrimary && !visibility.secondaryWeaponIAS) return 0;
  if (isPrimary && state.tableVariable !== TV.PRIMARY_WEAPON_IAS) {
    return state.primaryWeaponIAS;
  }
  if (!isPrimary && state.tableVariable !== TV.SECONDARY_WEAPON_IAS) {
    return state.secondaryWeaponIAS;
  }
  return 0;
}

function calculateSIAS(state: IasState, visibility: IasVisibility): number {
  const skill = getSkillDef(state.skill);
  let sias = 0;

  if (visibility.fanaticism && state.tableVariable !== TV.FANATICISM) {
    sias += IAS_SPEED_SKILLS.FANATICISM.getEiasFromLevel(state.fanaticism);
  }
  if (visibility.burstOfSpeed && state.tableVariable !== TV.BURST_OF_SPEED) {
    sias += IAS_SPEED_SKILLS.BURST_OF_SPEED.getEiasFromLevel(state.burstOfSpeed);
  }
  if (
    visibility.werewolf &&
    state.tableVariable !== TV.WEREWOLF &&
    state.wereform === WF.WEREWOLF
  ) {
    sias += IAS_SPEED_SKILLS.WEREWOLF.getEiasFromLevel(state.werewolf);
  }
  if (
    visibility.frenzy &&
    state.tableVariable !== TV.FRENZY &&
    (state.character === C.BARBARIAN || state.character === C.FRENZY_BARBARIAN)
  ) {
    sias += IAS_SPEED_SKILLS.FRENZY.getEiasFromLevel(state.frenzy);
  }
  if (
    visibility.maul &&
    state.tableVariable !== TV.MAUL &&
    state.wereform === WF.WEREBEAR
  ) {
    sias += IAS_SPEED_SKILLS.MAUL.getEiasFromLevel(state.maul);
  }
  if (visibility.purge) {
    sias += IAS_SPEED_SKILLS.PURGE.getEiasFromLevel(state.purge);
  }
  if (visibility.cleave && state.skill === "Cleave") {
    sias += IAS_SPEED_SKILLS.CLEAVE.getEiasFromLevel(state.cleave);
  }
  if (visibility.mirroredBlades && state.skill === "Mirrored Blades") {
    sias += IAS_SPEED_SKILLS.MIRRORED_BLADES.getEiasFromLevel(state.mirroredBlades);
  }
  if (visibility.holyFreeze) {
    sias -= IAS_SPEED_SKILLS.HOLY_FREEZE.getEiasFromLevel(state.holyFreeze);
  }
  if (visibility.markOfBear && state.markOfBear) {
    sias += 25;
  }

  if (visibility.slowedBy) {
    sias -= state.slowedBy;
  }
  if (state.skill !== "Dodge" && visibility.decrepify && state.decrepify) {
    sias -= 50;
  }
  if (visibility.chilled && state.chilled) {
    sias -= 50;
  }
  if (visibility.lethargy && state.lethargy) {
    sias -= 50;
  }

  if (isPlayableCharacter(state.character)) {
    if (skill.isSequence) sias -= 30;

    if (state.skill === "Double Swing") {
      sias += 50;
    } else if (state.skill === "Dragon Tail") {
      sias -= 40;
    } else if (state.skill === "Impale") {
      sias += 30;
    }
  }

  return sias;
}

function calculateEIAS(
  state: IasState,
  visibility: IasVisibility,
  isPrimary: boolean
): EiasTuple {
  const skill = getSkillDef(state.skill);
  const sias = calculateSIAS(state, visibility);
  if (state.skill === "Dodge") return [sias, sias, -1, -1, -1, -1, -1, -1];

  const gias = state.tableVariable !== TV.IAS && visibility.ias ? state.ias : 0;
  const primaryWeapon = getWeaponDef(state.primaryWeapon);
  const secondaryWeapon = getWeaponDef(state.secondaryWeapon);
  const getWsm = (primary: boolean) => (primary ? primaryWeapon : secondaryWeapon).wsm;

  const secondSet = isSecondWeaponSet(state);
  const isDualWieldSequenceAvg =
    (isDualWieldedSequenceSkill(skill) &&
      (state.character === C.BARBARIAN || state.character === C.ASSASSIN)) ||
    (state.character === C.FRENZY_BARBARIAN && secondSet) ||
    (skill.isSequence &&
      skill.canDualWield &&
      secondSet &&
      state.character === C.ASSASSIN);

  if (isDualWieldSequenceAvg) {
    const wsm1 = getWsm(isPrimary);
    const wsm2 = getWsm(!isPrimary);
    const wsm = (wsm1 + wsm2) / 2;
    const ias1 = getWeaponIAS(state, visibility, isPrimary);
    const ias2 = getWeaponIAS(state, visibility, !isPrimary);
    const ieias = (convertIAStoEIAS(gias + ias1) + convertIAStoEIAS(gias + ias2)) / 2;
    const eias = trun(sias - wsm + ieias);
    return [eias, sias, wsm1, wsm2, ieias, gias, ias1, ias2];
  } else {
    const wsm = getWsm(isPrimary);
    const ias = getWeaponIAS(state, visibility, isPrimary);
    const ieias = convertIAStoEIAS(gias + ias);
    const eias = sias - wsm + ieias;
    return [eias, sias, wsm, -1, ieias, gias, ias, -1];
  }
}

function limitEIAS(eias: number, wereform: IasWereformId): number {
  const cap = wereform !== WF.HUMAN ? IAS_LIMITS.MAX_EIAS_WEREFORMS : IAS_LIMITS.MAX_EIAS;
  return Math.max(IAS_LIMITS.MIN_EIAS, Math.min(cap, eias));
}

function getSequence(state: IasState, weaponType: IasWeaponTypeId): number {
  const { skill, character } = state;
  if (skill === "Jab") {
    if (character === C.DESERT_MERCENARY) return 14;
    if (weaponType === "ONE_HANDED_THRUSTING") return 18;
    if (weaponType === "TWO_HANDED_THRUSTING") return 21;
    if (weaponType === "UNARMED") return 13;
    return -1;
  }
  if (skill === "Impale") {
    if (weaponType === "ONE_HANDED_THRUSTING") return 21;
    if (weaponType === "TWO_HANDED_THRUSTING") return 24;
    if (weaponType === "UNARMED") return 13;
    return -1;
  }
  if (skill === "Double Swing" || skill === "Frenzy") return 17;
  if (skill === "Double Throw") return 12;
  if (
    skill === "Fists of Fire" ||
    skill === "Claws of Thunder" ||
    skill === "Blades of Ice" ||
    skill === "Dragon Claw"
  ) {
    return isSecondWeaponSet(state) ? 16 : 12;
  }
  if (skill === "Cleave") {
    if (weaponType === "ONE_HANDED_SWINGING" || weaponType === "ONE_HANDED_THRUSTING") {
      return 16;
    }
    if (weaponType === "TWO_HANDED_SWORD") return 18;
    if (weaponType === "TWO_HANDED_THRUSTING") return 20;
    if (weaponType === "TWO_HANDED") return 22;
    return -1;
  }
  if (skill === "Mirrored Blades") {
    if (weaponType === "UNARMED") return 17;
    if (weaponType === "ONE_HANDED_SWINGING" || weaponType === "ONE_HANDED_THRUSTING") {
      return 16;
    }
    if (weaponType === "TWO_HANDED_SWORD") return 19;
    if (weaponType === "TWO_HANDED_THRUSTING") return 21;
    if (weaponType === "BOW" || weaponType === "CROSSBOW") return 18;
    if (weaponType === "TWO_HANDED") return 17;
    return -1;
  }
  return -1;
}

function calculateFramesPerDirection(
  state: IasState,
  weaponType: IasWeaponTypeId
): number {
  const skill = getSkillDef(state.skill);
  if (state.skill === "Kick") return state.character === C.ASSASSIN ? 13 : 12;
  if (state.skill === "Dodge") return 9;

  let effectiveType = weaponType;
  if (
    state.character === C.BARBARIAN &&
    effectiveType === "TWO_HANDED_SWORD" &&
    (state.isOneHanded || isSecondWeaponSet(state))
  ) {
    effectiveType = "ONE_HANDED_SWINGING";
  }

  let framesPerDirection = getFramesPerDirectionForType(effectiveType, state.character);

  if (state.skill === "Throw") {
    framesPerDirection = getFramesPerDirectionForType("THROWING", state.character);
  } else if (state.skill === "Dragon Tail" || state.skill === "Dragon Talon") {
    framesPerDirection = 13;
  } else if (state.skill === "Smite") {
    framesPerDirection = 12;
  } else if (state.skill === "Laying Traps") {
    framesPerDirection = 8;
  } else if (skill.isSequence) {
    framesPerDirection = getSequence(state, effectiveType);
  }

  return framesPerDirection;
}

function calculateActionFrame(state: IasState, weaponType: IasWeaponTypeId): number {
  if (state.skill === "Dragon Talon") return 4;
  let effectiveType = weaponType;
  if (
    state.character === C.BARBARIAN &&
    effectiveType === "TWO_HANDED_SWORD" &&
    (state.isOneHanded || state.skill === "Whirlwind" || isSecondWeaponSet(state))
  ) {
    effectiveType = "ONE_HANDED_SWINGING";
  }
  return getActionFrameForType(effectiveType, state.character);
}

function fpd1(
  state: IasState,
  weaponType: IasWeaponTypeId,
  isAlternate: boolean,
  isPrimary: boolean
): number {
  if (isPrimary || state.skill === "Whirlwind") {
    if (isAlternate)
      return getAlternateFramesPerDirectionForType(weaponType, state.character);
    if (state.skill === "Fury") return 7;
    if (state.skill === "Hunger" || state.skill === "Rabies") return 10;
    if (state.wereform === WF.WEREWOLF) return 13;
    if (state.wereform === WF.WEREBEAR) return 12;
    if (
      state.skill === "Dragon Talon" ||
      state.skill === "Strafe" ||
      state.skill === "Zeal" ||
      state.skill === "Fend" ||
      state.skill === "Whirlwind"
    ) {
      return calculateActionFrame(state, weaponType);
    }
    return calculateFramesPerDirection(state, weaponType);
  }
  return 12;
}

function fpd2(state: IasState, weaponType: IasWeaponTypeId): number {
  if (state.skill === "Fury") return 13;
  if (state.wereform === WF.WEREWOLF) return 9;
  if (state.wereform === WF.WEREBEAR) return 10;
  return calculateFramesPerDirection(state, weaponType);
}

function fpd3(state: IasState): number {
  if (state.wereform === WF.WEREWOLF) return 13;
  if (state.wereform === WF.WEREBEAR) return 12;
  return -1;
}

function calculateAnimationSpeed(
  state: IasState,
  weaponType: IasWeaponTypeId,
  frames1: number
): number {
  if (
    state.character === C.DRUID &&
    state.skill === "Kick" &&
    (getWeaponDef(state.primaryWeapon).type === "ONE_HANDED_SWINGING" ||
      getWeaponDef(state.primaryWeapon).type === "TWO_HANDED_SWORD")
  ) {
    return 224;
  }
  let animationSpeed = 256;
  if (state.skill === "Laying Traps") {
    animationSpeed = 128;
  } else if (
    weaponType === "CLAW" &&
    !(
      state.skill === "Fists of Fire" ||
      state.skill === "Claws of Thunder" ||
      state.skill === "Blades of Ice" ||
      state.skill === "Dragon Claw" ||
      state.skill === "Dragon Tail" ||
      state.skill === "Dragon Talon" ||
      state.skill === "Kick"
    )
  ) {
    if (state.wereform === WF.HUMAN && frames1 === 12) animationSpeed = 227;
    else animationSpeed = 208;
  }
  return animationSpeed;
}

function getStartingFrame(state: IasState, weaponType: IasWeaponTypeId): number {
  if (
    (state.character === C.AMAZON || state.character === C.SORCERESS) &&
    (state.skill === "Standard" || state.skill === "Fend" || state.skill === "Zeal")
  ) {
    if (weaponType === "UNARMED") return 1;
    if (
      weaponType === "ONE_HANDED_SWINGING" ||
      weaponType === "TWO_HANDED_SWORD" ||
      weaponType === "ONE_HANDED_THRUSTING" ||
      weaponType === "TWO_HANDED_THRUSTING" ||
      weaponType === "TWO_HANDED"
    ) {
      return 2;
    }
  }
  return 0;
}

function rollbackFactor(skillName: IasSkillName): number {
  if (skillName === "Fury") return 70;
  if (skillName === "Strafe") return 50;
  if (skillName === "Fend") return 30;
  return 100;
}

function rollbackHits(skillName: IasSkillName): number {
  if (skillName === "Zeal" || skillName === "Dragon Talon") return 1;
  if (skillName === "Fury") return 3;
  if (skillName === "Strafe" || skillName === "Fend") return 4;
  return -1;
}

function formatRollbackHitLength(hitLengths: readonly number[]): string {
  if (hitLengths.length === 2) {
    return `(${hitLengths[0]})+${hitLengths[1]}`;
  }
  if (hitLengths.length === 3) {
    return hitLengths[0] === hitLengths[1]
      ? `(${hitLengths[0]})+${hitLengths[2]}`
      : `${hitLengths[0]}+(${hitLengths[1]})+${hitLengths[2]}`;
  }
  if (hitLengths.length === 5) {
    if (hitLengths[1] === hitLengths[2]) {
      return `${hitLengths[0]}+(${hitLengths[1]})+${hitLengths[4]}`;
    }
    if (hitLengths[1] === hitLengths[3]) {
      return `${hitLengths[0]}+${hitLengths[1]}+(${hitLengths[2]}+${hitLengths[3]})+${hitLengths[4]}`;
    }
    return `${hitLengths[0]}+${hitLengths[1]}+(${hitLengths[2]})+${hitLengths[4]}`;
  }
  if (hitLengths.length % 2 === 0) {
    if (hitLengths[1] === hitLengths[3]) {
      if (hitLengths[2] === hitLengths[3]) {
        return `${hitLengths[0]}+(${hitLengths[1]})+${hitLengths[hitLengths.length - 1]}`;
      }
      return `${hitLengths[0]}+(${hitLengths[1]}+${hitLengths[2]})+${hitLengths[hitLengths.length - 1]}`;
    }
    return `${hitLengths[0]}+${hitLengths[1]}+(${hitLengths[2]})+${hitLengths[hitLengths.length - 1]}`;
  }
  return hitLengths.join("+");
}

function frameLengthsNotEqual(
  previous: number | readonly number[],
  next: number | readonly number[]
): boolean {
  if (Array.isArray(previous) && Array.isArray(next)) {
    if (previous.length !== next.length) return true;
    for (let i = 0; i < previous.length; i++) {
      if (previous[i] !== next[i]) return true;
    }
    return false;
  }
  return previous !== next;
}

function doCoreTableLogic(
  state: IasState,
  visibility: IasVisibility,
  weapon: IasWeapon,
  framesPerDirection1: number,
  isPrimary: boolean
): RawBreakpointTable[] {
  const skill = getSkillDef(state.skill);
  const weaponType = weapon.type;

  const framesPerDirectionHuman = calculateFramesPerDirection(state, weaponType);
  const framesPerDirection2 = fpd2(state, weaponType);
  const framesPerDirection3 = fpd3(state);
  const animationSpeed = calculateAnimationSpeed(state, weaponType, framesPerDirection1);
  const startingFrame = getStartingFrame(state, weaponType);
  const eiasValues = calculateEIAS(state, visibility, isPrimary);
  const eias = state.tableVariable === TV.EIAS ? 0 : eiasValues[0];
  const speedReduction = framesPerDirection3 / framesPerDirectionHuman;
  const offset =
    skill.isSequence || skill.isRollback || state.skill === "Whirlwind" ? 0 : 1;
  const startingAcceleration = state.tableVariable === TV.EIAS ? IAS_LIMITS.MIN_EIAS : 0;
  const maxAccelerationIncrease = getMaxAccelerationIncrease(state);
  const trueMaxAccelerationIncrease =
    state.tableVariable === TV.EIAS ? IAS_LIMITS.MAX_EIAS : maxAccelerationIncrease;

  const tables: RawBreakpointTable[] = [{ eiasValues, entries: [] }];
  const previousFrameLengths: (number | number[])[] = [0];

  if (state.skill === "Strafe" || state.skill === "Fend") {
    tables.push({ eiasValues, entries: [] });
    previousFrameLengths.push([0]);
  }

  let lastSpeedIncrease = 0;
  const isRollbackSkill =
    state.skill === "Fury" ||
    state.skill === "Strafe" ||
    state.skill === "Fend" ||
    state.skill === "Dragon Talon" ||
    state.skill === "Zeal";
  const usesDualWieldAvg = eiasValues[3] !== -1;

  for (
    let acceleration = startingAcceleration;
    acceleration <= trueMaxAccelerationIncrease;
    acceleration++
  ) {
    const accelerationModified =
      !usesDualWieldAvg &&
      state.tableVariable ===
        (isPrimary ? TV.SECONDARY_WEAPON_IAS : TV.PRIMARY_WEAPON_IAS)
        ? 0
        : acceleration;

    const limited = limitEIAS(eias + accelerationModified, state.wereform);
    const speedIncrease =
      state.wereform === WF.HUMAN
        ? trun((animationSpeed * (100 + limited)) / 100)
        : trun(
            (animationSpeed + trun((animationSpeed * limited) / 100)) * speedReduction
          );

    if (speedIncrease === lastSpeedIncrease || speedIncrease <= 0) continue;
    lastSpeedIncrease = speedIncrease;

    let firstHitLength = (256 * (framesPerDirection1 - startingFrame)) / speedIncrease;
    if (state.skill === "Whirlwind") firstHitLength = trun(firstHitLength);
    else firstHitLength = Math.ceil(firstHitLength) - offset;

    if (isRollbackSkill) {
      const hitLengths = [firstHitLength];
      const rbf = rollbackFactor(state.skill);
      const rollbacks = [startingFrame];
      const hits = rollbackHits(state.skill);

      for (let hit = 0; hit < hits; hit++) {
        const rollback = trun(
          (trun((256 * rollbacks[hit] + speedIncrease * hitLengths[hit]) / 256) *
            (100 - rbf)) /
            100
        );
        const nextHitLength = Math.ceil(
          (256 * (framesPerDirection1 - rollback)) / speedIncrease
        );

        rollbacks.push(rollback);
        hitLengths.push(nextHitLength);

        if ((state.skill === "Strafe" || state.skill === "Fend") && hit === hits - 2) {
          const oscillatingOdd = [...hitLengths];
          const lastHitLength =
            Math.ceil(
              (256 * (framesPerDirection2 - rollbacks[rollbacks.length - 1])) /
                speedIncrease
            ) - 1;
          oscillatingOdd.push(lastHitLength);

          if (frameLengthsNotEqual(previousFrameLengths[1], oscillatingOdd)) {
            previousFrameLengths[1] = oscillatingOdd;
            tables[1].entries.push([
              acceleration + eias,
              formatRollbackHitLength(oscillatingOdd),
            ]);
          }
        }
      }

      const lastHitLength =
        Math.ceil(
          (256 * (framesPerDirection2 - rollbacks[rollbacks.length - 1])) / speedIncrease
        ) - 1;
      hitLengths.push(lastHitLength);

      if (frameLengthsNotEqual(previousFrameLengths[0], hitLengths)) {
        previousFrameLengths[0] = hitLengths;
        tables[0].entries.push([
          acceleration + eias,
          formatRollbackHitLength(hitLengths),
        ]);
      }
    } else if (frameLengthsNotEqual(previousFrameLengths[0], firstHitLength)) {
      previousFrameLengths[0] = firstHitLength;
      tables[0].entries.push([acceleration + eias, firstHitLength]);
    }
  }

  return tables;
}

function averageToCeiling(a: number, b: number): number {
  return Math.ceil((a + b) / 2);
}

function mergeAccelerationTables(
  left: RawBreakpointTable,
  right: RawBreakpointTable
): RawBreakpointTable {
  const merge: [0 | 1, [number, number]][] = [];
  let leftLast: [number, number] | null = null;
  let rightLast: [number, number] | null = null;

  for (const bp of left.entries) {
    const numericBp: [number, number] = [bp[0], Number(bp[1])];
    if (leftLast === null) leftLast = numericBp;
    else merge.push([0, numericBp]);
  }
  for (const bp of right.entries) {
    const numericBp: [number, number] = [bp[0], Number(bp[1])];
    if (rightLast === null) rightLast = numericBp;
    else merge.push([1, numericBp]);
  }

  const slowerTable = left.eiasValues[0] > right.eiasValues[0] ? right : left;
  if (!leftLast || !rightLast) {
    return { eiasValues: slowerTable.eiasValues, entries: [] };
  }

  let averageLastFpa = averageToCeiling(leftLast[1], rightLast[1]);
  merge.sort((a, b) => a[1][0] - b[1][0]);
  const merged: [number, number][] = [
    [Math.min(leftLast[0], rightLast[0]), averageLastFpa],
  ];

  for (const [hand, bp] of merge) {
    const [acceleration, fpa] = bp;
    if (hand === 0) {
      if (leftLast[1] > fpa) {
        leftLast = bp;
        const average = averageToCeiling(fpa, rightLast[1]);
        if (average < averageLastFpa) {
          averageLastFpa = average;
          merged.push([acceleration, average]);
        }
      }
    } else if (rightLast[1] > fpa) {
      rightLast = bp;
      const average = averageToCeiling(leftLast[1], fpa);
      if (average < averageLastFpa) {
        averageLastFpa = average;
        merged.push([acceleration, average]);
      }
    }
  }

  return {
    eiasValues: slowerTable.eiasValues,
    entries: merged,
  };
}

function checkTablesNotEqual(a: RawBreakpointTable, b: RawBreakpointTable): boolean {
  if (a.entries.length !== b.entries.length) return true;
  for (let i = 0; i < a.entries.length; i++) {
    if (a.entries[i][0] !== b.entries[i][0] || a.entries[i][1] !== b.entries[i][1]) {
      return true;
    }
  }
  return false;
}

function convertEIAStoVariable(
  tableVariable: IasTableVariableId,
  neededEias: number,
  eiasValues: EiasTuple
): number | null {
  const remainingEias = neededEias - eiasValues[1] + eiasValues[2];
  switch (tableVariable) {
    case TV.EIAS:
      return neededEias;
    case TV.PRIMARY_WEAPON_IAS:
    case TV.SECONDARY_WEAPON_IAS: {
      const ca = 2 * neededEias;
      const cb = 2 * eiasValues[1];
      const otherWias =
        tableVariable === TV.SECONDARY_WEAPON_IAS ? eiasValues[6] : eiasValues[7];
      const cc = convertIAStoEIAS(eiasValues[5] + Math.max(0, otherWias));
      const ce = ca - cb + eiasValues[2] + eiasValues[3] - cc;
      if (ce >= 120) return null;
      const cd = convertEIAStoIAS(ce);
      return cd - eiasValues[5];
    }
    case TV.IAS: {
      if (remainingEias >= 120) return null;
      return Math.max(0, convertEIAStoIAS(remainingEias) - eiasValues[5] - eiasValues[6]);
    }
    case TV.FANATICISM:
    case TV.BURST_OF_SPEED:
    case TV.WEREWOLF:
    case TV.MAUL:
    case TV.FRENZY: {
      const calc = getTableVariableSkillCalc(tableVariable);
      return calc ? calc.getLevelFromEias(neededEias - eiasValues[0]) : null;
    }
    default:
      return null;
  }
}

export function getTableVariableColumnLabel(
  tableVariable: IasTableVariableId,
  skillName: IasSkillName
): LocalizedName {
  switch (tableVariable) {
    case TV.EIAS:
      return { ru: "EIAS", en: "EIAS" };
    case TV.PRIMARY_WEAPON_IAS:
    case TV.SECONDARY_WEAPON_IAS:
      return { ru: "WIAS", en: "WIAS" };
    case TV.IAS:
      return { ru: "IAS", en: "IAS" };
    case TV.FANATICISM:
    case TV.BURST_OF_SPEED:
    case TV.WEREWOLF:
    case TV.MAUL:
    case TV.FRENZY:
      return skillName === "Dodge"
        ? { ru: "Фанатизм", en: "Fanaticism" }
        : { ru: "Ур. навыка", en: "Skill Level" };
    default:
      return { ru: "Значение", en: "Value" };
  }
}

function finalizeTable(
  id: string,
  title: LocalizedName,
  subtitle: LocalizedName | undefined,
  raw: RawBreakpointTable,
  state: IasState
): IasBreakpointTable {
  const rows: IasBreakpointRow[] = [];
  let isFirstBp = true;

  for (const [eias, fpa] of raw.entries) {
    let value = convertEIAStoVariable(state.tableVariable, eias, raw.eiasValues);
    if (value === null || !Number.isFinite(value)) break;
    if (isFirstBp && value < 0) value = 0;
    else if (
      (state.tableVariable === TV.PRIMARY_WEAPON_IAS ||
        state.tableVariable === TV.SECONDARY_WEAPON_IAS) &&
      value > IAS_LIMITS.MAX_IAS_WEAPON
    ) {
      break;
    }

    const rate =
      typeof fpa === "number" && fpa > 0 ? Math.round((25 / fpa) * 100) / 100 : null;
    rows.push({ value, eias, fpa, rate });
    isFirstBp = false;
  }

  return {
    id,
    title,
    subtitle,
    variableLabel: getTableVariableColumnLabel(state.tableVariable, state.skill),
    rows,
  };
}

function collectNotices(state: IasState): IasNotice[] {
  const notices: IasNotice[] = [];
  const skill = getSkillDef(state.skill);
  const primaryWeapon = getWeaponDef(state.primaryWeapon);
  const secondSet = isSecondWeaponSet(state);

  if (state.wereform !== WF.HUMAN && secondSet && state.skill === "Standard") {
    notices.push({
      id: "wereform-dw-bug",
      tone: "warning",
      text: {
        ru: "Использование обычной атаки с двумя оружиями в облике оборотня в D2R багнуто: после первого успешного удара персонаж не может атаковать до смены оружия, повторного превращения или входа/выхода из города.",
        en: "Using Standard Attack while dual wielding in a wereform will not let you attack after your first successful attack until you swap weapons, remorph, or enter and exit town. Currently bugged in D2R.",
      },
    });
  }

  if (state.character === C.FRENZY_BARBARIAN) {
    notices.push({
      id: "a5-frenzy-merc",
      tone: "info",
      text: {
        ru: `Для навыка «${skill.label.ru}» у наёмника V акта полевые тесты не проводились, однако расчёт с высокой вероятностью точен.`,
        en: `No testing has been done for ${skill.name} yet for the Act 5 Mercenary. It's extremely likely correct, though.`,
      },
    });
  }

  if (
    isPlayableCharacter(state.character) &&
    (isDualWieldedSequenceSkill(skill) || state.skill === "Whirlwind")
  ) {
    notices.push({
      id: "dw-sequence-bug",
      tone: "warning",
      text: {
        ru: "Этот навык относится к последовательным атакам с двумя оружиями и подвержен известному багу D2R: характеристики оружия не меняются на кадрах удара, что влияет на порядок расчёта WIAS основного и дополнительного оружия (кроме Вихря).",
        en: "This skill is a dual wielded sequence skill, which means it's impacted by a major bug: weapon stats do not swap on hit frames as they should, affecting when primary and secondary weapon IAS is calculated (except for Whirlwind).",
      },
    });
  }

  if (state.skill === "Kick") {
    notices.push({
      id: "kick-barrels",
      tone: "info",
      text: {
        ru: "Анимация пинка бочек/урн (не финишер Ассасина). В облике оборотня данные могут отличаться.",
        en: "Kicking barrels/urns (not Assassin finishers). Might be inaccurate in wereform.",
      },
    });
  } else if (state.skill === "Dodge") {
    notices.push({
      id: "dodge-all",
      tone: "info",
      text: {
        ru: "Таблица применима к Уклонению (Dodge), Увёртыванию (Avoid) и Ускользанию (Evade).",
        en: "This table applies to Dodge, Avoid, and Evade.",
      },
    });
  } else if (state.skill === "Double Throw") {
    notices.push({
      id: "double-throw-bug",
      tone: "warning",
      text: {
        ru: "Двойной бросок сильно подвержен багу последовательных атак с двумя оружиями: даже дистанция до цели может менять фактическое поведение.",
        en: "Double Throw is heavily impacted by the dual wielded sequence skill bug. Even the distance you stand from the monster you're targeting will have different bug outcomes.",
      },
    });
  } else if (state.skill === "Whirlwind") {
    notices.push({
      id: "whirlwind-hits",
      tone: "info",
      text: secondSet
        ? {
            ru: "Первые два удара Вихря происходят на 4-м и 8-м кадре, далее скорость берётся из таблицы. Третья таблица показывает итоговую скорость обоих оружий в игре (объединение первых двух таблиц).",
            en: "The first two Whirlwind hits are on the 4th and 8th frame, then the table is used to decide the rest. The third table is the combined in-game speed of both weapons.",
          }
        : {
            ru: "Первые два удара Вихря происходят на 4-м и 8-м кадре, далее скорость определяется по таблице.",
            en: "The first two Whirlwind hits are on the 4th and 8th frame, then the table is used to decide the rest.",
          },
    });
  } else if (state.skill === "Strafe" && primaryWeapon.type === "CROSSBOW") {
    notices.push({
      id: "strafe-xbow",
      tone: "info",
      text: {
        ru: "Первая таблица — для чётного числа стрел из арбалета, вторая — для нечётного числа стрел.",
        en: "The first table is Strafing an even amount of arrows with a Crossbow; the second table is for an odd amount of arrows.",
      },
    });
  } else if (state.tableVariable !== TV.EIAS) {
    if (state.skill === "Cleave") {
      notices.push({
        id: "cleave-level",
        tone: "info",
        text: {
          ru: "Укажите уровень навыка «Рассечение» (Cleave) — он даёт собственное масштабируемое EIAS.",
          en: "Be sure to set your Cleave skill level — it grants diminishingly scaling EIAS per level.",
        },
      });
    } else if (state.skill === "Mirrored Blades") {
      notices.push({
        id: "mirrored-blades-level",
        tone: "info",
        text: {
          ru: "Укажите уровень навыка «Зеркальные клинки» (Mirrored Blades) — он даёт собственное масштабируемое EIAS.",
          en: "Be sure to set your Mirrored Blades skill level — it grants diminishingly scaling EIAS per level.",
        },
      });
    }
  }

  return notices;
}

export function calculateIasResult(rawState: IasState): IasCalculationResult {
  const state = normalizeIasState(rawState);
  const visibility = getIasVisibility(state);
  const primaryWeapon = getWeaponDef(state.primaryWeapon);
  const secondaryWeapon = getWeaponDef(state.secondaryWeapon);
  const secondSet = isSecondWeaponSet(state);
  const skill = getSkillDef(state.skill);

  const notices = collectNotices(state);
  const tables: IasBreakpointTable[] = [];

  const primaryRaw = doCoreTableLogic(
    state,
    visibility,
    primaryWeapon,
    fpd1(state, primaryWeapon.type, false, true),
    true
  );

  if (
    state.wereform === WF.HUMAN &&
    isPlayableCharacter(state.character) &&
    state.skill === "Standard"
  ) {
    const hasAlt = hasAlternateAnimationForType(primaryWeapon.type, state.character);
    let altRaw: RawBreakpointTable | null = null;
    if (hasAlt) {
      const candidate = doCoreTableLogic(
        state,
        visibility,
        primaryWeapon,
        fpd1(state, primaryWeapon.type, true, true),
        true
      )[0];
      if (checkTablesNotEqual(primaryRaw[0], candidate)) {
        altRaw = candidate;
      }
    }

    tables.push(
      finalizeTable(
        "primary-a1",
        altRaw
          ? { ru: "Основное (Анимация 1)", en: "Primary (Attack 1)" }
          : secondSet
            ? { ru: "Основное оружие", en: "Primary Weapon" }
            : skill.label,
        {
          ru: `${primaryWeapon.name} [${primaryWeapon.wsm}]`,
          en: `${primaryWeapon.name} [${primaryWeapon.wsm}]`,
        },
        primaryRaw[0],
        state
      )
    );

    if (altRaw) {
      tables.push(
        finalizeTable(
          "primary-a2",
          { ru: "Основное (Анимация 2)", en: "Primary (Attack 2)" },
          {
            ru: `${primaryWeapon.name} [${primaryWeapon.wsm}]`,
            en: `${primaryWeapon.name} [${primaryWeapon.wsm}]`,
          },
          altRaw,
          state
        )
      );
    }

    if (secondSet) {
      const secondaryRaw = doCoreTableLogic(
        state,
        visibility,
        secondaryWeapon,
        fpd1(state, secondaryWeapon.type, false, false),
        false
      )[0];
      tables.push(
        finalizeTable(
          "secondary",
          { ru: "Доп. оружие (левая рука)", en: "Secondary Weapon" },
          {
            ru: `${secondaryWeapon.name} [${secondaryWeapon.wsm}]`,
            en: `${secondaryWeapon.name} [${secondaryWeapon.wsm}]`,
          },
          secondaryRaw,
          state
        )
      );
    }
  } else if (state.skill === "Whirlwind" && secondSet) {
    const secondaryRaw = doCoreTableLogic(
      state,
      visibility,
      secondaryWeapon,
      fpd1(state, secondaryWeapon.type, false, false),
      false
    )[0];
    const mergedRaw = mergeAccelerationTables(primaryRaw[0], secondaryRaw);

    tables.push(
      finalizeTable(
        "ww-primary",
        { ru: "Основное оружие", en: "Primary Weapon" },
        {
          ru: `${primaryWeapon.name} [${primaryWeapon.wsm}]`,
          en: `${primaryWeapon.name} [${primaryWeapon.wsm}]`,
        },
        primaryRaw[0],
        state
      ),
      finalizeTable(
        "ww-secondary",
        { ru: "Доп. оружие", en: "Secondary Weapon" },
        {
          ru: `${secondaryWeapon.name} [${secondaryWeapon.wsm}]`,
          en: `${secondaryWeapon.name} [${secondaryWeapon.wsm}]`,
        },
        secondaryRaw,
        state
      ),
      finalizeTable(
        "ww-combined",
        { ru: "Итого (в игре)", en: "Combined (In-game)" },
        { ru: "Оба оружия", en: "Both weapons" },
        mergedRaw,
        state
      )
    );
  } else {
    const weaponSubtitle: LocalizedName | undefined =
      state.skill === "Dodge"
        ? undefined
        : secondSet
          ? {
              ru: `${primaryWeapon.name} [${primaryWeapon.wsm}] + ${secondaryWeapon.name} [${secondaryWeapon.wsm}]`,
              en: `${primaryWeapon.name} [${primaryWeapon.wsm}] + ${secondaryWeapon.name} [${secondaryWeapon.wsm}]`,
            }
          : {
              ru: `${primaryWeapon.name} [${primaryWeapon.wsm}]`,
              en: `${primaryWeapon.name} [${primaryWeapon.wsm}]`,
            };

    if (state.skill !== "Strafe" || primaryWeapon.type === "CROSSBOW") {
      const title: LocalizedName =
        state.skill === "Strafe"
          ? { ru: "Чётное число стрел", en: "Even Arrows" }
          : state.skill === "Fend"
            ? { ru: "Чётное число ударов", en: "Even Hits" }
            : skill.label;
      tables.push(finalizeTable("main-0", title, weaponSubtitle, primaryRaw[0], state));
    }

    if (primaryRaw.length > 1) {
      const title: LocalizedName =
        state.skill === "Strafe"
          ? primaryWeapon.type === "CROSSBOW"
            ? { ru: "Нечётное число стрел", en: "Odd Arrows" }
            : skill.label
          : { ru: "Нечётное число ударов", en: "Odd Hits" };
      tables.push(finalizeTable("main-1", title, weaponSubtitle, primaryRaw[1], state));
    }
  }

  const baseValues = primaryRaw[0].eiasValues;
  return {
    tables,
    notices,
    summary: {
      baseEias: baseValues[0],
      sias: baseValues[1],
      capEias:
        state.wereform !== WF.HUMAN ? IAS_LIMITS.MAX_EIAS_WEREFORMS : IAS_LIMITS.MAX_EIAS,
      minEias: IAS_LIMITS.MIN_EIAS,
      isDualWield: secondSet,
      primaryWsm: primaryWeapon.wsm,
      secondaryWsm: secondSet ? secondaryWeapon.wsm : null,
    },
  };
}

export function encodeIasLinkData(rawState: IasState): string {
  const state = normalizeIasState(rawState);
  const parts = [
    state.character,
    state.wereform,
    state.primaryWeapon,
    state.primaryWeaponIAS,
    state.isOneHanded ? 1 : 0,
    state.secondaryWeapon,
    state.secondaryWeaponIAS,
    state.skill,
    state.tableVariable,
    state.ias,
    state.fanaticism,
    state.burstOfSpeed,
    state.werewolf,
    state.maul,
    state.frenzy,
    state.markOfBear ? 1 : 0,
    state.purge,
    state.cleave,
    state.mirroredBlades,
    state.holyFreeze,
    state.slowedBy,
    state.decrepify ? 1 : 0,
    state.chilled ? 1 : 0,
    state.lethargy ? 1 : 0,
  ];
  return parts.join(IAS_LINK_SEPARATOR).replace(/ /g, "_");
}

export function decodeIasLinkData(data: string): IasState | null {
  if (!data || typeof data !== "string") return null;

  // Note: some weapon names contain hyphens (e.g. "Bec-de-Corbin", "Chu-Ko-Nu",
  // "Silver-edged Axe", "Two-Handed Sword"), so we parse cautiously.
  const defaults = createDefaultIasState();
  const rawTokens = data.split(IAS_LINK_SEPARATOR);
  if (rawTokens.length < 24) return null;

  const readInt = (token: string | undefined, fallback: number): number => {
    if (token === undefined) return fallback;
    const parsed = Number.parseInt(token, 10);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const readBool = (token: string | undefined): boolean => readInt(token, 0) !== 0;

  // Rebuild tokens accounting for weapon names with internal hyphens.
  const character = readInt(rawTokens[0], defaults.character) as IasCharacterId;
  const wereform = readInt(rawTokens[1], defaults.wereform) as IasWereformId;

  // From index 2 onwards: primaryWeapon (1+ tokens), primaryWIAS (int), isOneHanded (0/1),
  // secondaryWeapon (1+ tokens), secondaryWIAS (int), skillName (1 token), and 16 trailing numeric fields.
  const trailingCount = 16;
  const tailStart = rawTokens.length - trailingCount;
  if (tailStart < 8) return null;

  const skillNameRaw = rawTokens[tailStart - 1].replace(/_/g, " ") as IasSkillName;
  const secondaryWeaponIAS = readInt(rawTokens[tailStart - 2], 0);
  const middle = rawTokens.slice(2, tailStart - 2);
  // middle contains: primaryWeapon..., primaryWIAS, isOneHanded, secondaryWeapon...
  let primaryWeapon = defaults.primaryWeapon;
  let primaryWeaponIAS = 0;
  let isOneHanded = false;
  let secondaryWeapon = defaults.secondaryWeapon;

  let matched = false;
  for (let i = 1; i <= middle.length - 3; i++) {
    const pName = middle.slice(0, i).join(IAS_LINK_SEPARATOR).replace(/_/g, " ");
    const sName = middle
      .slice(i + 2)
      .join(IAS_LINK_SEPARATOR)
      .replace(/_/g, " ");
    if (
      IAS_WEAPON_MAP.has(pName) &&
      IAS_WEAPON_MAP.has(sName) &&
      /^\d+$/.test(middle[i]) &&
      /^[01]$/.test(middle[i + 1])
    ) {
      primaryWeapon = pName;
      primaryWeaponIAS = readInt(middle[i], 0);
      isOneHanded = readBool(middle[i + 1]);
      secondaryWeapon = sName;
      matched = true;
      break;
    }
  }
  if (!matched) {
    primaryWeapon = rawTokens[2].replace(/_/g, " ");
    primaryWeaponIAS = readInt(rawTokens[3], 0);
    isOneHanded = readBool(rawTokens[4]);
    secondaryWeapon = rawTokens[5].replace(/_/g, " ");
  }

  const tail = rawTokens.slice(tailStart);

  return normalizeIasState({
    character,
    wereform,
    primaryWeapon,
    primaryWeaponIAS,
    isOneHanded,
    secondaryWeapon,
    secondaryWeaponIAS,
    skill: IAS_SKILL_MAP.has(skillNameRaw) ? skillNameRaw : defaults.skill,
    tableVariable: readInt(tail[0], defaults.tableVariable) as IasTableVariableId,
    ias: readInt(tail[1], 0),
    fanaticism: readInt(tail[2], 0),
    burstOfSpeed: readInt(tail[3], 0),
    werewolf: readInt(tail[4], 0),
    maul: readInt(tail[5], 0),
    frenzy: readInt(tail[6], 0),
    markOfBear: readBool(tail[7]),
    purge: readInt(tail[8], 0),
    cleave: readInt(tail[9], 1),
    mirroredBlades: readInt(tail[10], 1),
    holyFreeze: readInt(tail[11], 0),
    slowedBy: readInt(tail[12], 0),
    decrepify: readBool(tail[13]),
    chilled: readBool(tail[14]),
    lethargy: readBool(tail[15]),
  });
}
