import { BitReader } from "@d2runewizard/d2s/lib/binary/bitreader";
import { readItems, writeItems } from "@d2runewizard/d2s/lib/d2/items";
import { write as writeStash } from "@d2runewizard/d2s/lib/d2/stash";
import type { types } from "@d2runewizard/d2s";
import { unzipSync, zipSync } from "fflate";
import slots from "@/shared/planner-material-slots.json";
import { materialSlotLimit } from "@/shared/planner";
import type { PlannerBuild } from "@/types/planner";
import { GameSaveError } from "./planner-game-save-error";

const version = 105;
const legacyVersion = 99;
const headerSize = 64;
const sharedGridPages = 9;
const magic = 0xaa55aa55;
const legacyStatShift = 100;
const legacyCustomStatStart = 461;
const codes = new Set(slots.map((slot) => slot.code));
export const maxStashSize = 4_000_000;
const config = { disableItemEnhancements: true, extendedStash: true };
const stashName = (hardcore: boolean) =>
  `ModernSharedStash${hardcore ? "Hard" : "Soft"}CoreV2.d2i`;

export interface ImportedSharedStash {
  bytes: Uint8Array;
  materials: Record<string, number>;
  hardcore: boolean;
  converted?: Uint8Array;
  fileName?: string;
}

function remapLegacyStats(item: types.IItem, shiftedIds: Set<number>) {
  const remapList = (list?: types.IMagicProperty[]) => {
    if (!list) return;
    for (const stat of list) {
      if (shiftedIds.has(stat.id)) stat.id += legacyStatShift;
    }
  };
  remapList(item.magic_attributes);
  remapList(item.runeword_attributes);
  if (item.set_attributes) {
    for (const list of item.set_attributes) remapList(list);
  }
  if (item.socketed_items) {
    for (const child of item.socketed_items) remapLegacyStats(child, shiftedIds);
  }
}

function buildLegacyConstants(constants: types.IConstantData) {
  const legacy = structuredClone(constants);
  const shiftedIds = new Set<number>();
  for (let id = legacyCustomStatStart; id < constants.magical_properties.length; id++) {
    const stat = constants.magical_properties[id];
    if (!stat || stat.sB === undefined) continue;
    const oldId = id - legacyStatShift;
    shiftedIds.add(oldId);
    legacy.magical_properties[oldId] = { ...stat };
  }
  return { legacy, shiftedIds };
}

function materialSection(bytes: Uint8Array, hardcore: boolean) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  while (offset + headerSize <= bytes.length) {
    const length = view.getUint32(offset + 16, true);
    if (
      view.getUint32(offset, true) !== magic ||
      view.getUint32(offset + 8, true) !== version ||
      view.getUint32(offset + 4, true) !== (hardcore ? 0 : 2) ||
      length < headerSize ||
      length > bytes.length - offset
    )
      break;
    if (
      bytes[offset + 20] === 1 &&
      bytes[offset + 64] === 74 &&
      bytes[offset + 65] === 77
    )
      return { offset, end: offset + length };
    offset += length;
  }
  throw new Error("Invalid RotW materials stash");
}

