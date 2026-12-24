<template>
  <UiModal
    :model-value="true"
    closable
    :label="t('Билды', 'Builds')"
    @close="$emit('close')"
  >
    <div class="planner-editor planner-builds-modal">
      <div class="planner-modal-heading">
        <div class="planner-builds-title">
          <button
            v-if="selectedClass"
            type="button"
            class="planner-builds-back"
            :aria-label="t('Назад к выбору класса', 'Back to class selection')"
            @click="selectedClass = null"
          >
            ← {{ t("Классы", "Classes") }}
          </button>
          <template v-if="activeClassInfo">
            <img
              class="planner-builds-title-portrait"
              :src="`${base}images/planner/classes/${activeClassInfo.id}.png`"
              alt=""
              width="24"
              height="26"
            />
            <h2>{{ activeClassInfo.name[lang] }}</h2>
          </template>
          <h2 v-else>{{ t("Билды", "Builds") }}</h2>
        </div>
        <button
          type="button"
          class="planner-close"
          :aria-label="t('Закрыть', 'Close')"
          @click="$emit('close')"
        >
          <UiIcon name="close" />
        </button>
      </div>

      <template v-if="!selectedClass">
        <p class="planner-help">
          {{
            t(
              "Выберите класс персонажа, чтобы открыть готовые билды.",
              "Choose a character class to browse preset builds."
            )
          }}
        </p>
        <div class="planner-builds-classes">
          <button
            v-for="cls in classesWithBuilds"
            :key="cls.id"
            type="button"
            class="planner-builds-class-card"
            :class="{ 'is-current': cls.id === store.build.classId }"
            @click="selectClass(cls.id)"
          >
            <img
              :src="`${base}images/planner/classes/${cls.id}.png`"
              alt=""
              width="32"
              height="36"
            />
            <span class="planner-builds-class-name">{{ cls.name[lang] }}</span>
            <small class="planner-builds-class-count">{{ cls.count }}</small>
          </button>
        </div>
      </template>

      <template v-else>
        <div
          class="planner-builds-class-strip"
          role="group"
          :aria-label="t('Выбор класса', 'Class selection')"
        >
          <button
            v-for="cls in classesWithBuilds"
            :key="cls.id"
            type="button"
            class="planner-builds-class-pill"
            :aria-pressed="selectedClass === cls.id"
            :aria-label="cls.name[lang]"
            :title="cls.name[lang]"
            @click="selectClass(cls.id)"
          >
            <img
              :src="`${base}images/planner/classes/${cls.id}.png`"
              alt=""
              width="26"
              height="28"
            />
          </button>
        </div>

        <p v-if="error" class="planner-error" role="alert">{{ error }}</p>

        <div class="planner-builds-list">
          <button
            v-for="entry in visibleBuilds"
            :key="entry.id"
            type="button"
            class="planner-build-card"
            :disabled="loadingId !== null"
            @click="pickBuild(entry)"
          >
            <div class="planner-build-card-top">
              <strong class="planner-build-card-name">{{ entry.name }}</strong>
              <span v-if="entry.author" class="planner-build-card-author">
                {{ entry.author }}
              </span>
              <span class="planner-build-card-level">
                {{
                  loadingId === entry.id
                    ? t("Загрузка…", "Loading…")
                    : `${t("Ур.", "Lvl")} ${entry.level}`
                }}
              </span>
            </div>
            <div v-if="entry.skills.length" class="planner-build-card-skills">
              <span v-for="skillId in entry.skills" :key="skillId">
                {{ skillName(skillId) }}
              </span>
            </div>
          </button>
        </div>
      </template>
    </div>
  </UiModal>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import UiModal from "@/components/ui/UiModal.vue";
import UiIcon from "@/components/ui/UiIcon.vue";
import { useInfoStore } from "@/store";
import { usePlannerStore } from "@/store/planner";
import { useText } from "@/composables/useText";
import { plannerClasses, plannerSkills } from "@/shared/planner";
import presetData from "@/shared/planner-builds.json";
import type { ClassId, PlannerBuild } from "@/types/planner";

interface PresetBuildEntry {
  id: string;
  classId: ClassId;
  name: string;
  author?: string;
  level: number;
  skills: number[];
}

const emit = defineEmits<{ close: [] }>();
const store = usePlannerStore();
const info = useInfoStore();
const t = useText();
const lang = computed(() => info.currentLang);
const base = import.meta.env.BASE_URL;

const allBuilds = presetData.builds as PresetBuildEntry[];
const skillById = new Map(plannerSkills.map((skill) => [skill.id, skill]));

const selectedClass = ref<ClassId | null>(null);
const loadingId = ref<string | null>(null);
const error = ref("");
let activeController: AbortController | null = null;

const classesWithBuilds = computed(() =>
  plannerClasses
    .map((cls) => ({
      ...cls,
      count: allBuilds.filter((build) => build.classId === cls.id).length,
    }))
    .filter((cls) => cls.count > 0)
);

