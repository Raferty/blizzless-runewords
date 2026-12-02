<template>
  <div class="planner-quest-row">
    <span>
      {{ t("Ларзук · сокет доступен", "Larzuk · socket available") }}
      <small>{{ t("Награда за победу над Шенком", "Reward for defeating Shenk") }}</small>
    </span>
    <label v-for="difficulty in difficulties" :key="difficulty.value">
      <input
        v-model="store.build.socketRewards[difficulty.value]"
        type="checkbox"
        :aria-label="`${t('Сокет Ларзука доступен', 'Larzuk socket available')} · ${t(difficulty.ru, difficulty.en)}`"
      />
    </label>
  </div>
</template>

<script setup lang="ts">
import { useText } from "@/composables/useText";
import { usePlannerStore } from "@/store/planner";
import { difficulties } from "@/shared/planner";

const t = useText();
const store = usePlannerStore();
</script>
