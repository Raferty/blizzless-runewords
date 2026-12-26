<template>
  <span
    ref="trigger"
    class="ias-tooltip-trigger"
    :class="{ 'ias-tooltip-trigger--plain': plain }"
    :tabindex="plain ? undefined : 0"
    @mouseenter="show"
    @mouseleave="hide"
    @focusin="show"
    @focusout="hide"
  >
    <slot />
    <Teleport to="body">
      <div v-if="visible" role="tooltip" class="ias-tooltip-popup" :style="popupStyle">
        <strong v-if="title" class="ias-tooltip-popup__title">{{ title }}</strong>
        <span class="ias-tooltip-popup__text">{{ text }}</span>
      </div>
    </Teleport>
  </span>
</template>

<script setup lang="ts">
import { ref, type CSSProperties } from "vue";

withDefaults(
  defineProps<{
    text: string;
    title?: string;
    plain?: boolean;
  }>(),
  {
    title: undefined,
    plain: false,
  }
);

const trigger = ref<HTMLElement | null>(null);
const visible = ref(false);
const popupStyle = ref<CSSProperties>({});

function show() {
  if (!trigger.value) return;
  const rect = trigger.value.getBoundingClientRect();
  const maxWidth = Math.min(280, window.innerWidth - 20);
  const centerX = rect.left + rect.width / 2;
  const left = Math.max(
    10,
    Math.min(centerX - maxWidth / 2, window.innerWidth - maxWidth - 10)
  );
  const placeBelow = rect.top < 110;

  popupStyle.value = {
    left: `${left}px`,
    width: `${maxWidth}px`,
    top: placeBelow ? `${rect.bottom + 8}px` : undefined,
    bottom: placeBelow ? undefined : `${window.innerHeight - rect.top + 8}px`,
  };
  visible.value = true;
}

function hide() {
  visible.value = false;
}
</script>

<style scoped lang="scss">
.ias-tooltip-trigger {
  display: inline-flex;
  align-items: center;
  text-decoration: underline dotted #68859c;
  text-underline-offset: 3px;
  cursor: help;
}

.ias-tooltip-trigger--plain {
  text-decoration: none;
  cursor: inherit;
}

.ias-tooltip-trigger:hover,
.ias-tooltip-trigger:focus-visible {
  color: var(--color-title);
  text-decoration-color: var(--color-accent);
  outline: none;
}

.ias-tooltip-popup {
  position: fixed;
  z-index: 13000;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 11px;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.45;
  color: var(--color-text);
  text-transform: none;
  letter-spacing: normal;
  pointer-events: none;
  background: #131c25;
  border: 1px solid #3c5368;
  border-radius: 8px;
  box-shadow: 0 14px 32px rgb(0 0 0 / 70%);
}

.ias-tooltip-popup__title {
  font-size: 11px;
  font-weight: 600;
  color: #ffe866;
  letter-spacing: 0.3px;
}

.ias-tooltip-popup__text {
  color: #d6e2ec;
}
</style>
