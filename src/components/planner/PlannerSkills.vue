<template>
  <section
    class="planner-panel planner-skills-panel"
    :aria-label="t('Дерево навыков', 'Skill tree')"
  >
    <div class="planner-trees">
      <section
        v-for="treeIndex in treeOrder"
        :key="treeIndex"
        class="planner-tree"
        :style="{ '--class-color': store.character.color }"
      >
        <header class="planner-tree-head">
          <h4>{{ store.character.trees[treeIndex][lang] }}</h4>
          <div class="planner-tree-meta">
            <span
              :title="`${treePoints(treeIndex)} ${t('очков вложено', 'points spent')}`"
              >{{ treePoints(treeIndex) }}</span
            >
            <strong
              v-if="treeBonus(treeIndex) !== 0"
              class="planner-tree-bonus-badge"
              :title="t('от снаряжения', 'from equipment')"
              >{{ treeBonus(treeIndex) > 0 ? "+" : "" }}{{ treeBonus(treeIndex) }}</strong
            >
            <button
              type="button"
              class="planner-tree-reset"
              :disabled="!treePoints(treeIndex)"
              :aria-label="`${t('Сбросить ветку', 'Reset tree')}: ${store.character.trees[treeIndex][lang]}`"
              :title="t('Сбросить ветку', 'Reset tree')"
              @click="store.resetSkillTree(treeIndex)"
            >
              ×
            </button>
          </div>
        </header>
        <div class="planner-tree-body">
          <svg
            class="planner-tree-lines"
            viewBox="0 0 300 432"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <marker
                :id="`${uid}-arrow-${treeIndex}`"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M1 1.5L9 5L1 8.5Z" fill="#3a3f4a" />
              </marker>
              <marker
                :id="`${uid}-arrow-lit-${treeIndex}`"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M1 1.5L9 5L1 8.5Z" fill="#9a7e4f" />
              </marker>
            </defs>
            <line
              v-for="edge in edges(treeIndex)"
              :key="edge.key"
              :x1="edge.x1"
              :y1="edge.y1"
              :x2="edge.x2"
              :y2="edge.y2"
              :class="{ 'planner-tree-lines--learned': edge.learned }"
              :marker-end="`url(#${uid}-${edge.learned ? 'arrow-lit' : 'arrow'}-${treeIndex})`"
            />
          </svg>
          <div class="planner-tree-grid">
            <button
              v-for="skill in classSkills.filter((s) => s.tree === treeIndex)"
              :key="skill.id"
              type="button"
              class="planner-skill"
              :class="{
                'planner-skill--learned': store.build.skills[skill.id],
                'planner-skill--boosted': hasEquipmentBonus(skill),
                'planner-skill--selected':
                  selectedId !== undefined && selected?.id === skill.id,
                'planner-skill--locked': store.build.level < skill.requiredLevel,
                'planner-skill--fallback': !skillSprites[skill.id],
              }"
              :style="{
                gridColumn: skill.column,
                gridRow: skill.row,
              }"
              :aria-label="skillLabel(skill)"
              :aria-describedby="selected?.id === skill.id ? `${uid}-tooltip` : undefined"
              @pointerenter="hoverSkill(skill, $event)"
              @pointerleave="leaveSkill"
              @pointerdown="startGesture($event)"
              @focus="focusSkill(skill, $event)"
              @blur="blurSkill"
              @click="learn(skill, $event)"
              @contextmenu.prevent="remove(skill, $event)"
              @keydown.delete.prevent="changeSkill(skill, $event, false)"
            >
              <span class="planner-skill-frame">
                <span
                  v-if="skillSprites[skill.id]"
                  class="planner-skill-image planner-skill-image--sprite"
                  :style="{ backgroundImage: `url('${base}${skillSprites[skill.id]}')` }"
                  aria-hidden="true"
                />
                <img
                  v-else
                  class="planner-skill-image"
                  :src="`${base}${skill.icon}`"
                  alt=""
                  width="44"
                  height="44"
                />
              </span>
              <span class="planner-skill-name sr-only">{{ skill.name[lang] }}</span>
              <span class="planner-skill-rank">{{ skillRank(skill) || "" }}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
    <div class="planner-skill-toolbar">
      <p>
        <kbd>CTRL</kbd> {{ t("+ клик — 5", "+ click — 5") }}<br /><kbd>SHIFT</kbd>
        {{ t("+ клик — максимум", "+ click — max") }}<br /><kbd>{{
          t("ПКМ", "RMB")
        }}</kbd>
        {{ t("−1 очко", "−1 point") }}<br /><kbd>CTRL</kbd>
        {{ t("базовые уровни", "base skill levels") }}
      </p>
      <div>
        <span
          class="planner-required-level"
          :title="
            t(
              'Уровень для этого распределения навыков',
              'Level required for this skill allocation'
            )
          "
        >
          {{ t("Требуемый уровень", "Required level") }}:
          <strong>{{ requiredSkillLevel(store.build) }}</strong>
        </span>
        <strong
          >{{ t("Свободных очков", "Remaining points") }}:
          {{ skillBudget(store.build) - spentSkills(store.build) }}</strong
        ><button @click="store.build.skills = {}">
          <UiIcon name="reset" /> {{ t("Сбросить навыки", "Reset skills") }}
        </button>
      </div>
    </div>
    <PlannerSkillTooltip
      v-if="selected"
      :id="`${uid}-tooltip`"
      :skill="selected"
      :rank="store.build.skills[selected.id] ?? 0"
      :bonus="skillBonus(selected)"
      :can-learn="!!skillPlan(store.build, selected)"
      :interactive="tooltipMode === 'touch'"
      :anchor="tooltipAnchor"
      @close="closeTooltip"
    />
  </section>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from "vue";