export function materialSaveCodec(
  constants: types.IConstantData,
  baseFor: (code: string) => { simple: boolean; quest: boolean }
) {
  // Custom quest items can share a vanilla code but use a different bit layout.
  const materialConstants = {
    ...constants,
    other_items: { ...constants.other_items },
    stackables: { ...constants.stackables },
  };
  for (const code of codes) {
    materialConstants.other_items[code] = {
      ...materialConstants.other_items[code],
      c: baseFor(code).quest ? ["Quest"] : [],
    };
    materialConstants.stackables[code] = false;
  }

  let legacyCodec: { legacy: types.IConstantData; shiftedIds: Set<number> } | undefined;

  async function convertLegacyStash(bytes: Uint8Array, hardcore: boolean) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const parsedPages: { gold: number; items: types.IItem[] }[] = [];
    let offset = 0;
    while (offset + headerSize <= bytes.length) {
      const flags = view.getUint32(offset + 4, true);
      const length = view.getUint32(offset + 16, true);
      const modeMatches = hardcore ? flags === 0 : flags === 1 || flags === 2;
      if (
        view.getUint32(offset, true) !== magic ||
        view.getUint32(offset + 8, true) !== legacyVersion ||
        !modeMatches ||
        length < headerSize ||
        length > bytes.length - offset ||
        bytes[offset + 64] !== 74 ||
        bytes[offset + 65] !== 77
      )
        throw new GameSaveError("validation", "stash");
      const gold = view.getUint32(offset + 12, true);
      const payload = Uint8Array.from(
        bytes.subarray(offset + headerSize, offset + length)
      );
      let pageItems: types.IItem[];
      try {
        const reader = new BitReader(payload.buffer);
        pageItems = await readItems(reader, legacyVersion, constants, config);
        if (reader.offset !== payload.length * 8)
          throw new Error("Invalid legacy stash payload");
      } catch {
        // Pre-RotW Blizzless saves stored custom stats at IDs 361–377 before
        // RotW shifted them by +100 to 461–477.
        legacyCodec ??= buildLegacyConstants(constants);
        const reader = new BitReader(payload.buffer);
        pageItems = await readItems(reader, legacyVersion, legacyCodec.legacy, config);
        if (reader.offset !== payload.length * 8)
          throw new GameSaveError("validation", "stash");
        for (const item of pageItems) remapLegacyStats(item, legacyCodec.shiftedIds);
      }
      parsedPages.push({ gold, items: pageItems });
      offset += length;
    }
    if (!parsedPages.length || offset !== bytes.length)
      throw new GameSaveError("validation", "stash");
    const gridCount = Math.max(sharedGridPages, parsedPages.length);
    const pages = Array.from({ length: gridCount + 1 }, (_, index) => ({
      name: "",
      type: 0,
      isStackable: Number(index === gridCount),
      items: index < parsedPages.length ? parsedPages[index].items : [],
    }));
    const stash = await writeStash(
      {
        version: String(version),
        type: 0,
        pageCount: pages.length,
        sharedGold: 0,
        hardcore,
        pages,
        chronicle: {
          setItems: [],
          uniqueItems: [],
          runewords: [],
          _unknown_data: {
            envelopePadding: Uint8Array.of(2, ...new Uint8Array(43)),
            trailing: new Uint8Array(64),
            originalCounts: { setItems: 0, uniqueItems: 0, runewords: 0 },
          },
        },
      },
      constants,
      version,
      config
    );
    // Preserve exact gold stored on each original tab.
    const outView = new DataView(stash.buffer, stash.byteOffset, stash.byteLength);
    let outOffset = 0;
    for (let index = 0; index < gridCount; index++) {
      outView.setUint32(outOffset + 12, parsedPages[index]?.gold ?? 0, true);
      outOffset += outView.getUint32(outOffset + 16, true);
    }
    return stash;
  }

  async function importSharedStash(
    bytes: Uint8Array,
    expectedHardcore?: boolean
  ): Promise<ImportedSharedStash> {
    if (bytes.length < headerSize) throw new GameSaveError("validation", "stash");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint32(0, true) !== magic) throw new GameSaveError("validation", "stash");
    const flags = view.getUint32(4, true);
    const fileVersion = view.getUint32(8, true);
    if (fileVersion !== version && fileVersion !== legacyVersion)
      throw new GameSaveError("unsupportedVersion", String(fileVersion));
    const validFlags =
      fileVersion === version
        ? flags === 0 || flags === 2
        : flags === 0 || flags === 1 || flags === 2;
    if (!validFlags) throw new GameSaveError("validation", "stash");
    const fileHardcore = flags === 0;
    if (expectedHardcore !== undefined && fileHardcore !== expectedHardcore)
      throw new GameSaveError(
        "validation",
        fileHardcore ? "Hardcore stash" : "Softcore stash"
      );
    if (fileVersion === legacyVersion) {
      const converted = await convertLegacyStash(bytes, fileHardcore);
      const materials = await readMaterials(converted, fileHardcore);
      return {
        bytes: converted,
        materials,
        hardcore: fileHardcore,
        converted,
        fileName: stashName(fileHardcore),
      };
    }
    const materials = await readMaterials(bytes, fileHardcore);
    return { bytes, materials, hardcore: fileHardcore };
  }

  async function readMaterials(bytes: Uint8Array, hardcore: boolean) {
    const { offset, end } = materialSection(bytes, hardcore);
    const payload = Uint8Array.from(bytes.subarray(offset + headerSize, end));
    if (
      payload.length < 4 ||
      new DataView(payload.buffer).getUint16(2, true) > codes.size
    )
      throw new Error("Invalid materials page");
    const reader = new BitReader(payload.buffer);
    const items = await readItems(reader, version, materialConstants, config);
    if (reader.offset !== payload.length * 8)
      throw new Error("Invalid materials payload");
    const counts = Object.fromEntries(slots.map(({ code }) => [code, 0]));
    for (const item of items) {
      const count = item.amount_in_shared_stash ?? 1;
      if (
        !codes.has(item.type) ||
        counts[item.type] ||
        count < 1 ||
        count > materialSlotLimit
      )
        throw new Error("Unsupported material stack");
      counts[item.type] = count;
    }
    return counts;
  }

  async function makeArchive(
    build: PlannerBuild,
    name: string,
    character: Uint8Array,
    original?: Uint8Array
  ) {
    const items: types.IItem[] = [];
    for (const { code } of slots) {
      const count = build.materials[code];
      if (!Number.isInteger(count) || count < 0 || count > materialSlotLimit)
        throw new Error("Invalid material count");
      if (!count) continue;
      const base = baseFor(code);
      items.push({
        type: code,
        identified: 1,
        version: "101",
        simple_item: Number(base.simple),
        quality: 2,
        level: 1,
        id: crypto.getRandomValues(new Uint32Array(1))[0],
        location_id: 0,
        alt_position_id: 5,
        categories: base.quest ? ["Quest"] : [],
        magic_attributes: [],
        nr_of_items_in_sockets: 0,
        _unknown_data: { chest_stackable: 1 },
        amount_in_shared_stash: count,
      } as unknown as types.IItem);
    }
    let stash: Uint8Array;
    if (original) {
      await readMaterials(original, build.hardcore);
      const { offset, end } = materialSection(original, build.hardcore);
      const payload = await writeItems(items, version, materialConstants, config);
      stash = new Uint8Array(
        original.length - (end - offset - headerSize) + payload.length
      );
      stash.set(original.subarray(0, offset + headerSize));
      new DataView(stash.buffer).setUint32(
        offset + 16,
        headerSize + payload.length,
        true
      );
      stash.set(payload, offset + headerSize);
      stash.set(original.subarray(end), offset + headerSize + payload.length);
      // Repair the shorter layout emitted by older planner exports.
      if (
        offset === 5 * 68 &&
        original.length - end === 84 &&
        original[end + 20] === 0 &&
        new DataView(original.buffer, original.byteOffset + end).getUint32(64, true) ===
          0xc0eaedc0
      ) {
        const emptyPage = new Uint8Array(68);
        emptyPage.set(original.subarray(0, 12));
        emptyPage[16] = 68;
        emptyPage.set([74, 77], headerSize);
        const missingPages = sharedGridPages - 5;
        const expanded = new Uint8Array(stash.length + missingPages * 68 + 64);
        expanded.set(stash.subarray(0, offset));
        for (let index = 0; index < missingPages; index++)
          expanded.set(emptyPage, offset + index * 68);
        expanded.set(stash.subarray(offset), offset + missingPages * 68);
        const chronicleOffset = expanded.length - 148;
        expanded[chronicleOffset + 16] = 148;
        expanded[chronicleOffset + 20] = 2;
        stash = expanded;
      }
    } else {
      const pages = Array.from({ length: sharedGridPages + 1 }, (_, index) => ({
        name: "",
        type: 0,
        isStackable: Number(index === sharedGridPages),
        items: index === sharedGridPages ? items : [],
      }));
      stash = await writeStash(
        {
          version: "105",
          type: 0,
          pageCount: pages.length,
          sharedGold: 0,
          hardcore: build.hardcore,
          pages,
          chronicle: {
            setItems: [],
            uniqueItems: [],
            runewords: [],
            _unknown_data: {
              envelopePadding: Uint8Array.of(2, ...new Uint8Array(43)),
              trailing: new Uint8Array(64),
              originalCounts: { setItems: 0, uniqueItems: 0, runewords: 0 },
            },
          },
        },
        materialConstants,
        version,
        config
      );
    }
    const verified = await readMaterials(stash, build.hardcore);
    if (slots.some(({ code }) => verified[code] !== build.materials[code]))
      throw new Error("Material verification failed");
    return zipSync({ [`${name}.d2s`]: character, [stashName(build.hardcore)]: stash });
  }
  return { readMaterials, importSharedStash, makeArchive };
}

export function unpackMaterialArchive(bytes: Uint8Array) {
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (entry) => {
      if (!/^[^/\\]+\.(d2s|d2i)$/i.test(entry.name)) return false;
      total += entry.originalSize;
      if (total > maxStashSize) throw new Error("Save archive too large");
      return true;
    },
  });
  const entries = Object.entries(files);
  const hero = entries.find(([name]) => /\.d2s$/i.test(name));
  const stash = entries.find(([name]) => /\.d2i$/i.test(name));
  if (entries.length !== 2 || !hero || !stash)
    throw new Error("Expected one character and one stash");
  return { character: hero[1], stash: stash[1] };
}
