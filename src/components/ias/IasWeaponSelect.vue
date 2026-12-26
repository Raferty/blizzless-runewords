<template>
  <div ref="root" class="ias-weapon-select" :data-state="isOpen ? 'open' : 'closed'">
    <button
      :id="id ?? selectId"
      ref="trigger"
      class="ias-weapon-select__trigger"
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      :aria-expanded="isOpen"
      :aria-controls="isOpen ? dropdownId : undefined"
      :aria-label="ariaLabel"
      @click="toggleOpen"
      @keydown="handleTriggerKeydown"
    >
      <span class="ias-weapon-select__selected">
        <span class="ias-weapon-select__name">{{ selectedLabel }}</span>
        <span
          v-if="selectedWeapon"
          class="ias-wsm-pill"
          :class="wsmClass(selectedWeapon.wsm)"
        >
          {{ formatWsm(selectedWeapon.wsm) }}
        </span>
      </span>
      <UiIcon name="chevron-down" :size="14" class="ias-weapon-select__chevron" />
    </button>

    <Teleport to="body">
      <div
        v-if="isOpen"
        :id="dropdownId"
        ref="panel"
        class="ias-weapon-select__dropdown"
        :style="floatingStyle"
      >
        <div class="ias-weapon-select__search">
          <UiIcon name="search" :size="14" class="ias-weapon-select__search-icon" />
          <input
            ref="searchInput"
            v-model="query"
            type="text"
            class="ias-weapon-select__search-input"
            :placeholder="t('Поиск оружия или типа…', 'Search weapon or type…')"
            @keydown="handleSearchKeydown"
          />
          <button
            v-if="query"
            type="button"
            class="ias-weapon-select__clear"
            :aria-label="t('Очистить', 'Clear')"
            @click="query = ''"
          >
            <UiIcon name="close" :size="12" />
          </button>
        </div>

        <ul ref="listRef" class="ias-weapon-select__list" role="listbox">
          <li
            v-for="(weapon, index) in filteredWeapons"
            :key="weapon.name"
            class="ias-weapon-select__option"
            :class="{
              'ias-weapon-select__option--highlighted': index === activeIndex,
            }"
            role="option"
            :aria-selected="weapon.name === modelValue"
            @pointermove="activeIndex = index"
            @pointerdown.prevent
            @click="selectWeapon(weapon)"
          >
            <span class="ias-weapon-select__option-main">
              <span class="ias-weapon-select__option-name">{{
                displayWeaponName(weapon)
              }}</span>
              <span class="ias-weapon-select__option-meta">{{
                itemClassLabel(weapon.itemClass)
              }}</span>
            </span>
            <span class="ias-weapon-select__option-right">
              <span class="ias-wsm-pill" :class="wsmClass(weapon.wsm)">
                {{ formatWsm(weapon.wsm) }}
              </span>
              <UiIcon
                v-if="weapon.name === modelValue"
                name="check"
                :size="14"
                class="ias-weapon-select__check"
              />
            </span>
          </li>
          <li v-if="!filteredWeapons.length" class="ias-weapon-select__empty">
            {{ t("Оружие не найдено", "No weapons found") }}
          </li>
        </ul>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  watch,
  type CSSProperties,
} from "vue";
import UiIcon from "@/components/ui/UiIcon.vue";
import { IAS_ITEM_CLASS_LABELS } from "@/shared/ias-data";
import { useInfoStore } from "@/store";
import { useText } from "@/composables/useText";
import type { IasItemClass, IasWeapon } from "@/types/ias";

