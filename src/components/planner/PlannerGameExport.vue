<template>
  <UiModal
    :model-value="true"
    closable
    :close-on-backdrop="false"
    :label="t('Экспорт персонажа', 'Export character')"
    @close="$emit('close')"
  >
    <form class="planner-editor planner-game-export" @submit.prevent="download">
      <div class="planner-modal-heading">
        <h2>{{ t("Экспорт персонажа", "Export character") }}</h2>
        <button type="button" :aria-label="t('Закрыть', 'Close')" @click="$emit('close')">
          <UiIcon name="close" />
        </button>
      </div>
      <p class="planner-help">
        {{
          t(
            "Игровое сохранение .d2s для офлайн Blizzless 1.3.2 (v105).",
            "Game save .d2s for offline Blizzless 1.3.2 (v105)."
          )
        }}
      </p>
      <label class="planner-label"
        >{{ t("Имя персонажа в игре", "In-game character name") }}
        <input
          v-model="name"
          type="text"
          maxlength="15"
          required
          pattern="[A-Za-z][A-Za-z_-]{1,14}"
        />
        <small>{{
          t(
            "2–15 латинских букв; допускается один дефис или знак подчёркивания.",
            "2–15 Latin letters; one hyphen or underscore is allowed."
          )
        }}</small>
      </label>
      <label class="planner-label">
        {{ t("Режим игры", "Game mode") }}
        <UiSelect
          v-model="gameMode"
          dropdown-class="planner-select-dropdown"
          :options="gameModes"
          :aria-label="t('Режим игры', 'Game mode')"
        />
        <small v-if="gameMode === 'rotw'">
          {{
            t(
              "Если персонаж не появляется без DLC, выберите Expansion.",
              "If your character does not appear without the DLC, select Expansion."
            )
          }}
        </small>
      </label>
      <label v-if="gameMode === 'rotw'" class="planner-check">
        <input v-model="includeStash" type="checkbox" />
        {{ t("Включить общий сундук", "Include shared stash") }}
      </label>
      <template v-if="exportArchive">
        <label class="planner-label">
          {{ t("Существующий общий сундук (.d2i)", "Existing shared stash (.d2i)") }}
          <input type="file" accept=".d2i" @change="selectStash" />
        </label>
        <div
          v-if="store.build.sharedStashData && !stashFile"
          class="planner-shared-stash-attached"
        >
          <span>{{
            t(
              "Будет использован загруженный .d2i из сборки.",
              "The loaded .d2i from this build will be used."
            )
          }}</span>
          <button type="button" @click="delete store.build.sharedStashData">
            <UiIcon name="reset" />
            {{ t("Сбросить .d2i", "Clear .d2i") }}
          </button>
        </div>
        <p class="planner-help">
          {{
            t(
              "ZIP содержит персонажа и общий сундук с материалами. Чтобы сохранить остальные вкладки и хронику, выберите свой .d2i. По умолчанию используется импортированный сундук, если он есть, иначе создаётся новый.",
              "The ZIP includes your character and shared materials stash. Select your existing .d2i to keep its other tabs and chronicle. The imported stash is used by default when available, otherwise a new stash is created."
            )
          }}
        </p>
      </template>
      <p v-if="loading" role="status" class="planner-help">
        {{ t("Загружаю игровые данные…", "Loading game data…") }}
      </p>
      <template v-else-if="native">
        <p v-if="rows.length" class="planner-help">
          {{
            t(
              "Выберите игровые основы предметов. Для уникальных и комплектных вещей выберите точный предмет из игры.",
              "Choose item bases. For unique and set items, choose the exact in-game item."
            )
          }}
        </p>
        <div class="planner-game-export-items">
          <div v-for="row in rows" :key="row.entry.key" class="planner-game-export-item">
            <label class="planner-label">
              <span>{{ location(row.entry) }} · {{ row.entry.item.name }}</span>
              <UiSelect
                v-model="choices[row.entry.key]"
                dropdown-class="planner-select-dropdown"
                :options="row.options"
                :placeholder="t('Выберите основу или предмет', 'Choose base or item')"
                :aria-label="`${t('Игровой предмет', 'Game item')}: ${row.entry.item.name}`"
              />
            </label>
            <label
              v-if="['runeword', 'unique', 'set'].includes(row.entry.item.quality)"
              class="planner-label"
            >
              {{ t("Свойства предмета", "Item properties") }}
              <UiSelect
                dropdown-class="planner-select-dropdown"
                :model-value="String(rolls[row.entry.key] ?? 'planned')"
                :options="[
                  { value: 'planned', label: t('Из планнера', 'From planner') },
                  { value: '0', label: t('Минимальный ролл', 'Minimum roll') },
                  { value: '1', label: t('Максимальный ролл', 'Maximum roll') },
                ]"
                :aria-label="`${t('Ролл', 'Roll')}: ${row.entry.item.name}`"
                @update:model-value="
                  rolls[row.entry.key] =
                    $event === 'planned' ? 'planned' : $event === '0' ? 0 : 1
                "
              />
            </label>
            <p v-if="!row.options.length" class="planner-error">
              {{
                t(
                  "Для этого предмета нет подходящей основы. Проверьте тип и ячейку экипировки.",
                  "No compatible base. Check the item type and equipment slot."
                )
              }}
            </p>
          </div>
        </div>
      </template>
      <details v-if="native" class="planner-game-export-details">
        <summary>
          {{ t("Что переносится и как загрузить", "What's included and how to load") }}
        </summary>
        <p class="planner-help">
          {{
            t(
              "Сохраняются уровень, навыки, характеристики, золото, награды заданий, экипировка, талисманы и наёмник. Режим «Из планнера» сохраняет введённые бонусы; остальные игровые свойства используют ролл, выбранный в редакторе предмета (для старых сборок — максимальный). Можно отдельно выбрать полный минимальный или максимальный ролл. Произвольные названия обычных, магических и редких вещей в игре заменяются названиями основы или аффиксов.",
              "Includes level, skills, attributes, gold, quest rewards, gear, charms and mercenary. From planner preserves entered bonuses; other game properties use the roll selected in the item editor (maximum for older builds). Full minimum and maximum presets are also available. Custom normal, magic and rare item names are replaced with game base or affix names."
            )
          }}
        </p>
        <p class="planner-help">
          {{
            t(
              "Это персонаж для проверки сборки: все сложности и акты открыты, вейпоинты — по выбору во вкладке «Вейпоинты». Заметки и описание сборки остаются в JSON.",
              "This is a build-testing character: all difficulties and acts are unlocked. Waypoints follow your selections in the Waypoints tab. Build notes and descriptions remain in JSON."
            )
          }}
        </p>
        <p class="planner-help">
          {{
            t(
              "Поместите .d2s в папку офлайн-сохранений Blizzless. Файлы карты (.map), клавиатуры (.key) и контроллера (.ctl) игра создаёт сама.",
              "Place the .d2s in your Blizzless offline save folder. The game creates map (.map), keyboard (.key), and controller (.ctl) files."
            )
          }}
        </p>
      </details>
      <p v-if="error" class="planner-error" role="alert">{{ error }}</p>
      <p v-if="store.colossalConflicts.length" class="planner-error" role="alert">
        {{
          t(
            "Можно надеть только один Colossal Jewel любого вида. Уберите лишние вставки у героя или наёмника перед экспортом.",
            "Only one Colossal Jewel of any type can be equipped. Remove extra inserts from the hero or mercenary before exporting."
          )
        }}
      </p>
      <p v-if="store.etherealConflicts.length" class="planner-error" role="alert">
        {{
          t(
            "Исправьте невозможные эфирные уникальные предметы со встроенным Indestructible перед экспортом.",
            "Fix impossible ethereal uniques with inherent Indestructible before exporting."
          )
        }}
      </p>
      <p v-if="store.uniqueSocketConflicts.length" class="planner-error" role="alert">
        {{
          t(
            "В сборке есть уники с недопустимым числом сокетов. Исправьте сокеты в редакторе перед экспортом .d2s:",
            "This build has uniques with invalid socket counts. Fix the sockets in the editor before exporting .d2s:"
          )
        }}
        {{
          store.uniqueSocketConflicts
            .map((item) => `${item.name} (${item.sockets})`)
            .join(", ")
        }}
      </p>
      <p v-if="store.craftWeaponConflicts.length" class="planner-error" role="alert">
        {{
          t(
            "Крафтовое оружие не соответствует аффиксам рецепта (требуются Vicious / of Readiness). Исправьте аффиксы в редакторе перед экспортом .d2s:",
            "Crafted weapons do not match required recipe affixes (Vicious / of Readiness). Fix the affixes in the editor before exporting .d2s:"
          )
        }}
        {{ store.craftWeaponConflicts.map((item) => item.name).join(", ") }}
      </p>
      <p v-if="downloaded" role="status">
        {{ t("Сохранён файл", "Saved file") }} {{ downloaded }}
      </p>
      <div class="planner-modal-actions">
        <button type="button" @click="$emit('backup')">
          {{ t("Резервная копия JSON", "JSON backup") }}
        </button>
        <button v-if="!native && !loading" type="button" @click="load">
          {{ t("Повторить", "Retry") }}
        </button>
        <button type="submit" class="planner-primary" :disabled="!ready">
          {{
            exportArchive
              ? t("Скачать ZIP", "Download ZIP")
              : t("Скачать .d2s", "Download .d2s")
          }}
        </button>
      </div>
    </form>
  </UiModal>
