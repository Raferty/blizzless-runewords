<template>
  <PlannerPanel
    class="planner-stash-panel planner-stash-page planner-shared-stash-page"
    :title="t('Общий сундук', 'Shared Stash')"
  >
    <template #actions>
      <span v-if="pages.length" class="planner-muted">
        {{ t("Всего предметов", "Total items") }}: {{ totalItems }}
      </span>
      <button type="button" @click="$emit('import')">
        {{
          store.build.sharedStashData
            ? t("Загрузить другой .d2i", "Load another .d2i")
            : t("Импортировать .d2i", "Import .d2i")
        }}
      </button>
    </template>
    <div class="planner-stash-body">
      <div v-if="!store.build.sharedStashData" class="planner-empty">
        <PlannerIcon name="shield" />
        <p>
          {{
            t(
              "Загрузите файл общего сундука (.d2i), чтобы просматривать вкладки и копировать предметы в сборку. Старые файлы v99 автоматически конвертируются в v105.",
              "Import a shared stash file (.d2i) to browse its tabs and copy items into your build. Legacy v99 files are automatically converted to v105."
            )
          }}
        </p>
        <button type="button" class="planner-primary" @click="$emit('import')">
          {{ t("Импортировать .d2i", "Import .d2i") }}
        </button>
      </div>
      <p v-else-if="!nativeGame" role="status" class="planner-help">
        {{ t("Загружаю общий сундук…", "Loading shared stash…") }}
      </p>
      <p v-else-if="readError" role="alert" class="planner-error">
        {{
          t(
            "Не удалось прочитать вкладки загруженного .d2i.",
            "Could not read the tabs of the loaded .d2i file."
          )
        }}
      </p>
      <template v-else-if="currentPage">
        <div
          class="planner-shared-stash-tabs"
          role="tablist"
          :aria-label="t('Вкладки общего сундука', 'Shared stash tabs')"
        >
          <button
            v-for="page in pages"
            :key="page.index"
            type="button"
            role="tab"
            :aria-selected="activeTab === page.index"
            :aria-pressed="activeTab === page.index"
            @click="activeTab = page.index"
          >
            {{ page.index + 1 }}
            <small v-if="page.items.length">{{ page.items.length }}</small>
          </button>
        </div>
        <div class="planner-shared-stash-meta">
          <span>
            {{ t("Вкладка", "Tab") }} {{ currentPage.index + 1 }} ·
            {{ t("предметов", "items") }}: <strong>{{ currentPage.items.length }}</strong>
          </span>
          <span class="planner-shared-stash-gold">
            {{ t("Золото", "Gold") }}:
            <strong>{{ formatGold(currentPage.gold) }}</strong>
          </span>
        </div>
        <div
          class="planner-stash-grid planner-shared-stash-grid"
          :style="{
            gridTemplateColumns: `repeat(${stashSize.columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${stashSize.rows}, minmax(0, 1fr))`,
            aspectRatio: `${stashSize.columns} / ${stashSize.rows}`,
            backgroundSize: `${100 / stashSize.columns}% ${100 / stashSize.rows}%`,
          }"
          :aria-label="`${t('Общий сундук, вкладка', 'Shared stash, tab')} ${currentPage.index + 1}`"
        >
          <div
            v-for="cell in layout.emptyCells"
            :key="`cell-${cell}`"
            class="planner-stash-cell"
            :style="{
              gridColumn: (cell % stashSize.columns) + 1,
              gridRow: Math.floor(cell / stashSize.columns) + 1,
            }"
          />
          <PlannerItemSlot
            v-for="entry in layout.placed"
            :key="`${currentPage.index}-${entry.index}`"
            class="planner-stash-slot"
            readonly
            :style="{
              gridColumn: `${entry.x + 1} / span ${entry.size[0]}`,
              gridRow: `${entry.y + 1} / span ${entry.size[1]}`,
            }"
            :item="entry.item"
            :requirements="requirements(entry.item)"
            :capacity="entry.size"
            :aria-label="entry.item.name"
            @click="copyToPersonalStash(entry.item)"
          />
        </div>
        <template v-if="layout.unplaced.length">
          <p class="planner-help">
            {{ t("Предметы без позиции на сетке:", "Items without a grid position:") }}
          </p>
          <div
            v-for="entry in layout.unplaced"
            :key="entry.index"
            class="planner-stash-item"
          >
            <button
              type="button"
              class="planner-item-name"
              :data-quality="entry.item.quality"
              @click="copyToPersonalStash(entry.item)"
            >
              {{ entry.item.name }}
            </button>
          </div>
        </template>
        <p v-if="copyMessage" role="status" class="planner-help">{{ copyMessage }}</p>
        <p class="planner-help">
          {{
            t(
              "Нажмите на предмет, чтобы скопировать его в личный сундук персонажа. Исходный .d2i остаётся без изменений.",
              "Click an item to copy it into your character's personal stash. The original .d2i remains unchanged."
            )
          }}
        </p>
      </template>
    </div>
  </PlannerPanel>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import PlannerPanel from "./PlannerPanel.vue";
