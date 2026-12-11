import { GameSaveError, MissingCraftSuffixError } from "./planner-game-save-error";

interface ImportContext {
  path?: string;
  itemName?: string;
  value?: unknown;
  min?: number;
  max?: number;
}
export interface ImportIssue {
  code: string;
  path?: string;
  itemName?: string;
  actual?: string;
  min?: number;
  max?: number;
}
export class BuildValidationError extends Error {
  constructor(
    code: string,
    public context: ImportContext = {}
  ) {
    super(code);
  }
}
export function withImportContext<T>(context: ImportContext, read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof MissingCraftSuffixError) throw error;
    const issue =
      error instanceof BuildValidationError
        ? error
        : new BuildValidationError(error instanceof Error ? error.message : "unknown");
    issue.context = {
      ...issue.context,
      path: [context.path, issue.context.path].filter(Boolean).join(".") || undefined,
      itemName: issue.context.itemName || context.itemName,
    };
    throw issue;
  }
}
const reasons: Record<string, [string, string]> = {
  "unknown socket insert": ["Неизвестная вставка", "Unknown socket insert"],
  "socket contents": [
    "Вставки не соответствуют числу сокетов или типу предмета.",
    "Socket contents do not match the socket count or item type.",
  ],
  "base code": ["Неизвестная база предмета", "Unknown item base"],
  quality: ["Недопустимое качество предмета", "Invalid item quality"],
  "base kind": ["Недопустимый тип предмета", "Invalid item type"],
  "catalog id": ["Недопустимый идентификатор предмета", "Invalid item catalog ID"],
  "version/class": [
    "Не поддерживается версия JSON или класс персонажа.",
    "Unsupported JSON version or character class.",
  ],
  "attribute budget": [
    "Распределено больше очков характеристик, чем доступно.",
    "Allocated stat points exceed the available budget.",
  ],
  "skill budget/prerequisites": [
    "Превышен лимит очков навыков или не изучены необходимые проходные навыки.",
    "Skill points exceed the budget or required prerequisite skills are missing.",
  ],
  skill: ["Неизвестный навык для этого класса.", "Unknown skill for this class."],
  affixes: [
    "Недопустимые аффиксы: проверьте их типы, количество и совместимость с базой.",
    "Invalid affixes: check their types, count and compatibility with the base.",
  ],
  "affix sockets": [
    "Число сокетов не соответствует базе или аффиксам предмета.",
    "Socket count does not match the item base or affixes.",
  ],
  "runeword runes": [
    "Недопустимая последовательность рун для рунного слова.",
    "Invalid rune sequence for the runeword.",
  ],
  "socket roll range": [
    "Свойство вставки выходит за допустимый диапазон.",
    "A socket insert property is outside its allowed range.",
  ],
  "socket rolls": ["Недопустимые свойства вставок.", "Invalid socket insert properties."],
  "socket icons": ["Недопустимые изображения вставок.", "Invalid socket insert images."],
  "socket icon range": [
    "Номер изображения вставки недопустим.",
    "Socket insert image index is invalid.",
  ],
  "charm placement": [
    "Предмет не помещается в инвентаре, пересекается с другим или имеет неверный размер.",
    "An inventory item is out of bounds, overlaps another item or has an invalid size.",
  ],
  stash: ["Некорректный список предметов в стэше.", "Invalid stash item list."],
  charms: ["Некорректный список предметов инвентаря.", "Invalid inventory item list."],
  mercenary: ["Неизвестный тип наёмника.", "Unknown mercenary type."],
  "Invalid crafting recipe or base": [
    "Крафтовый рецепт не поддерживается или не подходит к базе.",
    "The crafting recipe is unsupported or incompatible with the base.",
  ],
  size: [
    "Файл или ссылка превышает допустимый размер.",
    "The file or link exceeds the size limit.",
  ],
  syntax: [
    "Некорректный JSON. Проверьте синтаксис файла или экспортируйте сборку заново.",
    "Invalid JSON. Check the file syntax or export the build again.",
  ],
  object: [
    "Ожидался объект с данными сборки или предмета.",
    "Expected a build or item data object.",
  ],
  string: [
    "Текстовое поле отсутствует или слишком длинное.",
    "A text field is missing or too long.",
  ],
  "native:unsupportedVersion": [
    "Версия .d2s не поддерживается",
    "Unsupported .d2s version",
  ],
  "native:validation": [
    "Не удалось прочитать структуру .d2s",
    "Could not read the .d2s structure",
  ],
  "native:property": [
    "Не поддерживаются свойства предмета",
    "Unsupported item properties",
  ],
  "native:base": [
    "Не удалось определить базу предмета",
    "Could not identify the item base",
  ],
  "native:load": [
    "Не удалось загрузить игровые таблицы. Повторите импорт после обновления страницы.",
    "Could not load game data. Reload the page and try importing again.",
  ],
};
const shortText = (value: string) =>
  Array.from(value, (char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127 ? " " : char;
  })
    .join("")
    .slice(0, 240);
