import { MissingCraftSuffixError } from "@/utils/planner-game-save-error";
import { missingCraftWeaponAffixes } from "@/utils/planner-crafts";
import { describeImportError, type ImportIssue } from "@/utils/planner-import-error";
import { computed, ref, watch } from "vue";
import { defineStore } from "pinia";
import { plannerClasses, plannerSkills } from "@/shared/planner";
import {
  duplicateItem as duplicateGridItem,
  type ItemSource,
} from "@/utils/planner-item-movement";
import { stageStashItems } from "@/utils/planner-stash";
import { invalidEtherealItems, invalidItemEthereal } from "@/utils/planner-ethereal";
import {
  invalidUniqueSockets,
  invalidUniqueSocketItems,
} from "@/utils/planner-unique-sockets";
import { decodeSharedBuild } from "@/utils/planner-share";
import {
  canEquipColossalItem,
  colossalJewelConflicts,
  type ColossalOwner,
} from "@/utils/planner-sockets";
import {
  attributeBudget,
  addDefaultInventory,
  buildAtLevel,
  cloneBuild,
  createDefaultBuild,
  decodeBuild,
  mercenaryLevelCap,
  parseBuild,
  skillPlan,
  skillsAfterRemoval,
  spentAttributes,
  spentSkills,
} from "@/utils/planner";
import type {
  Attribute,
  EquipmentSlot,
  ClassId,
  PlannerBuild,
  PlannerSkill,
  SavedBuild,
  PlannerItem,
} from "@/types/planner";