import UiIcon from "@/components/ui/UiIcon.vue";
import PlannerSkillTooltip from "./PlannerSkillTooltip.vue";
import { useInfoStore } from "@/store";
import { usePlannerStore } from "@/store/planner";
import { usePlannerGameData } from "@/composables/usePlannerGameData";
import { useText } from "@/composables/useText";
import { plannerSkills } from "@/shared/planner";
import {
  buildStats,
  requiredSkillLevel,
  skillPlan,
  skillBudget,
  spentSkills,
} from "@/utils/planner";
import type { PlannerSkill } from "@/types/planner";
import { wowheadSkillSprite } from "@/utils/planner-skill-art";
const store = usePlannerStore();
const info = useInfoStore();
const t = useText();
const lang = computed(() => info.currentLang);
const selectedId = ref<number>();
const showBaseRanks = ref(false);
const tooltipMode = ref<"pointer" | "keyboard" | "touch">("pointer");
const tooltipAnchor = ref({ left: 0, right: 0, top: 0, bottom: 0 });
let pointerType = "mouse";
const uid = useId().replace(/[^a-z0-9]/gi, "");
const treeOrder = computed(() =>
  store.build.classId === "warlock" ? [0, 1, 2] : [2, 1, 0]
);
const classSkills = computed(() =>
  plannerSkills.filter((s) => s.classId === store.build.classId)
);
const skillSprites = computed(() =>
  Object.fromEntries(
    classSkills.value.map((skill) => [skill.id, wowheadSkillSprite(skill)])
  )
);
const selected = computed(() => classSkills.value.find((s) => s.id === selectedId.value));
const native = usePlannerGameData();
const stats = computed(() => buildStats(store.build, native.value));
const base = import.meta.env.BASE_URL;
const treeBonus = (tree: number) =>
  stats.value.skillBonus + stats.value.treeBonuses[tree];
const skillBonus = (skill: PlannerSkill) =>
  treeBonus(skill.tree) + (stats.value.socketSkillBonuses[skill.id] ?? 0);
function skillRank(skill: PlannerSkill) {
  const rank = store.build.skills[skill.id] ?? 0;
  return rank + (rank && !showBaseRanks.value ? skillBonus(skill) : 0);
}
function hasEquipmentBonus(skill: PlannerSkill) {
  return skillRank(skill) > (store.build.skills[skill.id] ?? 0);
}
function skillLabel(skill: PlannerSkill) {
  const rank = store.build.skills[skill.id] ?? 0;
  const name = skill.name[lang.value];
  return hasEquipmentBonus(skill)
    ? `${name}: ${skillRank(skill)} (${t("вложено очков", "base skill level")}: ${rank}/${skill.maxPoints}, +${skillBonus(skill)} ${t("от снаряжения", "from equipment")})`
    : `${name}: ${skillRank(skill)}/${skill.maxPoints}`;
}
const treePoints = (tree: number) =>
  classSkills.value
    .filter((s) => s.tree === tree)
    .reduce((sum, s) => sum + (store.build.skills[s.id] ?? 0), 0);
