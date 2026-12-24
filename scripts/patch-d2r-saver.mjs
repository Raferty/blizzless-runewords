import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

// d2r-saver 0.2.0 omits the quest-item difficulty field before the socket count.
// Keep the dependency pinned and verify the complete upstream file before patching.
const file = new URL(
  "../node_modules/d2r-saver/dist/formats/item-parser.js",
  import.meta.url
);
const original = "e7ad29f319e4aa18169ab60dc88068d7c5ce7dcb96a11e00f9371d8cec9c4393";
const before =
  "        const base = (gd.items[baseId] || {});\n        let socketedItemsCount = 0;";
const after =
  "        const base = (gd.items[baseId] || {});\n        // Planner: quest difficulty precedes the one-bit socket count.\n        const questItem = base.questdiffcheck && isSubType(gd, base.type, 'ques');\n        if (questItem) reader.skipbits(gd.itemStatCost.questitemdifficulty.savebits);\n        let socketedItemsCount = 0;";
const countBefore =
  "            socketedItemsCount = reader.bits(3);\n            const types = itemGetTypes(gd, baseId);";
const countAfter =
  "            socketedItemsCount = reader.bits(questItem ? 1 : 3);\n            const types = itemGetTypes(gd, baseId);";
const registerBefore =
  "        else if ((gd.items[item.base] && itemTypeTreeFilter(gd.items[item.base].type)) ||";
const legacyRegisterAfter =
  "        else if ((gd.items[item.base] && (itemTypeTreeFilter(gd.items[item.base].type) || questItem)) ||";
const questRegisterAfter =
  "        else if ((gd.items[item.base] && (itemTypeTreeFilter(gd.items[item.base].type) || isSubType(gd, gd.items[item.base].type, 'ques'))) ||";
const registerAfter = questRegisterAfter.replace(
  "itemTypeTreeFilter(",
  "base.type === 'elix' || itemTypeTreeFilter("
);
// Keep separate records for preset stacks with different quantities. Cube and
// belt records must also include the complete bytes of any socketed children.
const locationBefore = "        // ── Validate / store / emit";
const locationAfter =
  `        if (((location === 0 || location === 4) && storage === 4) || location === 2 ||
            (location !== 6 && base.stackable && presetItemIds.has(item.base))) {
            item.binaryOffset.end = reader.bitpos;
            items[idIn] = item;
            emitLocation(idIn, location, bodyloc, storage, invrow, invcol, item, handler);
            return;
        }
` + locationBefore;
// Preserve base modifier IDs and correct the packed proc parameter decoding.
// ED uses max within a property list; separate base/runeword lists must add.
const itemParserPatches = [
  [
    "mods.push(`am${mkid(reader.bits(11))}`);",
    "item.autoAffixId = reader.bits(11); mods.push(`am${mkid(item.autoAffixId)}`);",
  ],
  [
    "mods.push(`qm${mkid(reader.bits(3))}`);",
    "item.superiorId = reader.bits(3); mods.push(`qm${mkid(item.superiorId)}`);",
  ],
  [
    "            if (setflags & 1)\n                parseStats();\n            if (setflags & 2)\n                parseStats();\n            if (setflags & 4)\n                parseStats();\n            if (setflags & 8)\n                parseStats();\n            if (setflags & 16)\n                parseStats();",
    `            const setBonusStats = {};
            if (setflags & 1)
                parseStats(setBonusStats);
            if (setflags & 2)
                parseStats(setBonusStats);
            if (setflags & 4)
                parseStats(setBonusStats);
            if (setflags & 8)
                parseStats(setBonusStats);
            if (setflags & 16)
                parseStats(setBonusStats);
            if (setflags)
                item.setBonusStats = setBonusStats;`,
  ],
  [
    "if (runeword)\n                parseStats();",
    `if (runeword) {
                item.baseStats = { ...stats };
                const runewordStats = {};
                parseStats(runewordStats);
                for (const [stat, value] of Object.entries(runewordStats))
                    stats[stat] = (stats[stat] || 0) + value;
            }`,
  ],
  ["function parseStats() {", "function parseStats(target = stats) {"],
  ["addStat(stats, stat, param, value);", "addStat(target, stat, param, value);"],
  [
    "addStat(stats, followStat, followParam, followValue);",
    "addStat(target, followStat, followParam, followValue);",
  ],
  [
    "            param2 = value;\n            value = param & 63;\n            param = param >> 6;",
    "            // Planner: the parameter packs skill level and ID; value is proc chance.\n            param2 = param & 63;\n            param = param >> 6;",
  ],
  [
    "            // has already been consumed correctly via socketed-item recursion above.\n            return;",
    "            // has already been consumed correctly via socketed-item recursion above.\n            throw Error('unknown unique, set or runeword');",
  ],
  [
    "    function emitLocation(id, location, bodyloc, storage, invrow, invcol, item, handler) {",
    `    function emitLocation(id, location, bodyloc, storage, invrow, invcol, item, handler) {
        const grid = (location === 0 || location === 4)
            ? ({ 1: [10, 4], 4: [3, 4], 5: [stashColumns, gd.info?.stash?.rows || 13] })[storage]
            : undefined;
        const base = gd.items[item.base] || {};
        if (grid && (invcol + (base.invwidth || 1) > grid[0] ||
            invrow + (base.invheight || 1) > grid[1]))
            throw Error('item outside storage');`,
  ],
];
function applyPatches(text, patches, label) {
  return patches.reduce((current, [before, after], index) => {
    if (!current.includes(before))
      throw Error(`d2r-saver ${label} patch #${index + 1} did not match`);
    return current.replace(before, after);
  }, text);
}
const source = await readFile(file, "utf8");
const unpatched = itemParserPatches
  .reduceRight(
    (text, [before, after]) => text.replace(after, before),
    source.replace(
      "if (runeword) { item.baseStats = { ...stats }; parseStats(); }",
      "if (runeword)\n                parseStats();"
    )
  )
  .replace(locationAfter, locationBefore)
  .replace(after, before)
  .replace(countAfter, countBefore)
  .replace(registerAfter, registerBefore)
  .replace(questRegisterAfter, registerBefore)
  .replace(legacyRegisterAfter, registerBefore);