import PlannerItemSlot from "./PlannerItemSlot.vue";
import PlannerIcon from "./PlannerIcon.vue";
import { usePlannerStore } from "@/store/planner";
import { useInfoStore } from "@/store";
import { useText } from "@/composables/useText";
import { usePlannerGameData } from "@/composables/usePlannerGameData";
import { useItemRequirements } from "@/composables/useItemRequirements";
import { plannerItemDimensions } from "@/utils/planner-item-art";
import { layoutStashItems, stashSize } from "@/utils/planner-stash";
import { inventoryItemSize } from "@/utils/planner-item-movement";
import type { SharedStashPage } from "@/utils/planner-game-save";
import type { PlannerItem } from "@/types/planner";

defineEmits<{ import: [] }>();
const store = usePlannerStore();
const info = useInfoStore();
const t = useText();
const nativeGame = usePlannerGameData();
const requirements = useItemRequirements();
const activeTab = ref(0);
const copyMessage = ref("");

function decodeBase64(encoded: string) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const decoded = computed<{ pages: SharedStashPage[]; error: boolean }>(() => {
  const encoded = store.build.sharedStashData;
  const native = nativeGame.value;
  if (!encoded || !native) return { pages: [], error: false };
  try {
    return {
      pages: native.readSharedStash(decodeBase64(encoded), store.build.classId),
      error: false,
    };
  } catch {
    return { pages: [], error: true };
  }
});

const pages = computed(() => decoded.value.pages);
const readError = computed(() => decoded.value.error);
const totalItems = computed(() =>
  pages.value.reduce((sum, page) => sum + page.items.length, 0)
);

watch(
  () => [store.build.sharedStashData, pages.value.length] as const,
  () => {
    copyMessage.value = "";
    const firstFilled = pages.value.find((page) => page.items.length > 0)?.index;
    activeTab.value = firstFilled ?? 0;
  },
  { immediate: true }
);

const currentPage = computed(() => pages.value[activeTab.value] ?? pages.value[0]);

const layout = computed(() => {
  const page = currentPage.value;
  if (!page) return { placed: [], unplaced: [], emptyCells: [] };
  const { occupied, positions } = layoutStashItems(
    page.items.map((item) => ({
      size: plannerItemDimensions(item) ?? inventoryItemSize(item),
      position: item.stashPosition,
    }))
  );
  const placed: {
    item: PlannerItem;
    index: number;
    size: [number, number];
    x: number;
    y: number;
  }[] = [];
  const unplaced: { item: PlannerItem; index: number }[] = [];
  page.items.forEach((item, index) => {
    const size = plannerItemDimensions(item) ?? inventoryItemSize(item);
    const position = positions[index];
    if (size && position) placed.push({ item, index, size, ...position });
    else unplaced.push({ item, index });
  });
  const emptyCells = Array.from(
    { length: stashSize.columns * stashSize.rows },
    (_, i) => i
  ).filter((cell) => !occupied.has(cell));
  return { placed, unplaced, emptyCells };
});

function formatGold(gold: number) {
  return gold.toLocaleString(info.currentLang === "ru" ? "ru-RU" : "en-US");
}

function copyToPersonalStash(item: PlannerItem) {
  const copy: PlannerItem = structuredClone(item);
  delete copy.stashPosition;
  if (store.addStashItems([copy])) {
    copyMessage.value = t(
      `Скопировано в личный сундук: ${item.name}.`,
      `Copied to personal stash: ${item.name}.`
    );
  } else {
    copyMessage.value = t(
      "В личном сундуке недостаточно места для этого предмета.",
      "Not enough space in your personal stash for this item."
    );
  }
}
</script>
