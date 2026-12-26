import {
  IAS_CHARACTER,
  IAS_TABLE_VARIABLE,
  IAS_WEREFORM,
  type IasCharacterId,
  type IasCharacterInfo,
  type IasFrameDataEntry,
  type IasItemClass,
  type IasSkillDefinition,
  type IasSkillName,
  type IasTableVariableId,
  type IasTableVariableInfo,
  type IasWeapon,
  type IasWeaponTypeDefinition,
  type IasWeaponTypeId,
  type IasWereformInfo,
} from "@/types/ias";
import type { LocalizedName } from "@/types/runeword";

export const IAS_CALC_VERSION = "v1.2.6";
export const IAS_CALC_PATCH = "D2R 3.3";
export const IAS_SOURCE_URL = "https://warren1001.github.io/IAS_Calculator/";
export const IAS_REPO_URL = "https://github.com/Warren1001/IAS_Calculator";

export const IAS_LIMITS = {
  MAX_EIAS: 75,
  MIN_EIAS: -85,
  MAX_EIAS_WEREFORMS: 150,
  MAX_IAS_ACCELERATION_WEAPON: 60,
  MAX_IAS_ACCELERATION_CHARACTER: 88,
  MAX_IAS_ACCELERATION_CHARACTER_TWO_HANDED: 83,
  MAX_IAS_ACCELERATION_MERCENARY: 78,
  MAX_IAS_WEAPON: 120,
  MAX_SKILL_LEVEL: 60,
  MAX_SLOWED_BY: 50,
} as const;

export const IAS_LINK_SEPARATOR = "-";

export const IAS_CHARACTERS: readonly IasCharacterInfo[] = [
  {
    id: IAS_CHARACTER.AMAZON,
    name: { ru: "Амазонка", en: "Amazon" },
    group: "class",
    portrait: "images/planner/classes/amazon.png",
  },
  {
    id: IAS_CHARACTER.ASSASSIN,
    name: { ru: "Ассасин", en: "Assassin" },
    group: "class",
    portrait: "images/planner/classes/assassin.png",
  },
  {
    id: IAS_CHARACTER.BARBARIAN,
    name: { ru: "Варвар", en: "Barbarian" },
    group: "class",
    portrait: "images/planner/classes/barbarian.png",
  },
  {
    id: IAS_CHARACTER.DRUID,
    name: { ru: "Друид", en: "Druid" },
    group: "class",
    portrait: "images/planner/classes/druid.png",
  },
  {
    id: IAS_CHARACTER.NECROMANCER,
    name: { ru: "Некромант", en: "Necromancer" },
    group: "class",
    portrait: "images/planner/classes/necromancer.png",
  },
  {
    id: IAS_CHARACTER.PALADIN,
    name: { ru: "Паладин", en: "Paladin" },
    group: "class",
    portrait: "images/planner/classes/paladin.png",
  },
  {
    id: IAS_CHARACTER.SORCERESS,
    name: { ru: "Волшебница", en: "Sorceress" },
    group: "class",
    portrait: "images/planner/classes/sorceress.png",
  },
  {
    id: IAS_CHARACTER.WARLOCK,
    name: { ru: "Чернокнижник", en: "Warlock" },
    group: "class",
    portrait: "images/planner/classes/warlock.png",
  },
  {
    id: IAS_CHARACTER.ROGUE_SCOUT,
    name: { ru: "Разбойница (Акт I)", en: "Rogue Scout (Act I)" },
    group: "mercenary",
    portrait: "images/planner/mercenaries/act1.png",
  },
  {
    id: IAS_CHARACTER.DESERT_MERCENARY,
    name: { ru: "Пустынный наёмник (Акт II)", en: "Desert Mercenary (Act II)" },
    group: "mercenary",
    portrait: "images/planner/mercenaries/act2.png",
  },
  {
    id: IAS_CHARACTER.BASH_BARBARIAN,
    name: { ru: "Варвар · Удар (Акт V)", en: "Bash Barbarian (Act V)" },
    group: "mercenary",
    portrait: "images/planner/mercenaries/act5.png",
  },
  {
    id: IAS_CHARACTER.FRENZY_BARBARIAN,
    name: { ru: "Варвар · Бешенство (Акт V)", en: "Frenzy Barbarian (Act V)" },
    group: "mercenary",
    portrait: "images/planner/mercenaries/act5.png",
  },
];

export const IAS_CHARACTER_MAP = new Map<IasCharacterId, IasCharacterInfo>(
  IAS_CHARACTERS.map((entry) => [entry.id, entry])
);

export const IAS_WEREFORMS: readonly IasWereformInfo[] = [
  { id: IAS_WEREFORM.HUMAN, name: { ru: "Нет", en: "None" } },
  { id: IAS_WEREFORM.WEREBEAR, name: { ru: "Оборотень-медведь", en: "Werebear" } },
  { id: IAS_WEREFORM.WEREWOLF, name: { ru: "Оборотень-волк", en: "Werewolf" } },
];