const props = defineProps<{
  modelValue: string;
  weapons: readonly IasWeapon[];
  id?: string;
  ariaLabel?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const info = useInfoStore();
const t = useText();
const selectId = useId();
const dropdownId = `${selectId}-listbox`;

const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const listRef = ref<HTMLElement | null>(null);
const searchInput = ref<HTMLInputElement | null>(null);

const isOpen = ref(false);
const query = ref("");
const activeIndex = ref(0);
const floatingStyle = ref<CSSProperties>({});

const selectedWeapon = computed(() =>
  props.weapons.find((w) => w.name === props.modelValue)
);

const displayWeaponName = (weapon: IasWeapon) =>
  weapon.name === "None" ? t("Без оружия (None)", "None (Unarmed)") : weapon.name;

const selectedLabel = computed(() =>
  selectedWeapon.value ? displayWeaponName(selectedWeapon.value) : props.modelValue
);

const itemClassLabel = (itemClass: IasItemClass) =>
  IAS_ITEM_CLASS_LABELS[itemClass][info.currentLang];

const formatWsm = (wsm: number) => `[${wsm > 0 ? `+${wsm}` : wsm}]`;

const wsmClass = (wsm: number) => {
  if (wsm <= -20) return "ias-wsm-pill--fast";
  if (wsm < 0) return "ias-wsm-pill--quick";
  if (wsm > 0) return "ias-wsm-pill--slow";
  return "ias-wsm-pill--neutral";
};

const filteredWeapons = computed(() => {
  const needle = query.value.trim().toLowerCase();
  if (!needle) return props.weapons;
  return props.weapons.filter((weapon) => {
    const classLabel = IAS_ITEM_CLASS_LABELS[weapon.itemClass];
    return (
      weapon.name.toLowerCase().includes(needle) ||
      classLabel.en.toLowerCase().includes(needle) ||
      classLabel.ru.toLowerCase().includes(needle) ||
      String(weapon.wsm).includes(needle)
    );
  });
});

function positionDropdown() {
  if (!trigger.value) return;
  const rect = trigger.value.getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = window.innerHeight;
  const width = Math.min(Math.max(rect.width, 280), viewportWidth - 16);
  const spaceBelow = viewportHeight - rect.bottom - 12;
  const spaceAbove = rect.top - 12;
  const desiredHeight = 320;
  const above = spaceBelow < 220 && spaceAbove > spaceBelow;
  floatingStyle.value = {
    left: `${Math.max(8, Math.min(rect.left, viewportWidth - width - 8))}px`,
    width: `${width}px`,
    maxHeight: `${Math.max(160, Math.min(desiredHeight, above ? spaceAbove : spaceBelow))}px`,
    top: above ? undefined : `${rect.bottom + 6}px`,
    bottom: above ? `${viewportHeight - rect.top + 6}px` : undefined,
  };
}

function revealActive() {
  const list = listRef.value;
  const option = list?.querySelectorAll<HTMLElement>("[role=option]")[activeIndex.value];
  if (!list || !option) return;
  const listRect = list.getBoundingClientRect();
  const optionRect = option.getBoundingClientRect();
  if (optionRect.top < listRect.top) list.scrollTop += optionRect.top - listRect.top;
  else if (optionRect.bottom > listRect.bottom) {
    list.scrollTop += optionRect.bottom - listRect.bottom;
  }
}

function open() {
  query.value = "";
  const idx = props.weapons.findIndex((w) => w.name === props.modelValue);
  activeIndex.value = idx >= 0 ? idx : 0;
  positionDropdown();
  isOpen.value = true;
  nextTick(() => {
    searchInput.value?.focus({ preventScroll: true });
    revealActive();
  });
}

function close(restoreFocus = true) {
  isOpen.value = false;
  query.value = "";
  if (restoreFocus) trigger.value?.focus({ preventScroll: true });
}

function toggleOpen() {
  if (isOpen.value) close();
  else open();
}

function selectWeapon(weapon: IasWeapon) {
  emit("update:modelValue", weapon.name);
  close();
}

function handleTriggerKeydown(event: KeyboardEvent) {
  if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
    event.preventDefault();
    if (!isOpen.value) open();
  }
}

function handleSearchKeydown(event: KeyboardEvent) {
  const len = filteredWeapons.value.length;
  if (event.key === "Escape") {
    event.preventDefault();
    close();
  } else if (event.key === "ArrowDown" && len > 0) {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % len;
    nextTick(revealActive);
  } else if (event.key === "ArrowUp" && len > 0) {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + len - 1) % len;
    nextTick(revealActive);
  } else if (event.key === "Enter" && len > 0) {
    event.preventDefault();
    const chosen = filteredWeapons.value[activeIndex.value];
    if (chosen) selectWeapon(chosen);
  } else if (event.key === "Tab") {
    close(false);
  }
}

watch(query, () => {
  activeIndex.value = 0;
});

function onPointerDown(event: PointerEvent) {
  if (!isOpen.value) return;
  const target = event.target as Node | null;
  if (target && (root.value?.contains(target) || panel.value?.contains(target))) return;
  close(false);
}

function onViewportChange(event: Event) {
  if (
    !isOpen.value ||
    (event.target instanceof Node && panel.value?.contains(event.target))
  ) {
    return;
  }
  positionDropdown();
}

