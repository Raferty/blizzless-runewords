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

export interface SharedMaterialTransferResult {
  bytes: Uint8Array;
  materials: Record<string, number>;
  movedUnits: number;
  removedSlots: number;
  partialContainers: number;
  skippedFull: number;
  fileName: string;
}

export const materialSlotCodes: ReadonlySet<string> = codes;

// Verified mapping from Blizzless bg1/bg2 unique container indices to RotW material slot codes.
export const containerMaterialByIndex: Record<string, string> = {
  cont_cx: "r01",
  cont_cw: "r02",
  cont_dx: "r03",
  cont_dl: "r04",
  cont_cy: "r05",
  cont_de: "r06",
  cont_dv: "r07",
  cont_dq: "r08",
  cont_do: "r09",
  cont_dw: "r10",
  cont_cs: "r11",
  cont_dt: "r12",
  cont_dr: "r13",
  cont_cv: "r14",
  cont_db: "r15",
  cont_dc: "r16",
  cont_dj: "r17",
  cont_dg: "r18",
  cont_cz: "r19",
  cont_dh: "r20",
  cont_dp: "r21",
  cont_dy: "r22",
  cont_dk: "r23",
  cont_dd: "r24",
  cont_da: "r25",
  cont_dz: "r26",
  cont_dn: "r27",
  cont_di: "r28",
  cont_du: "r29",
  cont_ct: "r30",
  cont_df: "r31",
  cont_cu: "r32",
  cont_ea: "r33",
  cont_cf: "gpb",
  cont_cg: "gpg",
  cont_ch: "gpr",
  cont_ci: "gpv",
  cont_cj: "gpw",
  cont_ck: "gpy",
  cont_ed: "skz",
  mephisto_stc: "pk1",
  mephisto_stb: "pk2",
  mephisto_sta: "pk3",
  cont_beot: "bet",
  cont_bra: "mbr",
  cont_ceoh: "ceh",
  cont_eye: "bey",
  cont_fang: "dhn",
  cont_feod: "fed",
  cont_rvl: "rvl",
  cont_teos: "tes",
  cont_toa: "toa",
  cont_std: "std",
  cont_cra: "cr1",
  cont_crb: "cr2",
  cont_crc: "cr3",
  cont_jwd: "jwd",
  cont_sth: "sth",
  cont_xaa: "xa1",
  cont_xab: "xa2",
  cont_xac: "xa3",
  cont_xad: "xa4",
  cont_xae: "xa5",
  cont_uaa: "ua1",
  cont_uab: "ua2",
  cont_uac: "ua3",
  cont_uad: "ua4",
  cont_uae: "ua5",
  cont_bloodscroll: "p14",
  cont_bloodstone: "p20",
  cont_demonpaw: "p21",
  cont_elixirwealth: "p17",
  cont_elixirwisdom: "p18",
  cont_elixirlifemana: "p19",
  cont_elixirfortune: "p22",
};

type HuffmanNode = string | HuffmanNode[];
const huffmanTree: HuffmanNode = [
  [
    [
      [
        ["w", "u"],
        [["8", ["y", ["5", ["j", []]]]], "h"],
      ],
      ["s", [["2", "n"], "x"]],
    ],
    [
      [["c", ["k", "f"]], "b"],
      [
        ["t", "m"],
        ["9", "7"],
      ],
    ],
  ],
  [
    " ",
    [
      [
        [["e", "d"], "p"],
        [
          "g",
          [
            [["z", "q"], "3"],
            ["v", "6"],
          ],
        ],
      ],
      [
        ["r", "l"],
        [
          "a",
          [
            ["1", ["4", "0"]],
            ["i", "o"],
          ],
        ],
      ],
    ],
  ],
];
const followStatCounts: Record<number, number> = {
  17: 1,
  48: 1,
  50: 1,
  52: 1,
  54: 2,
  57: 2,
};

interface ScannedV105Item {
  raw: Uint8Array;
  base: string;
  quality: number;
  uniqueId?: number;
  addOneQty?: number;
  addOneBitOffset?: number;
}

function writeBitsLE(
  bytes: Uint8Array,
  bitOffset: number,
  value: number,
  bitCount: number
) {
  for (let i = 0; i < bitCount; i++) {
    const pos = bitOffset + i;
    const byteIndex = pos >> 3;
    const mask = 1 << (pos & 7);
    if ((value >>> i) & 1) bytes[byteIndex] |= mask;
    else bytes[byteIndex] &= ~mask;
  }
}