</template>
<script setup lang="ts">
import UiIcon from "@/components/ui/UiIcon.vue";
import { computed, onMounted, ref, shallowRef } from "vue";
import UiModal from "@/components/ui/UiModal.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import { useText } from "@/composables/useText";
import { usePlannerStore } from "@/store/planner";
import { equipmentSlots, plannerClasses } from "@/shared/planner";
import {
  GameSaveError,
  defaultGameSaveMode,
  gameSaveEntries,
  loadGameSaveExporter,
  validCharacterName,
  type GameSaveEntry,
  type GameSaveExporter,
  type GameSaveRoll,
  type GameSaveMode,
} from "@/utils/planner-game-save";
defineEmits<{ close: []; backup: [] }>();
const store = usePlannerStore();
const t = useText();
const gameMode = ref(
  store.build.gameSave?.mode ?? defaultGameSaveMode(store.build.classId)
);
const gameModes = computed<{ value: GameSaveMode; label: string }[]>(() => [
  { value: "rotw", label: "Reign of the Warlock" },
  ...(store.build.classId === "warlock"
    ? []
    : [{ value: "expansion" as const, label: "Expansion (Lord of Destruction)" }]),
]);
const name = ref(
  validCharacterName(store.build.name)
    ? store.build.name
    : plannerClasses.find((c) => c.id === store.build.classId)!.name.en
);
const choices = ref<Record<string, string>>({});
const rolls = ref<Record<string, GameSaveRoll>>({});
const native = shallowRef<GameSaveExporter>();
const loading = ref(false),
  writing = ref(false),
  error = ref(""),
  downloaded = ref("");