onMounted(() => {
  document.addEventListener("pointerdown", onPointerDown, true);
  window.addEventListener("resize", onViewportChange);
  window.addEventListener("scroll", onViewportChange, true);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onPointerDown, true);
  window.removeEventListener("resize", onViewportChange);
  window.removeEventListener("scroll", onViewportChange, true);
});
</script>

<style scoped lang="scss">
.ias-weapon-select {
  min-width: 0;
}

.ias-weapon-select__trigger {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 38px;
  padding: 6px 10px;
  font-size: 13px;
  color: var(--color-text);
  text-align: left;
  background: #171f27;
  border: 1px solid #2d3b48;
  border-radius: 7px;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.ias-weapon-select__trigger:hover {
  background: #1c2630;
  border-color: #4b6479;
}

.ias-weapon-select[data-state="open"] .ias-weapon-select__trigger {
  border-color: var(--color-accent);
}

.ias-weapon-select__selected {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.ias-weapon-select__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ias-weapon-select__chevron {
  flex-shrink: 0;
  color: var(--color-muted);
  transition: transform 0.15s ease;
}

.ias-weapon-select[data-state="open"] .ias-weapon-select__chevron {
  transform: rotate(180deg);
}

.ias-weapon-select__dropdown {
  position: fixed;
  z-index: 12000;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--color-text);
  background: #131a21;
  border: 1px solid #354758;
  border-radius: 9px;
  box-shadow: 0 18px 40px rgb(0 0 0 / 65%);
}

.ias-weapon-select__search {
  position: relative;
  display: flex;
  align-items: center;
  padding: 8px;
  border-bottom: 1px solid #24303c;
}

.ias-weapon-select__search-icon {
  position: absolute;
  left: 17px;
  color: var(--color-muted);
}

.ias-weapon-select__search-input {
  width: 100%;
  height: 32px;
  padding: 0 28px 0 30px;
  font-size: 12px;
  color: var(--color-text);
  background: #0c1116;
  border: 1px solid #2b3844;
  border-radius: 6px;
}

.ias-weapon-select__search-input:focus {
  outline: none;
  border-color: var(--color-accent);
}

.ias-weapon-select__clear {
  position: absolute;
  right: 13px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  color: var(--color-muted);
  background: transparent;
  border: 0;
}

.ias-weapon-select__clear:hover {
  color: var(--color-text);
  background: transparent;
}

.ias-weapon-select__list {
  flex: 1;
  padding: 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
  list-style: none;
  scrollbar-color: #465a6b #131a21;
  scrollbar-width: thin;
}

.ias-weapon-select__option {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 7px 9px;
  font-size: 12px;
  cursor: pointer;
  border-radius: 6px;
}

.ias-weapon-select__option--highlighted {
  background: #202f3c;
}

.ias-weapon-select__option[aria-selected="true"] {
  color: #ffe866;
  background: rgb(255 232 102 / 11%);
}

.ias-weapon-select__option-main {
  display: flex;
  gap: 8px;
  align-items: baseline;
  min-width: 0;
}

.ias-weapon-select__option-name {
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
  white-space: nowrap;
}

.ias-weapon-select__option-meta {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--color-muted);
}

.ias-weapon-select__option-right {
  display: inline-flex;
  flex-shrink: 0;
  gap: 6px;
  align-items: center;
}

.ias-weapon-select__check {
  color: #ffe866;
}

.ias-weapon-select__empty {
  padding: 18px 12px;
  font-size: 12px;
  color: var(--color-muted);
  text-align: center;
}

.ias-wsm-pill {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  padding: 1px 6px;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  border-radius: 4px;
}

.ias-wsm-pill--fast {
  color: #6ee7b7;
  background: rgb(16 185 129 / 14%);
  border: 1px solid rgb(16 185 129 / 30%);
}

.ias-wsm-pill--quick {
  color: #7dd3fc;
  background: rgb(56 189 248 / 13%);
  border: 1px solid rgb(56 189 248 / 28%);
}

.ias-wsm-pill--neutral {
  color: #b4c2cf;
  background: rgb(148 163 184 / 12%);
  border: 1px solid rgb(148 163 184 / 24%);
}

.ias-wsm-pill--slow {
  color: #fbbf24;
  background: rgb(245 158 11 / 14%);
  border: 1px solid rgb(245 158 11 / 30%);
}
</style>