function readHuffmanCode(reader: BitReader) {
  let code = "";
  for (let i = 0; i < 4; i++) {
    let node: HuffmanNode = huffmanTree;
    while (Array.isArray(node)) {
      node = node[reader.ReadBit()];
      if (node === undefined) throw new GameSaveError("validation", "item code");
    }
    code += node;
  }
  return code.trim().replace(/\0/g, "");
}

function scanV105Item(
  reader: BitReader,
  payload: Uint8Array,
  constants: types.IConstantData,
  addOneStatId?: number
): ScannedV105Item {
  const startBit = reader.offset;
  if (startBit % 8 !== 0) throw new GameSaveError("validation", "alignment");
  reader.SkipBits(11);
  const socketed = reader.ReadBit();
  reader.SkipBits(4);
  const isEar = reader.ReadBit();
  reader.SkipBits(4);
  const simple = reader.ReadBit();
  reader.SkipBits(2);
  const personalized = reader.ReadBit();
  reader.SkipBits(1);
  const runeword = reader.ReadBit();
  reader.SkipBits(1);
  const extras = reader.ReadBit();
  reader.SkipBits(3);
  reader.SkipBits(3); // item version
  reader.SkipBits(18); // location
  if (isEar) {
    reader.SkipBits(10);
    while (reader.ReadUInt8(7) !== 0) {
      /* ear name */
    }
    reader.Align();
    return {
      raw: payload.subarray(startBit / 8, reader.offset / 8),
      base: "ear",
      quality: 2,
    };
  }
  const base = readHuffmanCode(reader);
  const isArmor = !!constants.armor_items[base];
  const isWeapon = !!constants.weapon_items[base];
  const details =
    constants.armor_items[base] ||
    constants.weapon_items[base] ||
    constants.other_items[base];
  const isQuest = !!details?.c?.includes("Quest");
  if (isQuest) {
    reader.SkipBits(constants.magical_properties[356]?.sB ?? 2);
  }
  const socketedCount = reader.ReadUInt8(simple || isQuest ? 1 : 3);
  let quality = 2;
  let uniqueId: number | undefined;
  let addOneQty: number | undefined;
  let addOneBitOffset: number | undefined;
  if (!simple) {
    reader.SkipBits(32 + 7); // guid + ilvl
    quality = reader.ReadUInt8(4);
    if (reader.ReadBit()) reader.SkipBits(3); // custom icon
    if (reader.ReadBit()) reader.SkipBits(11); // auto affix
    switch (quality) {
      case 1:
      case 3:
        reader.SkipBits(3);
        break;
      case 2:
        if (base === "cm1" || base === "cm2" || base === "cm3") reader.SkipBits(12);
        break;
      case 4:
        reader.SkipBits(22);
        break;
      case 5:
        reader.SkipBits(12);
        break;
      case 7:
        uniqueId = reader.ReadUInt16(12);
        break;
      case 6:
      case 8:
        reader.SkipBits(16);
        for (let i = 0; i < 6; i++) {
          if (reader.ReadBit()) reader.SkipBits(11);
        }
        break;
    }
    if (runeword) reader.SkipBits(16);
    if (personalized) {
      while (reader.ReadUInt8(8) !== 0) {
        /* personalized name */
      }
    }
    if (base === "ibk" || base === "tbk") reader.SkipBits(5);
    if (reader.ReadBit()) reader.SkipBits(!isArmor && !isWeapon ? 128 : 3);
    if (isArmor) reader.SkipBits(constants.magical_properties[31]?.sB ?? 11);
    if (isArmor || isWeapon) {
      const maxDur = reader.ReadUInt16(constants.magical_properties[73]?.sB ?? 8);
      if (maxDur > 0) reader.SkipBits(constants.magical_properties[72]?.sB ?? 9);
    }
    if (reader.ReadBit()) reader.SkipBits(9); // v105 pre-stats quantity
    if (socketed) reader.SkipBits(4);
    const setFlags = quality === 5 ? reader.ReadUInt8(5) : 0;
    const skipStatList = (recordAddOne: boolean) => {
      for (;;) {
        let id = reader.ReadUInt16(9);
        if (id === 0x1ff) break;
        const prop = constants.magical_properties[id];
        if (!prop || prop.sB === undefined)
          throw new GameSaveError("validation", `stat ${id}`);
        if (prop.sP) reader.SkipBits(prop.sP);
        if (recordAddOne && addOneStatId !== undefined && id === addOneStatId) {
          addOneBitOffset = reader.offset - startBit;
          addOneQty = reader.ReadUInt16(prop.sB) - (prop.sA ?? 0);
        } else {
          reader.SkipBits(prop.sB);
        }
        let follow = followStatCounts[id] ?? 0;
        while (follow--) {
          id++;
          const nextProp = constants.magical_properties[id];
          if (!nextProp || nextProp.sB === undefined) break;
          if (nextProp.sP) reader.SkipBits(nextProp.sP);
          reader.SkipBits(nextProp.sB);
        }
      }
    };
    skipStatList(true);
    for (let bit = 0; bit < 5; bit++) {
      if (setFlags & (1 << bit)) skipStatList(false);
    }
    if (runeword) skipStatList(false);
  }
  if (extras) {
    reader.SkipBits(48);
    const hasChronicle = reader.ReadBit();
    reader.SkipBits(3);
    if (hasChronicle) reader.SkipBits(64);
  }
  if (reader.ReadBit()) reader.SkipBits(8); // v105 post-stats quantity
  reader.Align();
  for (let i = 0; i < socketedCount; i++) {
    scanV105Item(reader, payload, constants);
  }
  return {
    raw: payload.subarray(startBit / 8, reader.offset / 8),
    base,
    quality,
    uniqueId,
    addOneQty,
    addOneBitOffset,
  };
}