const rows = computed(() =>
  native.value
    ? gameSaveEntries(store.build).map((entry) => ({
        entry,
        options: native.value!.choices(entry, store.build),
      }))
    : []
);
const ready = computed(
  () =>
    native.value &&
    !writing.value &&
    !store.colossalConflicts.length &&
    !store.etherealConflicts.length &&
    !store.uniqueSocketConflicts.length &&
    !store.craftWeaponConflicts.length &&
    validCharacterName(name.value) &&
    rows.value.every((row) =>
      row.options.some((option) => option.value === choices.value[row.entry.key])
    )
);
function location(entry: GameSaveEntry) {
  const owner =
    entry.owner === "mercenary"
      ? t("Наёмник", "Mercenary")
      : entry.owner === "stash"
        ? t("Сундук", "Stash")
        : entry.owner === "inventory"
          ? t("Инвентарь", "Inventory")
          : entry.owner === "charm"
            ? t("Талисман", "Charm")
            : "";
  const slot = equipmentSlots.find((s) => s.key === entry.slot);
  return [owner, slot ? t(slot.ru, slot.en) : ""].filter(Boolean).join(" · ");
}
async function load() {
  loading.value = true;
  error.value = "";
  try {
    native.value = await loadGameSaveExporter();
    for (const row of rows.value)
      choices.value[row.entry.key] = native.value.defaultChoice(row.entry, store.build);
  } catch {
    error.value = t(
      "Не удалось загрузить игровые данные для экспорта.",
      "Could not load game data for export."
    );
  } finally {
    loading.value = false;
  }
}
const includeStash = ref(true);
const exportArchive = computed(() => gameMode.value === "rotw" && includeStash.value);
const stashFile = shallowRef<File>();
function selectStash(event: Event) {
  stashFile.value = (event.target as HTMLInputElement).files?.[0];
}
async function download() {
  if (!ready.value) return;
  writing.value = true;
  error.value = "";
  try {
    const characterName = name.value;
    const bytes = await native.value!.exportCharacter(store.build, {
      name: characterName,
      choices: choices.value,
      rolls: rolls.value,
      gameMode: gameMode.value,
    });
    const archive = exportArchive.value;
    if (archive && stashFile.value && stashFile.value.size > 4_000_000)
      throw new GameSaveError("validation");
    const existingStash = stashFile.value
      ? (
          await native.value!.importSharedStash(
            new Uint8Array(await stashFile.value.arrayBuffer()),
            store.build.hardcore
          )
        ).bytes
      : store.build.sharedStashData
        ? Uint8Array.from(atob(store.build.sharedStashData), (c) => c.charCodeAt(0))
        : undefined;
    const output = archive
      ? await native.value!.makeArchive(store.build, characterName, bytes, existingStash)
      : bytes;
    const url = URL.createObjectURL(
      new Blob([Uint8Array.from(output).buffer], { type: "application/octet-stream" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${characterName}.${archive ? "zip" : "d2s"}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (store.build.gameSave?.mode !== gameMode.value)
      store.build.gameSave = { mode: gameMode.value, legacyExpansion: true };
    downloaded.value = link.download;
  } catch (cause) {
    const code = cause instanceof GameSaveError ? cause.code : "validation";
    const messages: Record<string, [string, string]> = {
      craftAffixes: [
        "Оружие не соответствует аффиксам рецепта крафта. Исправьте аффиксы в редакторе.",
        "The weapon does not match its crafting recipe affixes. Fix the affixes in the item editor.",
      ],
      uniqueSockets: [
        "Недопустимое число сокетов уникального или сетового предмета. Исправьте его в редакторе.",
        "Invalid unique or set item socket count. Fix it in the item editor.",
      ],
      etherealUnique: [
        "Уникальный предмет со встроенным Indestructible не может быть эфирным.",
        "A unique item with inherent Indestructible cannot be ethereal.",
      ],
      colossalLimit: [
        "Можно надеть только один Colossal Jewel любого вида.",
        "Only one Colossal Jewel of any type can be equipped.",
      ],
      name: ["Проверьте имя персонажа.", "Check the character name."],
      gameMode: [
        "Для варлока нужен режим Reign of the Warlock.",
        "Warlock requires Reign of the Warlock mode.",
      ],
      base: [
        "Проверьте основу, число сокетов и вставки предмета.",
        "Check the item base, socket count and inserts.",
      ],
      statRange: [
        "Бонус не помещается в .d2s. Выберите минимальный ролл или уменьшите значение в планнере.",
        "A bonus is outside the .d2s range. Choose the minimum roll or reduce its value in the planner.",
      ],
      property: [
        "Этот предмет использует свойство, которое пока нельзя записать в .d2s.",
        "This item uses a property that cannot yet be written to .d2s.",
      ],
      mercenary: [
        "Проверьте тип, уровень и экипировку наёмника.",
        "Check mercenary type, level and gear.",
      ],
      stash: [
        "Все запасные предметы не помещаются в игровой сундук.",
        "Spare items do not fit in the game stash.",
      ],
      validation: [
        "Не удалось проверить игровой файл. Экспорт отменён; сборку можно сохранить в JSON.",
        "Could not validate the game file. Export was cancelled; you can save a JSON backup.",
      ],
    };
    error.value = t(...(messages[code] ?? messages.validation));
    if (
      ["base", "uniqueSockets", "craftAffixes"].includes(code) &&
      cause instanceof GameSaveError &&
      cause.detail
    )
      error.value += ` (${cause.detail})`;
  } finally {
    writing.value = false;
  }
}
onMounted(load);
</script>