const storageKey = "blizzless-planner-v1";
export const usePlannerStore = defineStore("planner", () => {
  const build = ref(createDefaultBuild());
  const drafts = ref<Partial<Record<ClassId, PlannerBuild>>>({});
  const saved = ref<SavedBuild[]>([]);
  const message = ref("");
  const importIssue = ref<ImportIssue>();
  const storageAvailable = ref(true);
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (raw) {
      for (const character of plannerClasses) {
        if (raw.drafts?.[character.id]) {
          try {
            const draft = parseBuild(raw.drafts[character.id]);
            if (draft.classId === character.id) {
              if (!raw.defaultInventoryVersion) addDefaultInventory(draft);
              drafts.value[character.id] = draft;
            }
          } catch {
            /* Keep other valid drafts. */
          }
        }
      }
      if (Array.isArray(raw.saved)) {
        for (const entry of raw.saved.slice(0, 50)) {
          try {
            if (typeof entry.id !== "string" || typeof entry.savedAt !== "string")
              continue;
            saved.value.push({
              id: entry.id,
              savedAt: entry.savedAt,
              build: parseBuild(entry.build),
            });
          } catch {
            /* Ignore invalid entries without discarding valid builds. */
          }
        }
      }
      const active = plannerClasses.find((character) => character.id === raw.active)?.id;
      build.value = cloneBuild((active && drafts.value[active]) || createDefaultBuild());
    }
  } catch {
    storageAvailable.value = false;
  }
  let persistTimer: ReturnType<typeof setTimeout> | undefined;
  function persist() {
    if (persistTimer !== undefined) {
      clearTimeout(persistTimer);
      persistTimer = undefined;
    }
    try {
      drafts.value[build.value.classId] = cloneBuild(build.value);
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          active: build.value.classId,
          defaultInventoryVersion: 1,
          drafts: drafts.value,
          saved: saved.value,
        })
      );
      storageAvailable.value = true;
    } catch {
      storageAvailable.value = false;
    }
  }
  const canDebounce =
    typeof window !== "undefined" && typeof window.addEventListener === "function";
  function schedulePersist() {
    if (!canDebounce) {
      persist();
      return;
    }
    if (persistTimer !== undefined) clearTimeout(persistTimer);
    persistTimer = setTimeout(persist, 250);
  }
  if (canDebounce) {
    const flushPending = () => {
      if (persistTimer !== undefined) persist();
    };
    window.addEventListener("pagehide", flushPending);
    window.addEventListener("beforeunload", flushPending);
  }
  watch(build, schedulePersist, { deep: true });
  watch(saved, persist, { deep: true });
  const character = computed(() =>
    plannerClasses.find((c) => c.id === build.value.classId)!
  );
  const mercenaryLevelLimit = computed(() => mercenaryLevelCap(build.value.level));
  const colossalConflicts = computed(() => colossalJewelConflicts(build.value));
  const etherealConflicts = computed(() => invalidEtherealItems(build.value));
  const uniqueSocketConflicts = computed(() => invalidUniqueSocketItems(build.value));
  const craftWeaponConflicts = computed(() =>
    [
      ...Object.values(build.value.equipment),
      ...Object.values(build.value.mercenary.equipment),
      ...build.value.charms,
      ...build.value.stash,
    ].filter(
      (item): item is PlannerItem => !!item && !!missingCraftWeaponAffixes(item).length
    )
  );
  function equipItem(owner: ColossalOwner, slot: EquipmentSlot, item: PlannerItem) {
    if (missingCraftWeaponAffixes(item).length) {
      message.value = "craftAffixes";
      return false;
    }
    if (invalidUniqueSockets(item)) {
      message.value = "uniqueSockets";
      return false;
    }
    if (invalidItemEthereal(item)) {
      message.value = "etherealUnique";
      return false;
    }
    if (!canEquipColossalItem(build.value, owner, slot, item)) {
      message.value = "colossalLimit";
      return false;
    }
    if (owner === "hero") build.value.equipment[slot] = item;
    else {
      if (!["head", "armor", "mainHand", "offHand"].includes(slot)) return false;
      build.value.mercenary.equipment[slot as "head" | "armor" | "mainHand" | "offHand"] =
        item;
    }
    return true;
  }
  function setMercenaryLevel(level: number) {
    if (Number.isInteger(level) && level >= 1)
      build.value.mercenary.level = Math.min(level, mercenaryLevelLimit.value);
  }
  function selectClass(classId: ClassId) {
    drafts.value[build.value.classId] = cloneBuild(build.value);
    build.value = cloneBuild(drafts.value[classId] ?? createDefaultBuild(classId));
    persist();
  }
  function resetCharacter() {
    const next = createDefaultBuild(build.value.classId);
    next.level = 90;
    next.difficulty = "normal";
    next.hardcore = build.value.hardcore;
    if (build.value.gameSave) next.gameSave = { ...build.value.gameSave };
    next.mercenary.level = 90;
    build.value = next;
    message.value = "reset";
    persist();
  }
  function duplicateItem(source: ItemSource) {
    const copied = duplicateGridItem(build.value, source);
    message.value = copied ? "cloned" : "cloneFull";
    return copied;
  }
  function updateConfiguration(change: (next: PlannerBuild) => void) {
    const next = cloneBuild(build.value);
    change(next);
    try {
      build.value = parseBuild(next);
      return true;
    } catch {
      message.value = "budget";
      return false;
    }
  }
  function setLevel(level: number) {
    try {
      const next = buildAtLevel(build.value, level);
      const refunded =
        spentSkills(next) < spentSkills(build.value) ||
        spentAttributes(next) < spentAttributes(build.value);
      build.value = next;
      message.value = refunded ? "levelAdjusted" : "";
      return true;
    } catch {
      message.value = "invalidLevel";
      return false;
    }
  }
  function changeAttribute(key: Attribute, delta: number) {
    const available = attributeBudget(build.value) - spentAttributes(build.value);
    build.value.attributes[key] +=
      delta > 0
        ? Math.min(delta, available)
        : -Math.min(-delta, build.value.attributes[key]);
  }
  function addSkill(skill: PlannerSkill, maximum = false) {
    let plan = skillPlan(build.value, skill);
    while (plan) {
      for (const id of plan) build.value.skills[id] = (build.value.skills[id] ?? 0) + 1;
      if (!maximum) break;
      plan = skillPlan(build.value, skill);
    }
  }
  function removeSkill(id: number, all = false) {
    build.value.skills = skillsAfterRemoval(build.value, id, all);
  }
  function resetSkillTree(tree: number) {
    if (![0, 1, 2].includes(tree)) return;
    let skills = build.value.skills;
    for (const skill of plannerSkills)
      if (skill.classId === build.value.classId && skill.tree === tree)
        skills = skillsAfterRemoval({ ...build.value, skills }, skill.id, true);
    build.value.skills = skills;
  }
  function addStashItems(items: PlannerItem[]) {
    const stash = stageStashItems(build.value, items);
    if (!stash) return false;
    build.value.stash = stash;
    return true;
  }
  function saveBuild() {
    if (saved.value.length >= 50) {
      message.value = "limit";
      return;
    }
    saved.value.unshift({
      id: crypto.randomUUID(),
      savedAt: new Date().toISOString(),
      build: cloneBuild(build.value),
    });
    message.value = "saved";
  }
  function loadBuild(value: unknown) {
    try {
      const next = parseBuild(value);
      drafts.value[build.value.classId] = cloneBuild(build.value);
      build.value = next;
      importIssue.value = undefined;
      message.value = "loaded";
      return true;
    } catch (error) {
      reportImportError(error);
      return false;
    }
  }
  function reportImportError(error: unknown) {
    importIssue.value = describeImportError(error);
    message.value =
      error instanceof MissingCraftSuffixError ? "missingCraftSuffix" : "invalid";
  }
  let loadingSharedHash = "";
  async function loadSharedHash() {
    const hash = window.location.hash;
    const encoded = new URLSearchParams(hash.split("?")[1] ?? "").get("build");
    if (!encoded || hash === loadingSharedHash) return;
    loadingSharedHash = hash;
    try {
      const shared = encoded.startsWith("gz1.")
        ? await decodeSharedBuild(encoded)
        : decodeBuild(encoded);
      if (window.location.hash !== hash) return;
      if (loadBuild(shared)) {
        // Once imported, the draft should survive edits and a page reload.
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}#/planner`
        );
      }
    } catch (error) {
      reportImportError(error);
    } finally {
      if (loadingSharedHash === hash) loadingSharedHash = "";
    }
  }
  return {
    build,
    character,
    mercenaryLevelLimit,
    colossalConflicts,
    etherealConflicts,
    uniqueSocketConflicts,
    craftWeaponConflicts,
    equipItem,
    drafts,
    saved,
    message,
    importIssue,
    storageAvailable,
    selectClass,
    resetCharacter,
    duplicateItem,
    updateConfiguration,
    setLevel,
    setMercenaryLevel,
    changeAttribute,
    addSkill,
    removeSkill,
    resetSkillTree,
    addStashItems,
    saveBuild,
    loadBuild,
    reportImportError,
    loadSharedHash,
  };
});