if (createHash("sha256").update(unpatched).digest("hex") !== original)
  throw Error("d2r-saver item parser changed; review the planner reader patches");
const patched = applyPatches(unpatched, itemParserPatches, "item-parser")
  .replace(locationBefore, locationAfter)
  .replace(before, after)
  .replace(countBefore, countAfter)
  .replace(registerBefore, registerAfter);
if (source !== patched) {
  await writeFile(file, patched);
  console.log("Patched d2r-saver 0.2.0 item reader");
}

// Mod/unique roll matching must use the same skill/level -> chance convention.
const propertyFile = new URL(
  "../node_modules/d2r-saver/dist/items/item.js",
  import.meta.url
);
const propertyPatches = [
  [
    "addStat(stat, `${param}#${min}#x`, calcMax);",
    "addStat(stat, `${param}#${calcMax}`, min);",
  ],
  [
    "                    addStat(stat, `${param}#${min}`, max);\n                }\n                break;\n            case 12:",
    "                    addStat(stat, `${param}#${max}`, min);\n                }\n                break;\n            case 12:",
  ],
];
const propertySource = await readFile(propertyFile, "utf8");
const unpatchedProperty = propertyPatches.reduce(
  (text, [before, after]) => text.replace(after, before),
  propertySource
);
if (
  createHash("sha256").update(unpatchedProperty).digest("hex") !==
  "df6ca914c9ace629cbd56e135a99a2cfb5480d6b5e0924a1955e05d13b30c8e1"
)
  throw Error("d2r-saver properties changed; review proc matching");
const patchedProperty = propertyPatches.reduce(
  (text, [before, after]) => text.replace(before, after),
  unpatchedProperty
);
if (patchedProperty !== propertySource) await writeFile(propertyFile, patchedProperty);