export const IAS_TABLE_VARIABLES: readonly IasTableVariableInfo[] = [
  { id: IAS_TABLE_VARIABLE.EIAS, name: { ru: "EIAS", en: "EIAS" } },
  { id: IAS_TABLE_VARIABLE.IAS, name: { ru: "IAS", en: "IAS" } },
  { id: IAS_TABLE_VARIABLE.FANATICISM, name: { ru: "Фанатизм", en: "Fanaticism" } },
  {
    id: IAS_TABLE_VARIABLE.PRIMARY_WEAPON_IAS,
    name: { ru: "WIAS осн. оружия", en: "Primary Weapon IAS" },
  },
  {
    id: IAS_TABLE_VARIABLE.SECONDARY_WEAPON_IAS,
    name: { ru: "WIAS доп. оружия", en: "Secondary Weapon IAS" },
  },
  {
    id: IAS_TABLE_VARIABLE.BURST_OF_SPEED,
    name: { ru: "Ускорение (BoS)", en: "Burst of Speed" },
  },
  { id: IAS_TABLE_VARIABLE.WEREWOLF, name: { ru: "Оборотень-волк", en: "Werewolf" } },
  { id: IAS_TABLE_VARIABLE.FRENZY, name: { ru: "Бешенство", en: "Frenzy" } },
  { id: IAS_TABLE_VARIABLE.MAUL, name: { ru: "Терзание (Maul)", en: "Maul" } },
];

export const IAS_ITEM_CLASS_LABELS: Record<IasItemClass, LocalizedName> = {
  None: { ru: "Без оружия", en: "Unarmed" },
  Axe: { ru: "Топор", en: "Axe" },
  Dagger: { ru: "Кинжал", en: "Dagger" },
  Polearm: { ru: "Древковое", en: "Polearm" },
  Javelin: { ru: "Дротик", en: "Javelin" },
  Spear: { ru: "Копьё", en: "Spear" },
  Sword: { ru: "Меч", en: "Sword" },
  Mace: { ru: "Булава", en: "Mace" },
  Missile: { ru: "Стрелковое", en: "Missile" },
  Staff: { ru: "Посох / Жезл", en: "Staff / Wand" },
  Orb: { ru: "Сфера", en: "Orb" },
  Claw: { ru: "Коготь", en: "Claw" },
  Throwing: { ru: "Метательное", en: "Throwing" },
};

const skillDef = (
  name: IasSkillName,
  ru: string,
  canDualWield: boolean,
  isDualWieldOnly: boolean,
  isSequence: boolean,
  isRollback: boolean
): IasSkillDefinition => ({
  name,
  label: { ru, en: name },
  canDualWield,
  isDualWieldOnly,
  isSequence,
  isRollback,
});

export const IAS_SKILLS_LIST: readonly IasSkillDefinition[] = [
  // Common
  skillDef("Standard", "Обычная атака", true, false, false, false),
  skillDef("Throw", "Бросок", false, false, false, false),
  skillDef("Kick", "Пинок (бочки)", false, false, false, false),
  // Amazon
  skillDef("Dodge", "Уклонение (Dodge)", false, false, false, false),
  skillDef("Impale", "Пронзание (Impale)", false, false, true, false),
  skillDef("Jab", "Выпад (Jab)", false, false, true, false),
  skillDef("Strafe", "Обстрел (Strafe)", false, false, false, true),
  skillDef("Fend", "Отражение (Fend)", false, false, false, true),
  // Assassin
  skillDef("Tiger Strike", "Удар тигра", false, false, false, false),
  skillDef("Cobra Strike", "Удар кобры", false, false, false, false),
  skillDef("Phoenix Strike", "Удар феникса", false, false, false, false),
  skillDef("Fists of Fire", "Огненные кулаки", true, false, true, false),
  skillDef("Claws of Thunder", "Когти грома", true, false, true, false),
  skillDef("Blades of Ice", "Ледяные клинки", true, false, true, false),
  skillDef("Dragon Claw", "Коготь дракона", true, true, true, false),
  skillDef("Dragon Tail", "Хвост дракона", false, false, false, false),
  skillDef("Dragon Talon", "Пята дракона", false, false, false, true),
  skillDef("Laying Traps", "Установка ловушек", false, false, false, false),
  // Barbarian
  skillDef("Double Swing", "Двойной взмах", true, true, true, false),
  skillDef("Frenzy", "Бешенство (Frenzy)", true, true, true, false),
  skillDef("Taunt", "Насмешка (Taunt)", true, false, false, false),
  skillDef("Double Throw", "Двойной бросок", true, true, true, false),
  skillDef("Whirlwind", "Вихрь (Whirlwind)", true, false, false, false),
  skillDef("Concentrate", "Концентрация", false, false, false, false),
  skillDef("Berserk", "Берсерк", false, false, false, false),
  skillDef("Bash", "Удар (Bash)", false, false, false, false),
  skillDef("Stun", "Оглушение (Stun)", false, false, false, false),
  // Druid
  skillDef("Feral Rage", "Звериная ярость", false, false, false, false),
  skillDef("Hunger", "Голод (Hunger)", false, false, false, false),
  skillDef("Rabies", "Бешенство (Rabies)", false, false, false, false),
  skillDef("Fury", "Неистовство (Fury)", false, false, false, false),
  // Paladin
  skillDef("Zeal", "Рвение (Zeal)", false, false, false, true),
  skillDef("Smite", "Сокрушение (Smite)", false, false, false, false),
  skillDef("Sacrifice", "Жертва (Sacrifice)", false, false, false, false),
  skillDef("Vengeance", "Возмездие (Vengeance)", false, false, false, false),
  skillDef("Conversion", "Обращение (Conversion)", false, false, false, false),
  // Warlock
  skillDef("Cleave", "Рассечение (Cleave)", false, false, true, false),
  skillDef("Mirrored Blades", "Зеркальные клинки", false, false, true, false),
];

export const IAS_SKILL_MAP = new Map<IasSkillName, IasSkillDefinition>(
  IAS_SKILLS_LIST.map((skill) => [skill.name, skill])
);

