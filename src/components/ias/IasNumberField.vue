<template>
  <div class="ias-num-field" :class="{ 'ias-num-field--active': isActive }">
    <div class="ias-num-field__top">
      <div class="ias-num-field__label-wrap">
        <label :for="inputId" class="ias-num-field__label">
          <span>{{ label }}</span>
        </label>
        <IasTooltip v-if="hint" :title="label" :text="hint" plain>
          <span class="ias-num-field__hint-dot" aria-label="?">?</span>
        </IasTooltip>
      </div>
      <span
        v-if="badge"
        class="ias-num-field__badge"
        :class="`ias-num-field__badge--${badgeTone}`"
      >
        {{ badge }}
      </span>
    </div>
    <div class="ias-num-field__control">
      <button
        type="button"
        class="ias-num-field__step"
        :disabled="modelValue <= min"
        :aria-label="`${label} -${step}`"
        @click="adjust(-step)"
      >
        <UiIcon name="minus" :size="12" />
      </button>
      <div class="ias-num-field__input-wrap">
        <input
          :id="inputId"
          type="number"
          class="ias-num-field__input"
          :value="modelValue"
          :min="min"
          :max="max"
          :step="step"
          inputmode="numeric"
          @input="onInput"
          @blur="onBlur"
        />
        <span v-if="unit" class="ias-num-field__unit">{{ unit }}</span>
      </div>
      <button
        type="button"
        class="ias-num-field__step"
        :disabled="max !== undefined && modelValue >= max"
        :aria-label="`${label} +${step}`"
        @click="adjust(step)"
      >
        <UiIcon name="plus" :size="12" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import IasTooltip from "@/components/ias/IasTooltip.vue";
import UiIcon from "@/components/ui/UiIcon.vue";

const props = withDefaults(
  defineProps<{
    modelValue: number;
    label: string;
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    hint?: string;
    badge?: string;
    badgeTone?: "buff" | "debuff" | "neutral";
  }>(),
  {
    min: 0,
    max: undefined,
    step: 1,
    unit: undefined,
    hint: undefined,
    badge: undefined,
    badgeTone: "buff",
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: number): void;
}>();

const inputId = useId();
const isActive = computed(() => props.modelValue > props.min);

function clamp(raw: number): number {
  let value = Number.isFinite(raw) ? Math.trunc(raw) : props.min;
  if (value < props.min) value = props.min;
  if (props.max !== undefined && value > props.max) value = props.max;
  return value;
}

function adjust(delta: number) {
  emit("update:modelValue", clamp(props.modelValue + delta));
}

function onInput(event: Event) {
  const target = event.target as HTMLInputElement;
  if (target.value === "") return;
  const parsed = Number.parseInt(target.value, 10);
  if (!Number.isNaN(parsed)) emit("update:modelValue", clamp(parsed));
}

function onBlur(event: Event) {
  const target = event.target as HTMLInputElement;
  const parsed = Number.parseInt(target.value, 10);
  const clamped = Number.isNaN(parsed) ? props.min : clamp(parsed);
  target.value = String(clamped);
  if (clamped !== props.modelValue) emit("update:modelValue", clamped);
}
</script>

<style scoped lang="scss">
.ias-num-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.ias-num-field__top {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
}

.ias-num-field__label-wrap {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  min-width: 0;
}

.ias-num-field__label {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  font-size: 11px;
  color: var(--color-muted);
  white-space: nowrap;
}

.ias-num-field__label span {
  overflow: hidden;
  text-overflow: ellipsis;
}

.ias-num-field__hint-dot {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  font-size: 9px;
  font-weight: 700;
  color: var(--color-accent);
  cursor: help;
  background: rgb(141 196 218 / 12%);
  border: 1px solid rgb(141 196 218 / 30%);
  border-radius: 50%;
}

.ias-num-field__badge {
  flex-shrink: 0;
  padding: 1px 5px;
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  border-radius: 4px;
}

.ias-num-field__badge--buff {
  color: #6ee7b7;
  background: rgb(16 185 129 / 14%);
}

.ias-num-field__badge--debuff {
  color: #fda4af;
  background: rgb(244 63 94 / 15%);
}

.ias-num-field__badge--neutral {
  color: var(--color-accent);
  background: rgb(141 196 218 / 14%);
}

.ias-num-field__control {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) 30px;
  align-items: stretch;
  height: 34px;
  overflow: hidden;
  background: #171f27;
  border: 1px solid #2d3b48;
  border-radius: 7px;
  transition: border-color 0.15s ease;
}

.ias-num-field--active .ias-num-field__control {
  border-color: #4f6f86;
}

.ias-num-field__control:focus-within {
  border-color: var(--color-accent);
}

.ias-num-field__step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-muted);
  background: #131a21;
  border: 0;
  border-radius: 0;
}

.ias-num-field__step:hover:not(:disabled) {
  color: var(--color-text);
  background: #1f2b36;
}

.ias-num-field__step:disabled {
  opacity: 0.35;
}

.ias-num-field__input-wrap {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  border-right: 1px solid #24303c;
  border-left: 1px solid #24303c;
}

.ias-num-field__input {
  width: 100%;
  height: 100%;
  padding: 0 6px;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--color-text);
  text-align: center;
  appearance: textfield;
  background: transparent;
  border: 0;
}

.ias-num-field__input::-webkit-inner-spin-button,
.ias-num-field__input::-webkit-outer-spin-button {
  margin: 0;
  appearance: none;
}

.ias-num-field__input:focus {
  outline: none;
}

.ias-num-field__unit {
  flex-shrink: 0;
  padding-right: 7px;
  font-size: 11px;
  color: var(--color-muted);
  pointer-events: none;
}
</style>