function inspectSkill(
  skill: PlannerSkill,
  event: Event,
  mode: "pointer" | "keyboard" | "touch"
) {
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
  tooltipAnchor.value = {
    left: bounds.left,
    right: bounds.right,
    top: bounds.top,
    bottom: bounds.bottom,
  };
  tooltipMode.value = mode;
  selectedId.value = skill.id;
}
function hoverSkill(skill: PlannerSkill, event: PointerEvent) {
  if (event.pointerType !== "touch") inspectSkill(skill, event, "pointer");
}
function focusSkill(skill: PlannerSkill, event: FocusEvent) {
  if ((event.currentTarget as HTMLElement).matches(":focus-visible"))
    inspectSkill(skill, event, "keyboard");
}
function leaveSkill() {
  if (tooltipMode.value === "pointer") closeTooltip();
}
function blurSkill() {
  if (tooltipMode.value === "keyboard") closeTooltip();
}
function closeTooltip() {
  selectedId.value = undefined;
}
let primaryDown = false;
let controlHandled = false;
function startGesture(event: PointerEvent) {
  pointerType = event.pointerType;
  primaryDown = event.button === 0;
  controlHandled = false;
}
function changeSkill(
  skill: PlannerSkill,
  event: MouseEvent | KeyboardEvent,
  add: boolean
) {
  const steps = event.ctrlKey && !event.shiftKey ? 5 : 1;
  for (let i = 0; i < steps; i++) {
    if (add) store.addSkill(skill, event.shiftKey);
    else store.removeSkill(skill.id, event.shiftKey);
  }
}
function learn(skill: PlannerSkill, event: MouseEvent) {
  if (event.ctrlKey && event.detail && controlHandled) return;
  if (event.ctrlKey && event.detail) controlHandled = true;
  changeSkill(skill, event, true);
  inspectSkill(
    skill,
    event,
    event.detail === 0 ? "keyboard" : pointerType === "touch" ? "touch" : "pointer"
  );
}
function remove(skill: PlannerSkill, event: MouseEvent) {
  if (event.ctrlKey && controlHandled) return;
  if (event.ctrlKey) controlHandled = true;
  changeSkill(skill, event, event.ctrlKey && primaryDown);
  inspectSkill(skill, event, "pointer");
}
function keyDown(event: KeyboardEvent) {
  if (event.key === "Control") showBaseRanks.value = true;
  if (event.key === "Escape") closeTooltip();
}
function keyUp(event: KeyboardEvent) {
  if (event.key === "Control") showBaseRanks.value = false;
}
function windowBlur() {
  showBaseRanks.value = false;
  closeTooltip();
}
function scrollOrResize(event: Event) {
  if (
    !(event.target instanceof Element) ||
    !event.target.closest(".planner-skill-tooltip")
  )
    closeTooltip();
}
function outsidePointer(event: PointerEvent) {
  if (
    !(event.target instanceof Element) ||
    !event.target.closest(".planner-skill, .planner-skill-tooltip")
  )
    closeTooltip();
}
watch(() => store.build.classId, closeTooltip);
onMounted(() => {
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);
  window.addEventListener("blur", windowBlur);
  window.addEventListener("scroll", scrollOrResize, true);
  window.addEventListener("resize", scrollOrResize);
  window.addEventListener("pointerdown", outsidePointer);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", keyDown);
  window.removeEventListener("keyup", keyUp);
  window.removeEventListener("blur", windowBlur);
  window.removeEventListener("scroll", scrollOrResize, true);
  window.removeEventListener("resize", scrollOrResize);
  window.removeEventListener("pointerdown", outsidePointer);
});
function edges(tree: number) {
  const cx = (c: number) => 8 + (c - 0.5) * (284 / 3);
  const cy = (r: number) => 8 + (r - 0.5) * (416 / 6);
  return classSkills.value
    .filter((s) => s.tree === tree)
    .flatMap((skill) =>
      skill.requires.flatMap((id) => {
        const parent = classSkills.value.find((s) => s.id === id);
        if (!parent || parent.tree !== tree) return [];
        const x1 = cx(parent.column);
        const y1 = cy(parent.row);
        const x2 = cx(skill.column);
        const y2 = cy(skill.row);
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        return [
          {
            key: `${id}-${skill.id}`,
            learned: !!store.build.skills[skill.id] && !!store.build.skills[parent.id],
            x1: x1 + (dx / len) * 25,
            y1: y1 + (dy / len) * 25,
            x2: x2 - (dx / len) * 29,
            y2: y2 - (dy / len) * 29,
          },
        ];
      })
    );
}
</script>