const C = IAS_CHARACTER;

const frameMap = (
  entries: readonly (readonly [IasCharacterId, IasFrameDataEntry])[]
): ReadonlyMap<IasCharacterId, IasFrameDataEntry> => new Map(entries);

export const IAS_WEAPON_TYPES: Record<IasWeaponTypeId, IasWeaponTypeDefinition> = {
  UNARMED: {
    id: "UNARMED",
    isMelee: true,
    isOneHand: true,
    frameData: frameMap([
      [C.AMAZON, [13, 8]],
      [C.ASSASSIN, [11, 12, 6]],
      [C.BARBARIAN, [12, 6]],
      [C.DRUID, [16, 8]],
      [C.NECROMANCER, [15, 8]],
      [C.PALADIN, [14, 7]],
      [C.SORCERESS, [16, 9]],
      [C.WARLOCK, [16, 9]],
      [C.ROGUE_SCOUT, 15],
      [C.DESERT_MERCENARY, 16],
      [C.BASH_BARBARIAN, 16],
      [C.FRENZY_BARBARIAN, 16],
    ]),
  },
  CLAW: {
    id: "CLAW",
    isMelee: true,
    isOneHand: true,
    frameData: frameMap([[C.ASSASSIN, [11, 12, 6]]]),
  },
  ONE_HANDED_SWINGING: {
    id: "ONE_HANDED_SWINGING",
    isMelee: true,
    isOneHand: true,
    frameData: frameMap([
      [C.AMAZON, [16, 10]],
      [C.ASSASSIN, [15, 7]],
      [C.BARBARIAN, [16, 7]],
      [C.DRUID, [19, 9]],
      [C.NECROMANCER, [19, 9]],
      [C.PALADIN, [15, 7]],
      [C.SORCERESS, [20, 12]],
      [C.WARLOCK, [16, 9]],
      [C.BASH_BARBARIAN, 16],
      [C.FRENZY_BARBARIAN, 16],
    ]),
  },
  ONE_HANDED_THRUSTING: {
    id: "ONE_HANDED_THRUSTING",
    isMelee: true,
    isOneHand: true,
    frameData: frameMap([
      [C.AMAZON, [15, 9]],
      [C.ASSASSIN, [15, 7]],
      [C.BARBARIAN, [16, 7]],
      [C.DRUID, [19, 8]],
      [C.NECROMANCER, [19, 9]],
      [C.PALADIN, [17, 8]],
      [C.SORCERESS, [19, 11]],
      [C.WARLOCK, [16, 8]],
      [C.DESERT_MERCENARY, 16],
    ]),
  },
  TWO_HANDED_SWORD: {
    id: "TWO_HANDED_SWORD",
    isMelee: true,
    isOneHand: false,
    frameData: frameMap([
      [C.AMAZON, [20, 12]],
      [C.ASSASSIN, [23, 11]],
      [C.BARBARIAN, [18, 8]],
      [C.DRUID, [21, 10]],
      [C.NECROMANCER, [23, 11]],
      [C.PALADIN, [18, 19, 8]],
      [C.SORCERESS, [24, 14]],
      [C.WARLOCK, [19, 11]],
      [C.BASH_BARBARIAN, 16],
      [C.FRENZY_BARBARIAN, 16],
    ]),
  },
  TWO_HANDED_THRUSTING: {
    id: "TWO_HANDED_THRUSTING",
    isMelee: true,
    isOneHand: false,
    frameData: frameMap([
      [C.AMAZON, [18, 11]],
      [C.ASSASSIN, [23, 10]],
      [C.BARBARIAN, [19, 9]],
      [C.DRUID, [23, 9]],
      [C.NECROMANCER, [24, 10]],
      [C.PALADIN, [20, 8]],
      [C.SORCERESS, [23, 13]],
      [C.WARLOCK, [21, 23, 11]],
      [C.DESERT_MERCENARY, 16],
    ]),
  },
  TWO_HANDED: {
    id: "TWO_HANDED",
    isMelee: true,
    isOneHand: false,
    frameData: frameMap([
      [C.AMAZON, [20, 12]],
      [C.ASSASSIN, [19, 9]],
      [C.BARBARIAN, [19, 9]],
      [C.DRUID, [17, 9]],
      [C.NECROMANCER, [20, 11]],
      [C.PALADIN, [18, 9]],
      [C.SORCERESS, [18, 11]],
      [C.WARLOCK, [17, 10]],
      [C.DESERT_MERCENARY, 16],
    ]),
  },
  BOW: {
    id: "BOW",
    isMelee: false,
    isOneHand: false,
    frameData: frameMap([
      [C.AMAZON, [14, 6]],
      [C.ASSASSIN, [16, 7]],
      [C.BARBARIAN, [15, 7]],
      [C.DRUID, [16, 8]],
      [C.NECROMANCER, [18, 9]],
      [C.PALADIN, [16, 8]],
      [C.SORCERESS, [17, 9]],
      [C.WARLOCK, [17, 11]],
      [C.ROGUE_SCOUT, 15],
    ]),
  },
  CROSSBOW: {
    id: "CROSSBOW",
    isMelee: false,
    isOneHand: false,
    frameData: frameMap([
      [C.AMAZON, [20, 9]],
      [C.ASSASSIN, [21, 10]],
      [C.BARBARIAN, [20, 10]],
      [C.DRUID, [20, 10]],
      [C.NECROMANCER, [20, 11]],
      [C.PALADIN, [20, 10]],
      [C.SORCERESS, [20, 11]],
      [C.WARLOCK, [18, 10]],
    ]),
  },
  THROWING: {
    id: "THROWING",
    isMelee: true,
    isOneHand: true,
    frameData: frameMap([
      [C.AMAZON, 16],
      [C.ASSASSIN, 16],
      [C.BARBARIAN, 16],
      [C.DRUID, 18],
      [C.NECROMANCER, 20],
      [C.PALADIN, 16],
      [C.SORCERESS, 20],
      [C.WARLOCK, [20, 10]],
    ]),
  },
};

