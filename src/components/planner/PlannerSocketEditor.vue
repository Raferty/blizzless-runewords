<template>
  <div class="planner-socket-editor" @keydown.esc="escape">
    <div v-for="index in count" :key="index" class="planner-socket-row">
      <div class="planner-socket-row-heading">
        <button
          ref="triggers"
          type="button"
          :disabled="readonly"
          :aria-expanded="opened === index"
          :aria-controls="opened === index ? `${uid}-${index}` : undefined"
          @click="toggle(index)"
        >
          <img
            v-if="selected(index)"
            :src="base + selected(index)!.image_url.slice(1)"
            alt=""
          />
          <i v-else class="planner-socket-empty" aria-hidden="true" />
          <span
            ><small>{{ t("Сокет", "Socket") }} {{ index }}</small
            >{{ selected(index)?.name[lang] || t("Пустой сокет", "Empty Socket") }}</span
          >
          <UiIcon
            v-if="!readonly"
            :name="opened === index ? 'chevron-up' : 'chevron-down'"
          />
        </button>
        <button
          v-if="selected(index) && !readonly"
          type="button"
          :aria-label="`${t('Удалить вставку из сокета', 'Remove insert from socket')} ${index}`"
          @click="choose(index, null)"
        >
          <UiIcon name="close" />
        </button>
      </div>
      <div
        v-if="opened === index && !readonly"
        :id="`${uid}-${index}`"
        class="planner-socket-picker"
      >
        <input
          ref="searchInput"
          v-model="search"
          type="search"
          :placeholder="
            t('Поиск рун, камней и фасетов…', 'Search runes, gems and jewels…')
          "
          :aria-label="t('Поиск вставки', 'Search socket insert')"
        />
        <div class="planner-socket-filters" :aria-label="t('Тип вставки', 'Insert type')">
          <button
            v-for="filter in filters"
            :key="filter.key"
            type="button"
            :aria-pressed="group === filter.key"
            @click="group = filter.key"
          >
            {{ t(filter.ru, filter.en) }}
          </button>
        </div>
        <p v-if="colossalInContext" class="planner-muted">
          {{
            t(
              "Можно надеть только один Colossal Jewel любого вида.",
              "Only one Colossal Jewel of any type can be equipped."
            )
          }}
        </p>
        <div class="planner-socket-options">
          <button
            v-for="insert in options"
            :key="insert.code"
            type="button"
            :data-kind="insert.group"
            :aria-pressed="modelValue[index - 1] === insert.code"
            :disabled="!canChoose(index, insert.code)"
            :title="
              !canChoose(index, insert.code)
                ? t(
                    'Уже выбран Colossal Jewel. Сначала уберите его.',
                    'A Colossal Jewel is already selected. Remove it first.'
                  )
                : undefined
            "
            @click="choose(index, insert.code)"
          >
            <img :src="base + insert.image_url.slice(1)" alt="" />
            <span
              >{{ insert.name[lang]
              }}<small
                >{{ t("Уровень", "Level") }} {{ insert.requiredLevel }}</small
              ></span
            >
          </button>
          <p v-if="!options.length" class="planner-muted">
            {{ t("Ничего не найдено.", "No matches.") }}
          </p>
        </div>
      </div>
    </div>
    <div
      v-if="!readonly && modelValue.some(Boolean)"
      class="planner-socket-properties"
      :aria-label="t('Свойства вставок', 'Socket insert properties')"
    >
      <p v-for="(line, n) in summary" :key="n">{{ line }}</p>
      <template v-for="index in count" :key="index">
        <template v-if="selected(index)">
          <template v-if="jewelItem(index)">
            <p class="planner-socket-jewel-name">{{ selected(index)!.name[lang] }}</p>
            <PlannerPropertyEditor
              :item="jewelItem(index)!"
              :native="native"
              :character-level="characterLevel"
              :character-class="characterClass ?? 'amazon'"
              @values="setValues(index, $event)"
            />
          </template>
        </template>
      </template>
    </div>
    <p v-if="readonly" class="planner-muted">
      {{
        t(
          "Руны рунного слова заданы его рецептом.",
          "Runeword runes follow its fixed recipe."
        )
      }}
    </p>
  </div>
</template>
<script setup lang="ts">
import UiIcon from "@/components/ui/UiIcon.vue";
import { computed, nextTick, ref, useId, watch } from "vue";
import { useInfoStore } from "@/store";
import { useText } from "@/composables/useText";
import PlannerPropertyEditor from "./PlannerPropertyEditor.vue";
import {
  socketInserts,
  socketInsertVisual,
  socketCategory,
  socketInsertItem,
  isColossalJewel,
  canSelectSocketInsert,
} from "@/utils/planner-sockets";
import { socketSummaryLines } from "@/utils/planner-item-catalog";
import type { GameSaveExporter } from "@/utils/planner-game-save";
import type { ClassId, PlannerItem } from "@/types/planner";

