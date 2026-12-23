import type { PlannerBuild } from "@/types/planner";

export const questFlagsStart = 413;
export const questFlagsLength = 3 * 96;
const larzukOffset = 70;

export function socketRewardsFromFlags(flags?: string): PlannerBuild["socketRewards"] {
  return Object.fromEntries(
    ["normal", "nightmare", "hell"].map((difficulty, index) => {
      const offset = (index * 96 + larzukOffset) * 2;
      const word = flags
        ? parseInt(flags.slice(offset, offset + 2), 16) |
          (parseInt(flags.slice(offset + 2, offset + 4), 16) << 8)
        : 2;
      return [difficulty, Boolean(word & 2) && !(word & 1)];
    })
  ) as PlannerBuild["socketRewards"];
}

const campaignQuests = [
  2, 4, 6, 8, 10, 12, 18, 20, 22, 24, 26, 28, 34, 36, 38, 40, 42, 44, 50, 52, 54, 70, 72,
  74, 76, 78, 80,
];
const travelFlags = [0, 14, 16, 30, 32, 46, 48, 56, 68, 82];
const rewards = [
  ["den", 2],
  ["radament", 18],
  ["lamEsen", 34],
  ["goldenBird", 40],
  ["izual", 50],
  ["anya", 74],
] as const;

// New planner heroes are endgame test characters. Imported saves keep all their
// intermediate/quest-specific flags; only an explicitly changed reward is synced.
export function questFlagsForBuild(
  build: Pick<PlannerBuild, "quests" | "nativeState" | "socketRewards">
): Uint8Array {
  const preserved = build.nativeState?.questFlags;
  const bytes = preserved
    ? Uint8Array.from(preserved.match(/../g)!, (pair) => parseInt(pair, 16))
    : new Uint8Array(questFlagsLength);
  if (bytes.length !== questFlagsLength) throw Error("quest flags length");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (const [index, difficulty] of ["normal", "nightmare", "hell"].entries()) {
    const start = index * 96;
    if (!preserved) {
      for (const offset of campaignQuests) view.setUint16(start + offset, 0x1001, true);
      for (const offset of travelFlags) view.setUint16(start + offset, 1, true);
      // Cain rescued by the player; Tristram visited. Do not set Cow King or
      // "rescued by rogues" bits. RewardGranted also activates the Cairn Stones.
      view.setUint16(start + 8, 0x1011, true);
    }
    for (const [key, offset] of rewards) {
      const selected = build.quests[difficulty as keyof PlannerBuild["quests"]][key];
      const old = view.getUint16(start + offset, true);
      // Radament's Book of Skill can be consumed while RewardPending (0x02) is
      // still waiting for Atma's vendor-discount dialogue (0x01).
      if (
        preserved &&
        (key === "radament" && selected
          ? Boolean(old & 3)
          : Boolean(old & (key === "anya" ? 0x80 : 1)) === selected)
      )
        continue;
      const next = selected
        ? (old | 0x1001 | (key === "anya" ? 0x80 : 0)) & ~2
        : preserved
          ? old & ~(1 | (key === "anya" ? 0x80 : 0))
          : 0;
      view.setUint16(start + offset, next, true);
    }
    // Anya's resistance reward is applied by the game from the consumed-scroll
    // bit, independently of the quest's reward-granted bit.
    if (!preserved && build.quests[difficulty as keyof PlannerBuild["quests"]].anya)
      view.setUint16(start + 74, view.getUint16(start + 74, true) | 0x80, true);
    // Shenk is defeated independently of redeeming Larzuk's socket reward.
    // Preserve untouched imported quests, including an unfinished Shenk quest.
    const available = build.socketRewards[difficulty as keyof PlannerBuild["quests"]];
    const old = view.getUint16(start + larzukOffset, true);
    if (!preserved || available !== (Boolean(old & 2) && !(old & 1)))
      view.setUint16(
        start + larzukOffset,
        available ? (old | 0x1002) & ~1 : (old | 0x1001) & ~2,
        true
      );
  }
  return bytes;
}