const actualValue = (value: unknown) =>
  value === undefined
    ? "undefined"
    : value === null || ["number", "boolean", "string"].includes(typeof value)
      ? shortText(String(value))
      : Array.isArray(value)
        ? "array"
        : "object";

export function describeImportError(error: unknown): ImportIssue {
  if (error instanceof MissingCraftSuffixError)
    return { code: "missingCraftSuffix", actual: shortText(error.detail) };
  if (error instanceof BuildValidationError) {
    const { path, itemName, value, min, max } = error.context;
    return {
      code: error.message.startsWith("Invalid rune sequence for ")
        ? "runeword runes"
        : error.message,
      path,
      itemName: itemName ? shortText(itemName) : undefined,
      ...("value" in error.context ? { actual: actualValue(value) } : {}),
      min,
      max,
    };
  }
  if (error instanceof GameSaveError)
    return {
      code: "native:" + error.code,
      actual: error.detail ? shortText(error.detail) : undefined,
    };
  if (error instanceof SyntaxError) return { code: "syntax" };
  return {
    code: error instanceof Error && reasons[error.message] ? error.message : "unknown",
  };
}
const slots: Record<string, [string, string]> = {
  head: ["шлем", "helm"],
  amulet: ["амулет", "amulet"],
  armor: ["броня", "armor"],
  mainHand: ["основное оружие", "main hand"],
  offHand: ["вторая рука", "off hand"],
  swapMain: ["основное оружие на смене", "swap main hand"],
  swapOff: ["вторая рука на смене", "swap off hand"],
  gloves: ["перчатки", "gloves"],
  belt: ["пояс", "belt"],
  boots: ["ботинки", "boots"],
  ring1: ["первое кольцо", "first ring"],
  ring2: ["второе кольцо", "second ring"],
};
export function formatImportIssue(issue: ImportIssue, lang: "ru" | "en") {
  const index = lang === "ru" ? 0 : 1;
  const text = (ru: string, en: string) => (index === 0 ? ru : en);
  let location = "";
  const equipment = issue.path?.match(/^(mercenary\.)?equipment\.([a-zA-Z]+)/);
  const grid = issue.path?.match(/^(stash|charms)\[(\d+)\]/);
  if (equipment)
    location =
      (equipment[1]
        ? text("наёмник: ", "mercenary: ")
        : text("экипировка: ", "equipment: ")) +
      (slots[equipment[2]]?.[index] ?? equipment[2]);
  else if (grid)
    location =
      (grid[1] === "stash"
        ? text("стэш, предмет ", "stash, item ")
        : text("инвентарь, предмет ", "inventory, item ")) +
      (Number(grid[2]) + 1);
  const socket = issue.path?.match(/socketedItems\[(\d+)\]$/);
  if (socket) location += text(", сокет ", ", socket ") + (Number(socket[1]) + 1);
  const subject = [issue.itemName ? `«${issue.itemName}»` : "", location]
    .filter(Boolean)
    .join(" — ");
  let reason =
    reasons[issue.code]?.[index] ??
    text(
      "Непредвиденная ошибка чтения. Передайте исходный файл разработчику планнера.",
      "Unexpected read error. Send the original file to the planner developer."
    );
  if (issue.code === "number")
    reason = text(
      `Ожидается целое число от ${issue.min} до ${issue.max}.`,
      `Expected an integer from ${issue.min} to ${issue.max}.`
    );
  if (issue.code === "missingCraftSuffix")
    reason = text(
      "У крафтового Greater Caster Ring/Amulet отсутствует обязательный суффикс of the Apprentice.",
      "The crafted Greater Caster Ring/Amulet is missing the required of the Apprentice suffix."
    );
  if (issue.actual !== undefined)
    reason += /[.!?]$/.test(reason)
      ? text(` Значение: «${issue.actual}».`, ` Value: “${issue.actual}”.`)
      : text(`: «${issue.actual}».`, `: “${issue.actual}”.`);
  if (!/[.!?]$/.test(reason)) reason += ".";
  return (
    text("Не удалось загрузить сборку. ", "Cannot load build. ") +
    (subject ? subject + ". " : "") +
    reason +
    (issue.path ? text(` Поле: ${issue.path}.`, ` Field: ${issue.path}.`) : "")
  );
}