const w = (
  name: string,
  wsm: number,
  type: IasWeaponTypeId,
  itemClass: IasItemClass,
  maxSockets: number
): IasWeapon => ({ name, wsm, type, itemClass, maxSockets });

export const IAS_WEAPONS: readonly IasWeapon[] = [
  w("None", 0, "UNARMED", "None", 0),
  w("Ancient Axe", 10, "TWO_HANDED", "Axe", 6),
  w("Ancient Sword", 0, "ONE_HANDED_SWINGING", "Sword", 3),
  w("Arbalest", -10, "CROSSBOW", "Missile", 3),
  w("Archon Staff", 10, "TWO_HANDED", "Staff", 6),
  w("Ashwood Bow", 0, "BOW", "Missile", 5),
  w("Ataghan", -20, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Axe", 10, "ONE_HANDED_SWINGING", "Axe", 4),
  w("Balanced Axe", -10, "ONE_HANDED_SWINGING", "Throwing", 0),
  w("Balanced Knife", -20, "ONE_HANDED_THRUSTING", "Throwing", 0),
  w("Ballista", 10, "CROSSBOW", "Missile", 6),
  w("Balrog Blade", 0, "TWO_HANDED_SWORD", "Sword", 4),
  w("Balrog Spear", 10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Barbed Club", 0, "ONE_HANDED_SWINGING", "Mace", 3),
  w("Bardiche", 10, "TWO_HANDED", "Polearm", 3),
  w("Bastard Sword", 10, "TWO_HANDED_SWORD", "Sword", 4),
  w("Battle Axe", 10, "TWO_HANDED", "Axe", 5),
  w("Battle Cestus", -10, "CLAW", "Claw", 2),
  w("Battle Dart", 0, "ONE_HANDED_THRUSTING", "Throwing", 0),
  w("Battle Hammer", 20, "ONE_HANDED_SWINGING", "Mace", 4),
  w("Battle Scythe", -10, "TWO_HANDED", "Polearm", 5),
  w("Battle Staff", 0, "TWO_HANDED", "Staff", 4),
  w("Battle Sword", 0, "ONE_HANDED_SWINGING", "Sword", 4),
  w("Bearded Axe", 0, "TWO_HANDED", "Axe", 5),
  w("Bec-de-Corbin", 0, "TWO_HANDED", "Polearm", 6),
  w("Berserker Axe", 0, "ONE_HANDED_SWINGING", "Axe", 6),
  w("Bill", 0, "TWO_HANDED", "Polearm", 4),
  w("Blade Bow", -10, "BOW", "Missile", 4),
  w("Blade Talons", -20, "CLAW", "Claw", 3),
  w("Blade", -10, "ONE_HANDED_THRUSTING", "Dagger", 2),
  w("Bone Knife", -20, "ONE_HANDED_THRUSTING", "Dagger", 1),
  w("Bone Wand", -20, "ONE_HANDED_SWINGING", "Staff", 2),
  w("Brandistock", -20, "TWO_HANDED_THRUSTING", "Spear", 5),
  w("Broad Axe", 0, "TWO_HANDED", "Axe", 5),
  w("Broad Sword", 0, "ONE_HANDED_SWINGING", "Sword", 4),
  w("Burnt Wand", 0, "ONE_HANDED_SWINGING", "Staff", 1),
  w("Caduceus", -10, "ONE_HANDED_SWINGING", "Mace", 5),
  w("Cedar Bow", 0, "BOW", "Missile", 5),
  w("Cedar Staff", 10, "TWO_HANDED", "Staff", 4),
  w("Ceremonial Bow", 10, "BOW", "Missile", 5),
  w("Ceremonial Javelin", -10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Ceremonial Pike", 20, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Ceremonial Spear", 0, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Cestus", 0, "CLAW", "Claw", 2),
  w("Champion Axe", -10, "TWO_HANDED", "Axe", 6),
  w("Champion Sword", -10, "TWO_HANDED_SWORD", "Sword", 4),
  w("Chu-Ko-Nu", -60, "CROSSBOW", "Missile", 5),
  w("Cinquedeas", -20, "ONE_HANDED_THRUSTING", "Dagger", 3),
  w("Clasped Orb", 0, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Claws", -10, "CLAW", "Claw", 3),
  w("Claymore", 10, "TWO_HANDED_SWORD", "Sword", 4),
  w("Cleaver", 10, "ONE_HANDED_SWINGING", "Axe", 4),
  w("Cloudy Sphere", 0, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Club", -10, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Colossus Blade", 5, "TWO_HANDED_SWORD", "Sword", 6),
  w("Colossus Crossbow", 10, "CROSSBOW", "Missile", 6),
  w("Colossus Sword", 10, "TWO_HANDED_SWORD", "Sword", 5),
  w("Colossus Voulge", 10, "TWO_HANDED", "Polearm", 4),
  w("Composite Bow", -10, "BOW", "Missile", 4),
  w("Conquest Sword", 0, "ONE_HANDED_SWINGING", "Sword", 4),
  w("Crossbow", 0, "CROSSBOW", "Missile", 4),
  w("Crowbill", -10, "ONE_HANDED_SWINGING", "Axe", 6),
  w("Crusader Bow", 10, "BOW", "Missile", 6),
  w("Cryptic Axe", 10, "TWO_HANDED", "Polearm", 5),
  w("Cryptic Sword", -10, "ONE_HANDED_SWINGING", "Sword", 4),
  w("Crystal Sword", 0, "ONE_HANDED_SWINGING", "Sword", 6),
  w("Crystalline Globe", -10, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Cudgel", -10, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Cutlass", -30, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Dacian Falx", 10, "TWO_HANDED_SWORD", "Sword", 4),
  w("Dagger", -20, "ONE_HANDED_THRUSTING", "Dagger", 1),
  w("Decapitator", 10, "TWO_HANDED", "Axe", 5),
  w("Demon Crossbow", -60, "CROSSBOW", "Missile", 5),
  w("Demon Heart", 0, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Devil Star", 10, "ONE_HANDED_SWINGING", "Mace", 3),
  w("Diamond Bow", 0, "BOW", "Missile", 5),
  w("Dimensional Blade", 0, "ONE_HANDED_SWINGING", "Sword", 6),
  w("Dimensional Shard", 10, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Dirk", 0, "ONE_HANDED_THRUSTING", "Dagger", 1),
  w("Divine Scepter", -10, "ONE_HANDED_SWINGING", "Mace", 5),
  w("Double Axe", 10, "ONE_HANDED_SWINGING", "Axe", 5),
  w("Double Bow", -10, "BOW", "Missile", 4),
  w("Eagle Orb", -10, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Edge Bow", 5, "BOW", "Missile", 3),
  w("Elder Staff", 0, "TWO_HANDED", "Staff", 4),
  w("Eldritch Orb", -10, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Elegant Blade", -10, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Espandon", 0, "TWO_HANDED_SWORD", "Sword", 3),
  w("Ettin Axe", 10, "ONE_HANDED_SWINGING", "Axe", 5),
  w("Executioner Sword", 10, "TWO_HANDED_SWORD", "Sword", 6),
  w("Falcata", 0, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Falchion", 20, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Fanged Knife", -20, "ONE_HANDED_THRUSTING", "Dagger", 3),
  w("Fascia", 10, "CLAW", "Claw", 2),
  w("Feral Axe", -15, "TWO_HANDED", "Axe", 4),
  w("Feral Claws", -20, "CLAW", "Claw", 3),
  w("Flail", -10, "ONE_HANDED_SWINGING", "Mace", 5),
  w("Flamberge", -10, "TWO_HANDED_SWORD", "Sword", 5),
  w("Flanged Mace", 0, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Flying Axe", 10, "ONE_HANDED_SWINGING", "Throwing", 0),
  w("Flying Knife", 0, "ONE_HANDED_THRUSTING", "Throwing", 0),
  w("Francisca", 10, "ONE_HANDED_SWINGING", "Throwing", 0),
  w("Fuscina", 0, "TWO_HANDED_THRUSTING", "Spear", 4),
  w("Ghost Glaive", 20, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Ghost Spear", 0, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Ghost Wand", 10, "ONE_HANDED_SWINGING", "Staff", 2),
  w("Giant Axe", 10, "TWO_HANDED", "Axe", 6),
  w("Giant Sword", 0, "TWO_HANDED_SWORD", "Sword", 4),
  w("Giant Thresher", -10, "TWO_HANDED", "Polearm", 6),
  w("Gladius", 0, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Glaive", 20, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Glorious Axe", 10, "TWO_HANDED", "Axe", 6),
  w("Glowing Orb", -10, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Gnarled Staff", 10, "TWO_HANDED", "Staff", 4),
  w("Gorgon Crossbow", 0, "CROSSBOW", "Missile", 4),
  w("Gothic Axe", -10, "TWO_HANDED", "Axe", 6),
  w("Gothic Bow", 10, "BOW", "Missile", 6),
  w("Gothic Staff", 0, "TWO_HANDED", "Staff", 4),
  w("Gothic Sword", 10, "TWO_HANDED_SWORD", "Sword", 4),
  w("Grand Matron Bow", 10, "BOW", "Missile", 5),
  w("Grand Scepter", 10, "ONE_HANDED_SWINGING", "Mace", 3),
  w("Grave Wand", 0, "ONE_HANDED_SWINGING", "Staff", 2),
  w("Great Axe", -10, "TWO_HANDED", "Axe", 6),
  w("Great Bow", -10, "BOW", "Missile", 4),
  w("Great Maul", 20, "TWO_HANDED", "Mace", 6),
  w("Great Pilum", 0, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Great Poleaxe", 0, "TWO_HANDED", "Polearm", 6),
  w("Great Sword", 10, "TWO_HANDED_SWORD", "Sword", 6),
  w("Greater Claws", -20, "CLAW", "Claw", 3),
  w("Greater Talons", -30, "CLAW", "Claw", 3),
  w("Grim Scythe", -10, "TWO_HANDED", "Polearm", 6),
  w("Grim Wand", 0, "ONE_HANDED_SWINGING", "Staff", 2),
  w("Halberd", 0, "TWO_HANDED", "Polearm", 6),
  w("Hand Axe", 0, "ONE_HANDED_SWINGING", "Axe", 2),
  w("Hand Scythe", -10, "CLAW", "Claw", 2),
  w("Harpoon", -10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Hatchet Hands", 10, "CLAW", "Claw", 2),
  w("Hatchet", 0, "ONE_HANDED_SWINGING", "Axe", 2),
  w("Heavenly Stone", -10, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Heavy Crossbow", 10, "CROSSBOW", "Missile", 6),
  w("Highland Blade", -5, "TWO_HANDED_SWORD", "Sword", 4),
  w("Holy Water Sprinkler", 10, "ONE_HANDED_SWINGING", "Mace", 3),
  w("Hunter's Bow", -10, "BOW", "Missile", 4),
  w("Hurlbat", -10, "ONE_HANDED_SWINGING", "Throwing", 0),
  w("Hydra Bow", 10, "BOW", "Missile", 6),
  w("Hydra Edge", 10, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Hyperion Javelin", -10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Hyperion Spear", -10, "TWO_HANDED_THRUSTING", "Spear", 3),
  w("Jagged Star", 10, "ONE_HANDED_SWINGING", "Mace", 3),
  w("Jared's Stone", 10, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Javelin", -10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Jo Staff", -10, "TWO_HANDED", "Staff", 2),
  w("Katar", -10, "CLAW", "Claw", 2),
  w("Knout", -10, "ONE_HANDED_SWINGING", "Mace", 5),
  w("Kris", -20, "ONE_HANDED_THRUSTING", "Dagger", 3),
  w("Lance", 20, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Large Axe", -10, "TWO_HANDED", "Axe", 4),
  w("Large Siege Bow", 10, "BOW", "Missile", 6),
  w("Legend Spike", -10, "ONE_HANDED_THRUSTING", "Dagger", 2),
  w("Legend Sword", -15, "TWO_HANDED_SWORD", "Sword", 3),
  w("Legendary Mallet", 20, "ONE_HANDED_SWINGING", "Mace", 4),
  w("Lich Wand", -20, "ONE_HANDED_SWINGING", "Staff", 2),
  w("Light Crossbow", -10, "CROSSBOW", "Missile", 3),
  w("Lochaber Axe", 10, "TWO_HANDED", "Polearm", 3),
  w("Long Battle Bow", 10, "BOW", "Missile", 6),
  w("Long Bow", 0, "BOW", "Missile", 5),
  w("Long Staff", 0, "TWO_HANDED", "Staff", 3),
  w("Long Sword", -10, "ONE_HANDED_SWINGING", "Sword", 4),
  w("Long War Bow", 10, "BOW", "Missile", 6),
  w("Mace", 0, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Maiden Javelin", -10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Maiden Pike", 10, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Maiden Spear", 0, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Mancatcher", -20, "TWO_HANDED_THRUSTING", "Spear", 5),
  w("Martel de Fer", 20, "TWO_HANDED", "Mace", 6),
  w("Matriarchal Bow", -10, "BOW", "Missile", 5),
  w("Matriarchal Javelin", -10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Matriarchal Pike", 20, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Matriarchal Spear", 0, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Maul", 10, "TWO_HANDED", "Mace", 6),
  w("Mighty Scepter", 0, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Military Axe", -10, "TWO_HANDED", "Axe", 4),
  w("Military Pick", -10, "ONE_HANDED_SWINGING", "Axe", 6),
  w("Mithril Point", 0, "ONE_HANDED_THRUSTING", "Dagger", 1),
  w("Morning Star", 10, "ONE_HANDED_SWINGING", "Mace", 3),
  w("Mythical Sword", 0, "ONE_HANDED_SWINGING", "Sword", 3),
  w("Naga", 0, "ONE_HANDED_SWINGING", "Axe", 6),
  w("Ogre Axe", 0, "TWO_HANDED", "Polearm", 3),
  w("Ogre Maul", 10, "TWO_HANDED", "Mace", 6),
  w("Partizan", 10, "TWO_HANDED", "Polearm", 5),
  w("Pellet Bow", -10, "CROSSBOW", "Missile", 3),
  w("Petrified Wand", 10, "ONE_HANDED_SWINGING", "Staff", 2),
  w("Phase Blade", -30, "ONE_HANDED_SWINGING", "Sword", 6),
  w("Pike", 20, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Pilum", 0, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Poignard", -20, "ONE_HANDED_THRUSTING", "Dagger", 1),
  w("Poleaxe", 10, "TWO_HANDED", "Polearm", 5),
  w("Polished Wand", 0, "ONE_HANDED_SWINGING", "Staff", 2),
  w("Quarterstaff", 0, "TWO_HANDED", "Staff", 3),
  w("Quhab", 0, "CLAW", "Claw", 3),
  w("Razor Bow", -10, "BOW", "Missile", 4),
  w("Reflex Bow", 10, "BOW", "Missile", 5),
  w("Reinforced Mace", 0, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Repeating Crossbow", -40, "CROSSBOW", "Missile", 5),
  w("Rondel", 0, "ONE_HANDED_THRUSTING", "Dagger", 1),
  w("Rune Bow", 0, "BOW", "Missile", 5),
  w("Rune Scepter", 0, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Rune Staff", 20, "TWO_HANDED", "Staff", 6),
  w("Rune Sword", -10, "ONE_HANDED_SWINGING", "Sword", 4),
  w("Runic Talons", -30, "CLAW", "Claw", 3),
  w("Sabre", -10, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Sacred Globe", -10, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Scepter", 0, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Scimitar", -20, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Scissors Katar", -10, "CLAW", "Claw", 3),
  w("Scissors Quhab", 0, "CLAW", "Claw", 3),
  w("Scissors Suwayyah", 0, "CLAW", "Claw", 3),
  w("Scourge", -10, "ONE_HANDED_SWINGING", "Mace", 5),
  w("Scythe", -10, "TWO_HANDED", "Polearm", 5),
  w("Seraph Rod", 10, "ONE_HANDED_SWINGING", "Mace", 3),
  w("Shadow Bow", 0, "BOW", "Missile", 5),
  w("Shamshir", -10, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Shillelagh", 0, "TWO_HANDED", "Staff", 4),
  w("Short Battle Bow", 0, "BOW", "Missile", 5),
  w("Short Bow", 5, "BOW", "Missile", 3),
  w("Short Siege Bow", 0, "BOW", "Missile", 5),
  w("Short Spear", 10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Short Staff", -10, "TWO_HANDED", "Staff", 2),
  w("Short Sword", 0, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Short War Bow", 0, "BOW", "Missile", 5),
  w("Siege Crossbow", 0, "CROSSBOW", "Missile", 4),
  w("Silver-edged Axe", 0, "TWO_HANDED", "Axe", 5),
  w("Simbilan", 10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Small Crescent", 10, "ONE_HANDED_SWINGING", "Axe", 4),
  w("Smoked Sphere", 0, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Sparkling Ball", 0, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Spear", -10, "TWO_HANDED_THRUSTING", "Spear", 3),
  w("Spetum", 0, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Spiculum", 20, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Spider Bow", 5, "BOW", "Missile", 3),
  w("Spiked Club", 0, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Stag Bow", 0, "BOW", "Missile", 5),
  w("Stalagmite", 10, "TWO_HANDED", "Staff", 3),
  w("Stiletto", -10, "ONE_HANDED_THRUSTING", "Dagger", 2),
  w("Stygian Pike", 0, "TWO_HANDED_THRUSTING", "Spear", 4),
  w("Stygian Pilum", 0, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Suwayyah", 0, "CLAW", "Claw", 3),
  w("Swirling Crystal", 10, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Tabar", 10, "TWO_HANDED", "Axe", 5),
  w("Thresher", -10, "TWO_HANDED", "Polearm", 5),
  w("Throwing Axe", 10, "ONE_HANDED_SWINGING", "Throwing", 0),
  w("Throwing Knife", 0, "ONE_HANDED_THRUSTING", "Throwing", 0),
  w("Throwing Spear", -10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Thunder Maul", 20, "TWO_HANDED", "Mace", 6),
  w("Tomahawk", 0, "ONE_HANDED_SWINGING", "Axe", 2),
  w("Tomb Wand", -20, "ONE_HANDED_SWINGING", "Staff", 2),
  w("Trident", 0, "TWO_HANDED_THRUSTING", "Spear", 4),
  w("Truncheon", -10, "ONE_HANDED_SWINGING", "Mace", 2),
  w("Tulwar", 20, "ONE_HANDED_SWINGING", "Sword", 2),
  w("Tusk Sword", 0, "TWO_HANDED_SWORD", "Sword", 4),
  w("Twin Axe", 10, "ONE_HANDED_SWINGING", "Axe", 5),
  w("Two-Handed Sword", 0, "TWO_HANDED_SWORD", "Sword", 3),
  w("Tyrant Club", 0, "ONE_HANDED_SWINGING", "Mace", 3),
  w("Unearthed Wand", 0, "ONE_HANDED_SWINGING", "Staff", 2),
  w("Vortex Orb", 0, "ONE_HANDED_SWINGING", "Orb", 3),
  w("Voulge", 0, "TWO_HANDED", "Polearm", 4),
  w("Walking Stick", -10, "TWO_HANDED", "Staff", 2),
  w("Wand", 0, "ONE_HANDED_SWINGING", "Staff", 1),
  w("War Axe", 0, "ONE_HANDED_SWINGING", "Axe", 6),
  w("War Club", 10, "TWO_HANDED", "Mace", 6),
  w("War Dart", -20, "ONE_HANDED_THRUSTING", "Throwing", 0),
  w("War Fist", 10, "CLAW", "Claw", 2),
  w("War Fork", -20, "TWO_HANDED_THRUSTING", "Spear", 5),
  w("War Hammer", 20, "ONE_HANDED_SWINGING", "Mace", 4),
  w("War Javelin", -10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("War Pike", 20, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("War Scepter", -10, "ONE_HANDED_SWINGING", "Mace", 5),
  w("War Scythe", -10, "TWO_HANDED", "Polearm", 6),
  w("War Spear", -10, "TWO_HANDED_THRUSTING", "Spear", 3),
  w("War Spike", -10, "ONE_HANDED_SWINGING", "Axe", 6),
  w("War Staff", 20, "TWO_HANDED", "Staff", 6),
  w("War Sword", 0, "ONE_HANDED_SWINGING", "Sword", 3),
  w("Ward Bow", 0, "BOW", "Missile", 5),
  w("Winged Axe", -10, "ONE_HANDED_SWINGING", "Throwing", 0),
  w("Winged Harpoon", -10, "ONE_HANDED_THRUSTING", "Javelin", 0),
  w("Winged Knife", -20, "ONE_HANDED_THRUSTING", "Throwing", 0),
  w("Wrist Blade", 0, "CLAW", "Claw", 2),
  w("Wrist Spike", -10, "CLAW", "Claw", 2),
  w("Wrist Sword", -10, "CLAW", "Claw", 3),
  w("Yari", 0, "TWO_HANDED_THRUSTING", "Spear", 6),
  w("Yew Wand", 10, "ONE_HANDED_SWINGING", "Staff", 1),
  w("Zweihander", -10, "TWO_HANDED_SWORD", "Sword", 5),
];

export const IAS_WEAPON_MAP = new Map<string, IasWeapon>(
  IAS_WEAPONS.map((weapon) => [weapon.name, weapon])
);

export const AMAZON_ONLY_WEAPONS = new Set<string>([
  "Stag Bow",
  "Reflex Bow",
  "Ashwood Bow",
  "Ceremonial Bow",
  "Matriarchal Bow",
  "Grand Matron Bow",
  "Maiden Javelin",
  "Ceremonial Javelin",
  "Matriarchal Javelin",
  "Maiden Spear",
  "Maiden Pike",
  "Ceremonial Spear",
  "Ceremonial Pike",
  "Matriarchal Spear",
  "Matriarchal Pike",
]);

function skillCalcLinear(
  par1: number,
  par2: number,
  min: number,
  max: number,
  lvl: number
): number {
  let value = par1 + (lvl - 1) * par2;
  if (value < min) value = min;
  else if (max !== -1 && value > max) value = max;
  return value;
}

function skillCalcDiminishing(
  par1: number,
  par2: number,
  min: number,
  max: number,
  lvl: number
): number {
  // Matches Warren1001 v1.2.2+ exact D2R rounding order.
  let value =
    par1 + Math.trunc(((par2 - par1) * Math.trunc((110 * lvl) / (lvl + 6))) / 100);
  if (value < min) value = min;
  else if (max !== -1 && value > max) value = max;
  return value;
}

function maulCalc(lvl: number): number {
  return lvl === 0 ? 0 : 3 * (Math.trunc(lvl / 2) + 3);
}

export interface AttackSpeedSkillCalc {
  readonly tableVariable: IasTableVariableId | null;
  readonly max: number;
  getEiasFromLevel(level: number): number;
  getLevelFromEias(eias: number): number;
}

function createAttackSpeedSkill(
  calcFn: (level: number) => number,
  tableVariable: IasTableVariableId | null
): AttackSpeedSkillCalc {
  const getEiasFromLevel = (level: number): number => {
    const safe = Math.max(0, Math.min(IAS_LIMITS.MAX_SKILL_LEVEL, Math.trunc(level)));
    if (safe === 0) return 0;
    return calcFn(safe);
  };
  const max = getEiasFromLevel(IAS_LIMITS.MAX_SKILL_LEVEL);
  const reverse = new Map<number, number>();
  for (let level = IAS_LIMITS.MAX_SKILL_LEVEL; level >= 0; level--) {
    reverse.set(getEiasFromLevel(level), level);
  }
  const getLevelFromEias = (eias: number): number => {
    let lastLevel: number = IAS_LIMITS.MAX_SKILL_LEVEL;
    for (const [levelEias, level] of reverse) {
      if (eias > levelEias) return lastLevel;
      lastLevel = level;
    }
    return 0;
  };
  return { tableVariable, max, getEiasFromLevel, getLevelFromEias };
}

export const IAS_SPEED_SKILLS = {
  FANATICISM: createAttackSpeedSkill(
    (lvl) => skillCalcDiminishing(10, 40, 0, -1, lvl),
    IAS_TABLE_VARIABLE.FANATICISM
  ),
  BURST_OF_SPEED: createAttackSpeedSkill(
    (lvl) => skillCalcDiminishing(15, 60, 0, -1, lvl),
    IAS_TABLE_VARIABLE.BURST_OF_SPEED
  ),
  WEREWOLF: createAttackSpeedSkill(
    (lvl) => skillCalcDiminishing(10, 80, 0, -1, lvl),
    IAS_TABLE_VARIABLE.WEREWOLF
  ),
  MAUL: createAttackSpeedSkill(maulCalc, IAS_TABLE_VARIABLE.MAUL),
  FRENZY: createAttackSpeedSkill(
    (lvl) => skillCalcDiminishing(0, 50, 0, -1, lvl),
    IAS_TABLE_VARIABLE.FRENZY
  ),
  HOLY_FREEZE: createAttackSpeedSkill(
    (lvl) => skillCalcDiminishing(25, 60, 0, 50, lvl),
    null
  ),
  PURGE: createAttackSpeedSkill((lvl) => skillCalcLinear(10, 1, 0, 30, lvl), null),
  CLEAVE: createAttackSpeedSkill((lvl) => skillCalcDiminishing(10, 30, 0, -1, lvl), null),
  MIRRORED_BLADES: createAttackSpeedSkill(
    (lvl) => skillCalcDiminishing(10, 30, 0, -1, lvl),
    null
  ),
} as const;

export function getTableVariableSkillCalc(
  variable: IasTableVariableId
): AttackSpeedSkillCalc | null {
  switch (variable) {
    case IAS_TABLE_VARIABLE.FANATICISM:
      return IAS_SPEED_SKILLS.FANATICISM;
    case IAS_TABLE_VARIABLE.BURST_OF_SPEED:
      return IAS_SPEED_SKILLS.BURST_OF_SPEED;
    case IAS_TABLE_VARIABLE.WEREWOLF:
      return IAS_SPEED_SKILLS.WEREWOLF;
    case IAS_TABLE_VARIABLE.MAUL:
      return IAS_SPEED_SKILLS.MAUL;
    case IAS_TABLE_VARIABLE.FRENZY:
      return IAS_SPEED_SKILLS.FRENZY;
    default:
      return null;
  }
}