// Each corpse has its own 12-byte descriptor immediately before its item list.
const readerFile = new URL(
  "../node_modules/d2r-saver/dist/formats/d2s-reader.js",
  import.meta.url
);
const readerSource = await readFile(readerFile, "utf8");
const oldLoop =
  "        reader.skip(corpses * 12);\n        for (let i = 0; i < corpses; ++i) {";
const newLoop =
  "        for (let i = 0; i < corpses; ++i) {\n            reader.skip(12);";
const readerLocationBefore =
  "        ctx.parseItemList((id, location, slot) => {\n            if (location === 'body')";
const readerLocationAfter = `        const occupied = new Set();
        ctx.parseItemList((id, location, slot, item) => {
            const grids = { inventory: [10, 4], cube: [3, 4],
                stash: [gd.info?.stash?.columns || 16, gd.info?.stash?.rows || 13], belt: [4, 4] };
            const grid = grids[location];
            const base = gd.items[item.base] || {};
            const width = grid ? (base.invwidth || 1) : 1;
            const height = grid ? (base.invheight || 1) : 1;
            const x = grid ? slot % grid[0] : slot;
            const y = grid ? Math.floor(slot / grid[0]) : 0;
            if (slot < 0 || (grid && (x + width > grid[0] || y + height > grid[1])))
                throw Error('item outside storage');
            for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
                const key = location + ':' + (grid ? (y + row) * grid[0] + x + col : slot);
                if (occupied.has(key)) throw Error('overlapping item location');
                occupied.add(key);
            }
            if (location === 'body')`;
const listErrorBefore = "    return {\n        profile: result,";
const listErrorAfter =
  "    if (ctx.error) warnings.push(ctx.error);\n    return {\n        profile: result,";
const originalReader = readerSource
  .replace(listErrorAfter, listErrorBefore)
  .replace(readerLocationAfter, readerLocationBefore)
  .replace(newLoop, oldLoop);
if (
  createHash("sha256").update(originalReader).digest("hex") !==
  "817a52c8d5e4687ca3551e77d4655949b6b017ecc8eba9d82a5e0d6f1ffada6c"
)
  throw Error("d2r-saver character reader changed; review corpse decoding");
const patchedReader = originalReader
  .replace(oldLoop, newLoop)
  .replace(readerLocationBefore, readerLocationAfter)
  .replace(listErrorBefore, listErrorAfter);
if (readerSource !== patchedReader) await writeFile(readerFile, patchedReader);

// Never synthesize zero bits past EOF: a truncated stat list would otherwise loop forever.
const binaryFile = new URL(
  "../node_modules/d2r-saver/dist/core/binary-reader.js",
  import.meta.url
);
const binaryPatches = [
  [
    "    // ─── Byte-aligned reads",
    `    ensureBits(count) {
        if (!Number.isInteger(count) || count < 0 || this.bitpos < 0 ||
            this.bitpos + count > this.buffer.byteLength * 8)
            throw Error('unexpected end of save data');
    }
    // ─── Byte-aligned reads`,
  ],
  ...[
    ["read8()", 8],
    ["read16()", 16],
    ["read32()", 32],
    ["string(length)", "length * 8"],
    ["utf8(length)", "length * 8"],
    ["skip(bytes)", "bytes * 8"],
    ["bits(count)", "count"],
    ["bit()", 1],
    ["skipbits(count)", "count"],
  ].map(([method, count]) => [
    `    ${method} {`,
    `    ${method} {\n        this.ensureBits(${count});`,
  ]),
];
const binarySource = await readFile(binaryFile, "utf8");
const originalBinary = binaryPatches.reduce(
  (text, [before, after]) => text.replace(after, before),
  binarySource
);
if (
  createHash("sha256").update(originalBinary).digest("hex") !==
  "71f7b2d39a52fb8f308dacbc602f065afdd08ba98b1411bb9819c90a526e2306"
)
  throw Error("d2r-saver binary reader changed; review bounds checks");
const patchedBinary = binaryPatches.reduce(
  (text, [before, after]) => text.replace(before, after),
  originalBinary
);
if (binarySource !== patchedBinary) await writeFile(binaryFile, patchedBinary);
