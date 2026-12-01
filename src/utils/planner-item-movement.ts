import { stashItemLimit } from "@/shared/planner";
import type { PlannerBuild, PlannerItem } from "@/types/planner";
import { charmFits, inventoryWidth, parsePlannerItem } from "./planner";
import {
  plannerItemDimensions,
  plannerItemIdentity,
  isTome,
  isWorldstoneShard,
} from "./planner-item-art";
import { gridItemCells, layoutStashItems, stashSize } from "./planner-stash";

export type ItemSource =
  { owner: "inventory"; id: string } | { owner: "stash"; index: number };
export type ItemDestination = { owner: "inventory" | "stash"; position: number };

export function sourceItem(build: PlannerBuild, source: ItemSource) {
  return source.owner === "inventory"
    ? build.charms.find((item) => item.id === source.id)
    : build.stash[source.index];
}

export function inventoryItemSize(item: PlannerItem): [number, number] | undefined {
  const code = plannerItemIdentity(item).baseCode;
  if (code === "box") return [2, 2];
  if (isTome(code)) return [1, 2];
  if (isWorldstoneShard(code)) return [1, 1];
  if (code === "cm4") return [1, 3];
  if (code === "cs2") return [3, 1];
  if (code && /^cm[123]$/.test(code)) return [1, Number(code[2])];
  const size = plannerItemDimensions(item);
  if (size) return size;
  // Legacy planner charms may not have an explicit base yet.
  if ("height" in item && [1, 2, 3].includes(Number(item.height)))
    return [inventoryWidth(item), Number(item.height)];
}

export function stashItemLayout(build: PlannerBuild) {
  return layoutStashItems(
    build.stash.map((item) => ({
      size: plannerItemDimensions(item) ?? inventoryItemSize(item),
      position: item.stashPosition,
    }))
  );
}

export function fitsStashCell(build: PlannerBuild, item: PlannerItem, position: number) {
  const size = plannerItemDimensions(item) ?? inventoryItemSize(item);
  const cells = size && gridItemCells(position, ...size);
  if (!cells) return false;
  const { occupied } = stashItemLayout(build);
  return cells.every((cell) => !occupied.has(cell));
}

export function canMoveItem(
  build: PlannerBuild,
  source: ItemSource,
  target: ItemDestination
) {
  return !!createItemMovePlanner(build)(source, target);
}

interface GridEntry {
  item: PlannerItem;
  source: ItemSource;
  index: number;
  size?: [number, number];
  position?: number;
}
const inventorySize = { columns: 10, rows: 4 };
const sourceKey = (source: ItemSource) =>
  source.owner === "inventory" ? `inventory:${source.id}` : `stash:${source.index}`;

/** Index the visible grids once; hover checks only visit the two item rectangles. */
export function createItemMovePlanner(build: PlannerBuild) {
  const { positions } = stashItemLayout(build);
  const stashCount = build.stash.length;
  const entries = new Map<string, GridEntry>();
  const grids = {
    inventory: new Map<number, GridEntry>(),
    stash: new Map<number, GridEntry>(),
  };
  const add = (entry: GridEntry) => {
    entries.set(sourceKey(entry.source), entry);
    if (entry.position === undefined || !entry.size) return;
    const size = entry.source.owner === "stash" ? stashSize : inventorySize;
    for (const cell of gridItemCells(entry.position, ...entry.size, size) ?? [])
      grids[entry.source.owner].set(cell, entry);
  };
  build.charms.forEach((item, index) =>
    add({
      item,
      index,
      source: { owner: "inventory", id: item.id },
      size: inventoryItemSize(item),
      position: item.position,
    })
  );
  build.stash.forEach((item, index) => {
    const point = positions[index];
    add({
      item,
      index,
      source: { owner: "stash", index },
      size: plannerItemDimensions(item) ?? inventoryItemSize(item),
      position: point && point.y * stashSize.columns + point.x,
    });
  });
  return (source: ItemSource, target: ItemDestination) => {
    const from = entries.get(sourceKey(source));
    if (!from?.size) return;
    const size = target.owner === "stash" ? stashSize : inventorySize;
    const cells = gridItemCells(target.position, ...from.size, size);
    if (!cells) return;
    const collisions = new Set<GridEntry>();
    for (const cell of cells) {
      const entry = grids[target.owner].get(cell);
      if (entry && entry !== from) collisions.add(entry);
    }
    if (collisions.size > 1) return;
    const swap = collisions.values().next().value as GridEntry | undefined;
    if (!swap) {
      if (
        source.owner !== "stash" &&
        target.owner === "stash" &&
        stashCount >= stashItemLimit
      )
        return;
      return { from, target, swap: undefined };
    }
    if (from.position === undefined || !swap.size) return;
    const originSize = source.owner === "stash" ? stashSize : inventorySize;
    const reciprocal = gridItemCells(from.position, ...swap.size, originSize);
    if (!reciprocal) return;
    for (const cell of reciprocal) {
      const entry = grids[source.owner].get(cell);
      if (entry && entry !== from && entry !== swap) return;
    }
    // Both final rectangles must be disjoint, even if they partly overlap old cells.
    if (source.owner === target.owner && reciprocal.some((cell) => cells.includes(cell)))
      return;
    return { from, target, swap };
  };
}