export function remapLegacyStats(item: types.IItem, shiftedIds: Set<number>) {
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

export function buildLegacyConstants(constants: types.IConstantData) {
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
  baseFor: (code: string) => { simple: boolean; quest: boolean },
  containerBySaveId: Record<number, string> = {},
  addOneStatId?: number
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
        // Pre-RotW Blizzless saves stored custom stats at IDs 361–377 before
        // RotW shifted them by +100 to 461–477.
        legacyCodec ??= buildLegacyConstants(constants);
        const reader = new BitReader(payload.buffer);
        pageItems = await readItems(reader, legacyVersion, legacyCodec.legacy, config);
        if (reader.offset !== payload.length * 8)
          throw new Error("Invalid legacy stash payload");
        for (const item of pageItems) remapLegacyStats(item, legacyCodec.shiftedIds);
      } catch {
        const reader = new BitReader(payload.buffer);
        pageItems = await readItems(reader, legacyVersion, constants, config);
        if (reader.offset !== payload.length * 8)
          throw new GameSaveError("validation", "stash");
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

  async function buildMaterialPayload(materials: Record<string, number>) {
    const items: types.IItem[] = [];
    for (const { code } of slots) {
      const count = materials[code];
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
    return {
      items,
      payload: await writeItems(items, version, materialConstants, config),
    };
  }

  async function transferSharedMaterials(
    bytes: Uint8Array,
    hardcore: boolean,
    currentMaterials?: Record<string, number>
  ): Promise<SharedMaterialTransferResult> {
    const storedMaterials = await readMaterials(bytes, hardcore);
    const materials = Object.fromEntries(
      slots.map(({ code }) => [
        code,
        currentMaterials?.[code] ?? storedMaterials[code] ?? 0,
      ])
    );
    const addOneProp =
      addOneStatId !== undefined ? constants.magical_properties[addOneStatId] : undefined;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    type ParsedSector =
      | { kind: "raw"; data: Uint8Array }
      | { kind: "materials"; header: Uint8Array }
      | { kind: "grid"; header: Uint8Array; items: ScannedV105Item[]; changed: boolean };
    const parsedSectors: ParsedSector[] = [];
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
        throw new GameSaveError("validation", "stash");
      const pageType = bytes[offset + 20];
      if (pageType === 0) {
        const payload = Uint8Array.from(
          bytes.subarray(offset + headerSize, offset + length)
        );
        if (payload.length < 4 || payload[0] !== 74 || payload[1] !== 77)
          throw new GameSaveError("validation", "stash");
        const count = new DataView(payload.buffer).getUint16(2, true);
        const reader = new BitReader(payload.buffer);
        reader.SkipBytes(4);
        const items: ScannedV105Item[] = [];
        for (let i = 0; i < count; i++) {
          items.push(scanV105Item(reader, payload, constants, addOneStatId));
        }
        if (reader.offset !== payload.length * 8)
          throw new GameSaveError("validation", "stash");
        parsedSectors.push({
          kind: "grid",
          header: bytes.subarray(offset, offset + headerSize),
          items,
          changed: false,
        });
      } else if (pageType === 1) {
        parsedSectors.push({
          kind: "materials",
          header: bytes.subarray(offset, offset + headerSize),
        });
      } else {
        parsedSectors.push({
          kind: "raw",
          data: bytes.subarray(offset, offset + length),
        });
      }
      offset += length;
    }
    if (offset !== bytes.length) throw new GameSaveError("validation", "stash");

    let movedUnits = 0;
    let removedSlots = 0;
    let partialContainers = 0;
    let skippedFull = 0;

    // Pass 1: transfer loose material items first so grid cells are freed before
    // topping up remaining space from compact bg1/bg2 containers.
    for (const sector of parsedSectors) {
      if (sector.kind !== "grid") continue;
      const nextItems: ScannedV105Item[] = [];
      for (const scanned of sector.items) {
        if (codes.has(scanned.base) && scanned.quality <= 2) {
          if (materials[scanned.base] < materialSlotLimit) {
            materials[scanned.base] += 1;
            movedUnits += 1;
            removedSlots += 1;
            sector.changed = true;
            continue;
          }
          skippedFull += 1;
        }
        nextItems.push(scanned);
      }
      sector.items = nextItems;
    }

    // Pass 2: transfer from bg1/bg2 stack containers (partially if needed).
    for (const sector of parsedSectors) {
      if (sector.kind !== "grid") continue;
      const nextItems: ScannedV105Item[] = [];
      for (const scanned of sector.items) {
        const containerCode =
          (scanned.base === "bg1" || scanned.base === "bg2") &&
          scanned.quality === 7 &&
          scanned.uniqueId !== undefined
            ? containerBySaveId[scanned.uniqueId]
            : undefined;
        if (
          containerCode &&
          codes.has(containerCode) &&
          scanned.addOneQty !== undefined &&
          scanned.addOneQty > 0 &&
          scanned.addOneBitOffset !== undefined &&
          addOneProp?.sB !== undefined
        ) {
          const space = materialSlotLimit - materials[containerCode];
          if (space <= 0) {
            skippedFull += 1;
            nextItems.push(scanned);
            continue;
          }
          if (scanned.addOneQty <= space) {
            materials[containerCode] += scanned.addOneQty;
            movedUnits += scanned.addOneQty;
            removedSlots += 1;
            sector.changed = true;
            continue;
          }
          const remaining = scanned.addOneQty - space;
          materials[containerCode] += space;
          movedUnits += space;
          partialContainers += 1;
          sector.changed = true;
          const patched = Uint8Array.from(scanned.raw);
          writeBitsLE(
            patched,
            scanned.addOneBitOffset,
            remaining + (addOneProp.sA ?? 0),
            addOneProp.sB
          );
          nextItems.push({ ...scanned, raw: patched, addOneQty: remaining });
          continue;
        }
        nextItems.push(scanned);
      }
      sector.items = nextItems;
    }

    const sectors: Uint8Array[] = [];
    for (const sector of parsedSectors) {
      if (sector.kind === "raw") {
        sectors.push(sector.data);
      } else if (sector.kind === "materials") {
        const { payload } = await buildMaterialPayload(materials);
        const nextSector = new Uint8Array(headerSize + payload.length);
        nextSector.set(sector.header);
        new DataView(nextSector.buffer).setUint32(16, nextSector.length, true);
        nextSector.set(payload, headerSize);
        sectors.push(nextSector);
      } else {
        const bodyLength = sector.items.reduce((sum, item) => sum + item.raw.length, 0);
        const nextSector = new Uint8Array(headerSize + 4 + bodyLength);
        nextSector.set(sector.header);
        const dv = new DataView(nextSector.buffer);
        dv.setUint32(16, nextSector.length, true);
        nextSector[headerSize] = 74;
        nextSector[headerSize + 1] = 77;
        dv.setUint16(headerSize + 2, sector.items.length, true);
        let cursor = headerSize + 4;
        for (const item of sector.items) {
          nextSector.set(item.raw, cursor);
          cursor += item.raw.length;
        }
        sectors.push(nextSector);
      }
    }
    const totalLength = sectors.reduce((sum, s) => sum + s.length, 0);
    const updated = new Uint8Array(totalLength);
    let writeOffset = 0;
    for (const sector of sectors) {
      updated.set(sector, writeOffset);
      writeOffset += sector.length;
    }
    const verified = await readMaterials(updated, hardcore);
    if (slots.some(({ code }) => verified[code] !== materials[code]))
      throw new Error("Material verification failed");
    return {
      bytes: updated,
      materials,
      movedUnits,
      removedSlots,
      partialContainers,
      skippedFull,
      fileName: stashName(hardcore),
    };
  }

  async function makeArchive(
    build: PlannerBuild,
    name: string,
    character: Uint8Array,
    original?: Uint8Array
  ) {
    const { items, payload: materialPayload } = await buildMaterialPayload(
      build.materials
    );
    let stash: Uint8Array;
    if (original) {
      await readMaterials(original, build.hardcore);
      const { offset, end } = materialSection(original, build.hardcore);
      const payload = materialPayload;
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
  return { readMaterials, importSharedStash, transferSharedMaterials, makeArchive };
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
