import type { EquipmentSlot } from "@/types/planner";

// Exact 10u × 6.85u proportional paperdoll coordinates matching the 10×4 inventory
// grid unit (1u = 10% width). Weapon slots are 2u×4u, armor 2u×3u, helm/gloves/boots
// 2u×2u, belt 2u×1u, amulet/rings 1u×1u.
const paperdollPositions: Partial<
  Record<EquipmentSlot, [number, number, number, number]>
> = {
  head: [4, 0, 2, 2],
  amulet: [6.5, 1.15, 1, 1],
  mainHand: [0, 0.65, 2, 4],
  armor: [4, 2.25, 2, 3],
  offHand: [8, 0.65, 2, 4],
  gloves: [0, 4.85, 2, 2],
  ringLeft: [2.5, 5.85, 1, 1],
  belt: [4, 5.85, 2, 1],
  ringRight: [6.5, 5.85, 1, 1],
  boots: [8, 4.85, 2, 2],
};
const paperdollHeight = 6.85;

export function slotBackgroundInset(
  width: number,
  height: number,
  [top, right, bottom, left]: readonly [number, number, number, number]
) {
  return `${(top / height) * 100}% ${(right / width) * 100}% ${(bottom / height) * 100}% ${(left / width) * 100}%`;
}
export function paperdollStyle(slot: EquipmentSlot) {
  const [left, top, width, height] = paperdollPositions[slot]!;
  return {
    left: `${(left / 10) * 100}%`,
    top: `${(top / paperdollHeight) * 100}%`,
    width: `${(width / 10) * 100}%`,
    height: `${(height / paperdollHeight) * 100}%`,
  };
}

export const paperdollCapacity: Record<EquipmentSlot, [number, number]> = {
  head: [2, 2],
  amulet: [1, 1],
  mainHand: [2, 4],
  offHand: [2, 4],
  armor: [2, 3],
  gloves: [2, 2],
  belt: [2, 1],
  boots: [2, 2],
  ringLeft: [1, 1],
  ringRight: [1, 1],
  swapMain: [2, 4],
  swapOff: [2, 4],
};