export function moveItem(
  build: PlannerBuild,
  source: ItemSource,
  target: ItemDestination
) {
  // Revalidate at drop time; a hover snapshot must never authorize a stale move.
  const plan = createItemMovePlanner(build)(source, target);
  if (!plan) return false;
  const { from, swap } = plan;
  if (source.owner === target.owner && from.position === target.position) return true;
  if (source.owner === "inventory" && target.owner === "inventory") {
    build.charms[from.index]!.position = target.position;
    if (swap) build.charms[swap.index]!.position = from.position!;
    return true;
  }
  const toInventory = (entry: GridEntry, position: number) => {
    const moved = parsePlannerItem(entry.item);
    delete moved.stashPosition;
    return { ...moved, id: crypto.randomUUID(), position, height: entry.size![1] };
  };
  const toStash = (entry: GridEntry, position: number) => ({
    ...parsePlannerItem(entry.item),
    stashPosition: position,
  });
  // Prepare conversions before touching either collection.
  const incoming =
    source.owner !== target.owner
      ? target.owner === "inventory"
        ? toInventory(from, target.position)
        : toStash(from, target.position)
      : undefined;
  const displaced =
    swap && source.owner !== target.owner
      ? source.owner === "inventory"
        ? toInventory(swap, from.position!)
        : toStash(swap, from.position!)
      : undefined;
  // Freeze the visible layout before changing the list; other items stay put.
  const { positions } = stashItemLayout(build);
  build.stash.forEach((entry, index) => {
    const position = positions[index];
    if (position) entry.stashPosition = position.y * stashSize.columns + position.x;
  });
  if (source.owner === "stash" && target.owner === "stash") {
    from.item.stashPosition = target.position;
    if (swap) swap.item.stashPosition = from.position;
    return true;
  }
  if (target.owner === "inventory") {
    if (swap) {
      build.charms[swap.index] = incoming as PlannerBuild["charms"][number];
      build.stash[from.index] = displaced!;
    } else {
      build.charms.push(incoming as PlannerBuild["charms"][number]);
      build.stash.splice(from.index, 1);
    }
  } else {
    if (swap) {
      build.stash[swap.index] = incoming!;
      build.charms[from.index] = displaced as PlannerBuild["charms"][number];
    } else {
      build.stash.push(incoming!);
      build.charms.splice(from.index, 1);
    }
  }
  return true;
}

/** Copy into the nearest free rectangle without moving or sharing the source. */
export function duplicateItem(build: PlannerBuild, source: ItemSource): boolean {
  const original = sourceItem(build, source);
  if (!original) return false;
  const inventory = source.owner === "inventory";
  if (!inventory && build.stash.length >= stashItemLimit) return false;
  const size = inventory ? inventoryItemSize(original) : plannerItemDimensions(original);
  if (!size) return false;
  const columns = inventory ? 10 : stashSize.columns;
  const rows = inventory ? 4 : stashSize.rows;
  const layout = stashItemLayout(build);
  const current = inventory
    ? (original as PlannerItem & { position: number }).position
    : (layout.positions[source.index]?.y ?? 0) * columns +
      (layout.positions[source.index]?.x ?? 0);
  const occupied = inventory ? undefined : layout.occupied;
  const distance = (position: number) =>
    Math.abs((position % columns) - (current % columns)) +
    Math.abs(Math.floor(position / columns) - Math.floor(current / columns));
  const candidates = Array.from({ length: columns * rows }, (_, i) => i).sort(
    (a, b) =>
      distance(a) - distance(b) ||
      Math.abs(Math.floor(a / columns) - Math.floor(current / columns)) -
        Math.abs(Math.floor(b / columns) - Math.floor(current / columns)) ||
      Number(a < current) - Number(b < current) ||
      a - b
  );
  const position = candidates.find((position) =>
    inventory
      ? charmFits(build.charms, position, size[1], undefined, size[0])
      : gridItemCells(position, ...size)?.every((cell) => !occupied!.has(cell))
  );
  if (position === undefined) return false;
  const copy = parsePlannerItem(JSON.parse(JSON.stringify(original)));
  delete copy.stashPosition;
  if (inventory)
    build.charms.push({ ...copy, id: crypto.randomUUID(), height: size[1], position });
  else {
    build.stash.forEach((item, index) => {
      const cell = layout.positions[index];
      if (cell) item.stashPosition = cell.y * columns + cell.x;
    });
    build.stash.push({ ...copy, stashPosition: position });
  }
  return true;
}