const activeClassInfo = computed(() =>
  selectedClass.value
    ? plannerClasses.find((cls) => cls.id === selectedClass.value)
    : undefined
);

const visibleBuilds = computed(() =>
  selectedClass.value
    ? allBuilds.filter((build) => build.classId === selectedClass.value)
    : []
);

function selectClass(classId: ClassId) {
  error.value = "";
  selectedClass.value = classId;
}

function skillName(skillId: number) {
  return skillById.get(skillId)?.name[lang.value] ?? `#${skillId}`;
}

async function pickBuild(entry: PresetBuildEntry) {
  if (loadingId.value) return;
  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  loadingId.value = entry.id;
  error.value = "";
  try {
    const response = await fetch(`${base}data/planner-builds/${entry.id}.json`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const loaded = (await response.json()) as PlannerBuild;
    if (controller.signal.aborted) return;
    const previous =
      store.build.classId === loaded.classId ? store.build : store.drafts[loaded.classId];
    if (previous && previous.hardcore === loaded.hardcore) {
      loaded.materials = { ...previous.materials };
      loaded.sharedStashData = previous.sharedStashData;
    }
    if (store.loadBuild(loaded)) {
      emit("close");
    } else {
      error.value = t(
        "Не удалось загрузить выбранный билд.",
        "Could not load the selected build."
      );
    }
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") return;
    error.value = t(
      "Не удалось загрузить данные билда. Попробуйте ещё раз.",
      "Could not load build data. Please try again."
    );
  } finally {
    if (activeController === controller) activeController = null;
    loadingId.value = null;
  }
}

onBeforeUnmount(() => {
  activeController?.abort();
});
</script>

<style scoped lang="scss">
.planner-builds-modal {
  display: flex;
  flex-direction: column;
  gap: 12px;

  .planner-modal-heading {
    padding-bottom: 10px;
    margin-bottom: 0;
  }

  .planner-help {
    margin: 0;
  }
}

.planner-builds-title {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;

  h2 {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.planner-builds-title-portrait {
  flex: 0 0 24px;
  width: 24px;
  height: 26px;
  object-fit: cover;
  border: 1px solid #383838;
  border-radius: 3px;
}

.planner-builds-back {
  min-height: 28px;
  padding: 2px 8px;
  font-size: 12px;
}

.planner-builds-classes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.planner-builds-class-card {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: flex-start;
  width: 100%;
  height: auto;
  min-height: 48px;
  padding: 6px 10px;
  text-align: left;
  background: #101010;
  border: 1px solid #2e2e2e;
  border-radius: 6px;

  &:hover {
    background: #1a1a1a;
    border-color: #5a5a5a;
  }

  &.is-current {
    border-color: #0785f2;
  }

  img {
    flex: 0 0 30px;
    width: 30px;
    height: 34px;
    object-fit: cover;
    border: 1px solid #383838;
    border-radius: 4px;
  }
}

.planner-builds-class-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 13px;
  font-weight: 600;
  color: #eee;
  white-space: nowrap;
}

.planner-builds-class-count {
  padding: 1px 6px;
  font-size: 11px;
  color: #9e9e9e;
  background: #1b1b1b;
  border: 1px solid #303030;
  border-radius: 999px;
}

.planner-builds-class-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.planner-builds-class-pill {
  height: auto;
  min-height: 0;
  padding: 3px;
  background: #101010;
  border: 1px solid #303030;
  border-radius: 5px;

  &[aria-pressed="true"] {
    background: #14273d;
    border-color: #0785f2;
    box-shadow: 0 0 0 1px #0785f2;
  }

  img {
    display: block;
    width: 26px;
    height: 28px;
    object-fit: cover;
    border-radius: 3px;
  }
}

.planner-builds-list {
  display: grid;
  gap: 8px;
}

.planner-build-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: stretch;
  justify-content: flex-start;
  width: 100%;
  height: auto;
  min-height: 0;
  padding: 10px 12px;
  text-align: left;
  background: #101010;
  border: 1px solid #2c2c2c;
  border-radius: 6px;

  &:hover:not(:disabled) {
    background: #191919;
    border-color: #5c5c5c;
  }

  &:disabled {
    cursor: wait;
    opacity: 0.65;
  }
}

.planner-build-card-top {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  align-items: baseline;
  width: 100%;
}

.planner-build-card-name {
  font-size: 14px;
  font-weight: 600;
  color: #f0f0f0;
}

.planner-build-card-author {
  font-size: 12px;
  color: #c7b377;
}

.planner-build-card-level {
  margin-left: auto;
  font-size: 11px;
  color: #969696;
}

.planner-build-card-skills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;

  span {
    padding: 2px 7px;
    font-size: 11px;
    line-height: 1.35;
    color: #bdbdbd;
    background: #1a1a1a;
    border: 1px solid #303030;
    border-radius: 4px;
  }
}

@media (max-width: 480px) {
  .planner-builds-classes {
    grid-template-columns: 1fr;
  }
}
</style>
