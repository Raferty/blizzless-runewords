<template>
  <PlannerPanel
    class="planner-stash-panel planner-stash-page planner-shared-stash-page"
    :title="t('Общий сундук', 'Shared Stash')"
  >
    <template #actions>
      <span v-if="pages.length" class="planner-muted">
        {{ t("Всего предметов", "Total items") }}: {{ totalItems }}
      </span>
      <button
        v-if="pages.length"
        type="button"
        :disabled="transferring || !transferableSlots"
        :title="
          transferableSlots
            ? t(
                'Перенести руны, камни, эссенции, контейнеры и расходники с общих вкладок на вкладку «Материалы» (с учётом лимита 99 на ячейку)',
                'Move runes, gems, essences, containers and supplies from shared tabs into the Materials tab (up to 99 per slot)'
              )
            : t(
                'Нет подходящих ресурсов или все слоты материалов уже заполнены до 99',
                'No transferable materials or all matching material slots are already at 99'
              )
        "
        @click="transferMaterials"
      >
        {{ t("Перенести в материалы", "Move to Materials") }}
        <small v-if="transferableSlots">{{ transferableSlots }}</small>
      </button>
      <button type="button" @click="$emit('import')">
        {{
          store.build.sharedStashData
            ? t("Загрузить другой .d2i", "Load another .d2i")
            : t("Импортировать .d2i", "Import .d2i")
        }}
      </button>
      <button
        v-if="store.build.sharedStashData"
        type="button"
        :aria-label="t('Сбросить общий сундук', 'Clear shared stash')"
        :title="
          t(
            'Убрать загруженный .d2i из сборки (не будет добавлен при экспорте)',
            'Remove the loaded .d2i from this build (will not be included on export)'
          )
        "
        @click="clearSharedStash"
      >
        <UiIcon name="reset" />
        {{ t("Сбросить", "Clear") }}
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
        <p v-if="statusMessage" role="status" class="planner-help">{{ statusMessage }}</p>
        <p class="planner-help">
          {{
            t(
              "Нажмите на предмет, чтобы скопировать его в личный сундук персонажа. Кнопка «Перенести в материалы» перекладывает руны, камни, эссенции и содержимое контейнеров на вкладку «Материалы» (остаток сверх 99 остаётся на месте).",
              "Click an item to copy it into your character's personal stash. “Move to Materials” transfers runes, gems, essences and container contents to the Materials tab (overflow above 99 stays in place)."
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
import UiIcon from "@/components/ui/UiIcon.vue";
import { usePlannerStore } from "@/store/planner";
import { useInfoStore } from "@/store";
import { useText } from "@/composables/useText";
import { usePlannerGameData } from "@/composables/usePlannerGameData";
import { useItemRequirements } from "@/composables/useItemRequirements";
import { plannerItemDimensions } from "@/utils/planner-item-art";
import { layoutStashItems, stashSize } from "@/utils/planner-stash";
import { inventoryItemSize } from "@/utils/planner-item-movement";
import {
  containerMaterialByIndex,
  materialSlotCodes,
} from "@/utils/planner-material-save";
import { materialSlotLimit } from "@/shared/planner";
import type { SharedStashPage } from "@/utils/planner-game-save";
import type { PlannerItem } from "@/types/planner";

const emit = defineEmits<{
  import: [];
  clear: [];
  updated: [bytes: Uint8Array, fileName: string];
}>();
const store = usePlannerStore();
const info = useInfoStore();
const t = useText();
const nativeGame = usePlannerGameData();
const requirements = useItemRequirements();
const activeTab = ref(0);
const statusMessage = ref("");
const transferring = ref(false);

function decodeBase64(encoded: string) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function encodeBase64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 16384)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  return btoa(binary);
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

const transferableSlots = computed(() => {
  const native = nativeGame.value;
  if (!native || !pages.value.length) return 0;
  let count = 0;
  for (const page of pages.value) {
    for (const item of page.items) {
      if (
        item.baseCode &&
        materialSlotCodes.has(item.baseCode) &&
        item.quality === "normal"
      ) {
        if ((store.build.materials[item.baseCode] ?? 0) < materialSlotLimit) count++;
        continue;
      }
      if (
        (item.baseCode === "bg1" || item.baseCode === "bg2") &&
        item.quality === "unique" &&
        item.catalogId &&
        (item.containerQuantity ?? 0) > 0
      ) {
        const index = native.gd.uniqueItems[item.catalogId]?.index;
        const target =
          typeof index === "string" ? containerMaterialByIndex[index] : undefined;
        if (target && (store.build.materials[target] ?? 0) < materialSlotLimit) count++;
      }
    }
  }
  return count;
});

watch(
  () => [store.build.sharedStashData, pages.value.length] as const,
  ([nextData], prev) => {
    if (nextData !== prev?.[0] && !transferring.value) statusMessage.value = "";
    const current = pages.value[activeTab.value];
    if (!current || !current.items.length) {
      const firstFilled = pages.value.find((page) => page.items.length > 0)?.index;
      activeTab.value = firstFilled ?? 0;
    }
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

function clearSharedStash() {
  delete store.build.sharedStashData;
  activeTab.value = 0;
  statusMessage.value = "";
  emit("clear");
}

async function transferMaterials() {
  const encoded = store.build.sharedStashData;
  const native = nativeGame.value;
  if (!encoded || !native || transferring.value) return;
  transferring.value = true;
  try {
    const result = await native.transferSharedMaterials(
      decodeBase64(encoded),
      store.build.hardcore,
      store.build.materials
    );
    if (!result.movedUnits) {
      statusMessage.value = t(
        "Нет ресурсов для переноса — все подходящие слоты материалов уже заполнены до 99.",
        "Nothing to move — all matching material slots are already full at 99."
      );
      return;
    }
    store.build.materials = result.materials;
    store.build.sharedStashData = encodeBase64(result.bytes);
    emit("updated", result.bytes, result.fileName);
    const overflowNote =
      result.partialContainers || result.skippedFull
        ? t(
            " Остаток сверх лимита 99 сохранён в общих вкладках.",
            " Overflow above the 99-per-slot limit stayed in shared tabs."
          )
        : "";
    statusMessage.value =
      t(
        `Перенесено в «Материалы»: ${result.movedUnits} шт. (освобождено ячеек: ${result.removedSlots}).`,
        `Moved to Materials: ${result.movedUnits} units (${result.removedSlots} slots freed).`
      ) + overflowNote;
  } catch {
    statusMessage.value = t(
      "Не удалось перенести материалы из этого .d2i.",
      "Could not transfer materials from this .d2i file."
    );
  } finally {
    transferring.value = false;
  }
}

function copyToPersonalStash(item: PlannerItem) {
  const copy: PlannerItem = structuredClone(item);
  delete copy.stashPosition;
  if (store.addStashItems([copy])) {
    statusMessage.value = t(
      `Скопировано в личный сундук: ${item.name}.`,
      `Copied to personal stash: ${item.name}.`
    );
  } else {
    statusMessage.value = t(
      "В личном сундуке недостаточно места для этого предмета.",
      "Not enough space in your personal stash for this item."
    );
  }
}
</script>
