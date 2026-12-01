<template>
  <div
    v-if="state.preview.value"
    class="planner-drop-preview"
    :class="{ 'planner-drop-preview--invalid': !state.preview.value.valid }"
    :style="state.style.value"
    aria-hidden="true"
  />
</template>
<script setup lang="ts">
import type { ItemDropIndicator } from "@/composables/usePlannerItemDrag";

defineProps<{ state: ItemDropIndicator }>();
</script>