const props = defineProps<{
  item: PlannerItem;
  count: number;
  modelValue: (string | null)[];
  native: GameSaveExporter;
  characterLevel: number;
  characterClass?: ClassId;
  readonly?: boolean;
  colossalOutsideItem?: number;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: (string | null)[]];
  values: [value: NonNullable<PlannerItem["socketPropertyValues"]>];
  icons: [value: NonNullable<PlannerItem["socketIconIndices"]>];
  jewels: [value: NonNullable<PlannerItem["socketJewels"]>];
}>();
const info = useInfoStore();
const lang = computed(() => info.currentLang);
const t = useText();
const uid = useId();
const base = import.meta.env.BASE_URL;
const opened = ref<number>();
const search = ref("");
const group = ref("all");
const colossalInContext = computed(
  () => (props.colossalOutsideItem ?? 0) > 0 || props.modelValue.some(isColossalJewel)
);
const canChoose = (index: number, code: string | null) =>
  canSelectSocketInsert(
    props.modelValue,
    index - 1,
    code,
    props.colossalOutsideItem ?? 0
  );
const triggers = ref<HTMLButtonElement[]>([]);
const searchInput = ref<HTMLInputElement[]>([]);
const filters = [
  { key: "all", ru: "Все", en: "All" },
  { key: "rune", ru: "Руны", en: "Runes" },
  { key: "gem", ru: "Камни", en: "Gems" },
  { key: "facet", ru: "Фасеты", en: "Facets" },
  { key: "jewel", ru: "Новые самоцветы", en: "Colossal Jewels" },
];
const options = computed(() =>
  socketInserts
    .filter(
      (item) =>
        (group.value === "all" || item.group === group.value) &&
        `${item.name.ru} ${item.name.en}`
          .toLocaleLowerCase()
          .includes(search.value.trim().toLocaleLowerCase())
    )
    .sort((a, b) =>
      a.group === b.group
        ? b.requiredLevel - a.requiredLevel ||
          a.name[lang.value].localeCompare(b.name[lang.value], lang.value)
        : filters.findIndex((f) => f.key === a.group) -
          filters.findIndex((f) => f.key === b.group)
    )
);
const selected = (index: number) =>
  socketInsertVisual(
    props.modelValue[index - 1] ?? "",
    props.item.socketIconIndices?.[index - 1],
    props.item.socketJewels?.[index - 1]
  );
const jewelItem = (index: number) =>
  socketInsertItem(
    props.modelValue[index - 1] ?? "",
    props.item.socketPropertyValues?.[index - 1]
  );
const summary = computed(() =>
  socketSummaryLines(
    props.native,
    props.modelValue
      .slice(0, props.count)
      .map((code, index) => (jewelItem(index + 1) ? null : code)),
    socketCategory(props.item),
    props.characterLevel,
    props.item.socketPropertyValues,
    props.item.socketJewels,
    lang.value
  )
);
function setValues(index: number, values: Record<string, number>) {
  emit("values", { ...props.item.socketPropertyValues, [index - 1]: values });
}
function close() {
  const previous = opened.value;
  opened.value = undefined;
  if (previous) nextTick(() => triggers.value[previous - 1]?.focus());
}
function escape(event: KeyboardEvent) {
  if (opened.value) {
    event.preventDefault();
    event.stopPropagation();
    close();
  }
}
function toggle(index: number) {
  if (opened.value === index) {
    close();
    return;
  }
  opened.value = index;
  search.value = "";
  nextTick(() => searchInput.value[0]?.focus());
}
function choose(index: number, code: string | null) {
  if (!canChoose(index, code)) return;
  const values = { ...props.item.socketPropertyValues };
  delete values[index - 1];
  emit("values", values);
  const icons = { ...props.item.socketIconIndices };
  delete icons[index - 1];
  emit("icons", icons);
  const jewels = { ...props.item.socketJewels };
  delete jewels[index - 1];
  emit("jewels", jewels);
  emit(
    "update:modelValue",
    Array.from({ length: props.count }, (_, i) =>
      i === index - 1 ? code : (props.modelValue[i] ?? null)
    )
  );
  opened.value = undefined;
  nextTick(() => triggers.value[index - 1]?.focus());
}
watch(
  () => props.count,
  () => {
    if (opened.value && opened.value > props.count) opened.value = undefined;
  }
);
</script>
