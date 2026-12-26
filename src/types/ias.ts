import type { LocalizedName } from "@/types/runeword";

export const IAS_CHARACTER = {
  AMAZON: 0,
  ASSASSIN: 1,
  BARBARIAN: 2,
  DRUID: 3,
  NECROMANCER: 4,
  PALADIN: 5,
  SORCERESS: 6,
  WARLOCK: 11,
  // Mercenaries
  ROGUE_SCOUT: 7,
  DESERT_MERCENARY: 8,
  BASH_BARBARIAN: 9,
  FRENZY_BARBARIAN: 10,
} as const;

export type IasCharacterId = (typeof IAS_CHARACTER)[keyof typeof IAS_CHARACTER];

export const IAS_WEREFORM = {
  HUMAN: 0,
  WEREBEAR: 1,
  WEREWOLF: 2,
} as const;

export type IasWereformId = (typeof IAS_WEREFORM)[keyof typeof IAS_WEREFORM];

export const IAS_TABLE_VARIABLE = {
  EIAS: 0,
  IAS: 1,
  FANATICISM: 2,
  PRIMARY_WEAPON_IAS: 3,
  SECONDARY_WEAPON_IAS: 4,
  BURST_OF_SPEED: 5,
  WEREWOLF: 6,
  FRENZY: 7,
  MAUL: 8,
} as const;

export type IasTableVariableId =
  (typeof IAS_TABLE_VARIABLE)[keyof typeof IAS_TABLE_VARIABLE];

export type IasWeaponTypeId =
  | "UNARMED"
  | "CLAW"
  | "ONE_HANDED_SWINGING"
  | "ONE_HANDED_THRUSTING"
  | "TWO_HANDED_SWORD"
  | "TWO_HANDED_THRUSTING"
  | "TWO_HANDED"
  | "BOW"
  | "CROSSBOW"
  | "THROWING";

export type IasItemClass =
  | "None"
  | "Axe"
  | "Dagger"
  | "Polearm"
  | "Javelin"
  | "Spear"
  | "Sword"
  | "Mace"
  | "Missile"
  | "Staff"
  | "Orb"
  | "Claw"
  | "Throwing";

export type IasSkillName =
  | "Standard"
  | "Throw"
  | "Kick"
  | "Dodge"
  | "Impale"
  | "Jab"
  | "Strafe"
  | "Fend"
  | "Tiger Strike"
  | "Cobra Strike"
  | "Phoenix Strike"
  | "Fists of Fire"
  | "Claws of Thunder"
  | "Blades of Ice"
  | "Dragon Claw"
  | "Dragon Tail"
  | "Dragon Talon"
  | "Laying Traps"
  | "Double Swing"
  | "Frenzy"
  | "Taunt"
  | "Double Throw"
  | "Whirlwind"
  | "Concentrate"
  | "Berserk"
  | "Bash"
  | "Stun"
  | "Feral Rage"
  | "Hunger"
  | "Rabies"
  | "Fury"
  | "Zeal"
  | "Smite"
  | "Sacrifice"
  | "Vengeance"
  | "Conversion"
  | "Cleave"
  | "Mirrored Blades";

export interface IasCharacterInfo {
  id: IasCharacterId;
  name: LocalizedName;
  group: "class" | "mercenary";
  portrait: string;
}

export interface IasWereformInfo {
  id: IasWereformId;
  name: LocalizedName;
}

export interface IasTableVariableInfo {
  id: IasTableVariableId;
  name: LocalizedName;
}

export interface IasSkillDefinition {
  name: IasSkillName;
  label: LocalizedName;
  canDualWield: boolean;
  isDualWieldOnly: boolean;
  isSequence: boolean;
  isRollback: boolean;
}

export type IasFrameDataEntry =
  number | readonly [number, number] | readonly [number, number, number];

export interface IasWeaponTypeDefinition {
  id: IasWeaponTypeId;
  isMelee: boolean;
  isOneHand: boolean;
  frameData: ReadonlyMap<IasCharacterId, IasFrameDataEntry>;
}

export interface IasWeapon {
  name: string;
  wsm: number;
  type: IasWeaponTypeId;
  itemClass: IasItemClass;
  maxSockets: number;
}

export interface IasState {
  character: IasCharacterId;
  wereform: IasWereformId;
  skill: IasSkillName;
  tableVariable: IasTableVariableId;
  primaryWeapon: string;
  isOneHanded: boolean;
  primaryWeaponIAS: number;
  secondaryWeapon: string;
  secondaryWeaponIAS: number;
  ias: number;
  fanaticism: number;
  burstOfSpeed: number;
  werewolf: number;
  maul: number;
  frenzy: number;
  markOfBear: boolean;
  purge: number;
  cleave: number;
  mirroredBlades: number;
  holyFreeze: number;
  slowedBy: number;
  decrepify: boolean;
  chilled: boolean;
  lethargy: boolean;
}

export interface IasVisibility {
  wereform: boolean;
  wereformWerewolf: boolean;
  tableVariable: boolean;
  primaryWeapon: boolean;
  isOneHanded: boolean;
  primaryWeaponIAS: boolean;
  secondaryWeapon: boolean;
  secondaryWeaponIAS: boolean;
  ias: boolean;
  fanaticism: boolean;
  burstOfSpeed: boolean;
  werewolf: boolean;
  maul: boolean;
  frenzy: boolean;
  markOfBear: boolean;
  purge: boolean;
  cleave: boolean;
  mirroredBlades: boolean;
  holyFreeze: boolean;
  slowedBy: boolean;
  decrepify: boolean;
  chilled: boolean;
  lethargy: boolean;
}

export interface IasBreakpointRow {
  value: number;
  eias: number;
  fpa: number | string;
  rate: number | null;
}

export interface IasBreakpointTable {
  id: string;
  title: LocalizedName;
  subtitle?: LocalizedName;
  variableLabel: LocalizedName;
  rows: IasBreakpointRow[];
}

export interface IasNotice {
  id: string;
  tone: "info" | "warning";
  text: LocalizedName;
}

export interface IasSummary {
  baseEias: number;
  sias: number;
  capEias: number;
  minEias: number;
  isDualWield: boolean;
  primaryWsm: number;
  secondaryWsm: number | null;
}

export interface IasCalculationResult {
  tables: IasBreakpointTable[];
  notices: IasNotice[];
  summary: IasSummary;
}
