<template>
  <div v-if="showReset" class="planner-inventory-actions">
    <button
      type="button"
      :disabled="!hasEquipment"
      :aria-label="t('Сбросить экипировку наёмника', 'Reset mercenary equipment')"
      @click="store.build.mercenary.equipment = {}"
    >
      <UiIcon name="reset" /> {{ t("Сбросить экипировку", "Reset equipment") }}
    </button>
  </div>
  <div
    class="planner-equipment-art planner-mercenary-art"
    :aria-label="t('Экипировка наёмника', 'Mercenary equipment')"
  >
    <div class="planner-mercenary-paperdoll">
      <template v-for="slot in slots" :key="slot.key">
        <PlannerItemSlot
          v-if="isSlotInteractive(slot.key)"
          class="planner-gear-slot"
          :class="{
            'planner-gear-slot--equipped': store.build.mercenary.equipment[slot.key],
            'planner-gear-slot--warning':
              (store.build.mercenary.equipment[slot.key]?.requiredLevel ?? 0) >
              store.build.mercenary.level,
          }"
          :style="slotStyle(slot)"
          :item="store.build.mercenary.equipment[slot.key]"
          :capacity="paperdollCapacity[slot.key]"
          :equipment-slot="slot.key"
          :aria-label="`${t(slot.ru, slot.en)}: ${store.build.mercenary.equipment[slot.key]?.name || t('пусто, выбрать предмет', 'empty, choose an item')}`"
          @click="$emit('equip', slot.key)"
          @remove="delete store.build.mercenary.equipment[slot.key]"
        >
          <template #empty>
            <PlannerIcon :name="slot.icon" class="planner-gear-slot-placeholder" />
          </template>
        </PlannerItemSlot>
        <div
          v-else
          class="planner-gear-slot planner-gear-slot--locked"
          :style="slotStyle(slot)"
          :title="
            t(
              'Этот наёмник не использует вторую руку',
              'This mercenary does not use an off-hand slot'
            )
          "
          aria-hidden="true"
        >
          <PlannerIcon :name="slot.icon" class="planner-gear-slot-placeholder" />
        </div>
      </template>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { usePlannerStore } from "@/store/planner";
import { useText } from "@/composables/useText";
import { paperdollCapacity } from "@/shared/planner-art";
import { mercenaryUsesOffHand } from "@/shared/planner";
import PlannerItemSlot from "./PlannerItemSlot.vue";
import PlannerIcon from "./PlannerIcon.vue";
import UiIcon from "@/components/ui/UiIcon.vue";
withDefaults(defineProps<{ showReset?: boolean }>(), { showReset: true });
defineEmits<{ equip: [slot: "head" | "mainHand" | "offHand" | "armor"] }>();
const store = usePlannerStore();
const t = useText();
const hasEquipment = computed(() =>
  Object.values(store.build.mercenary.equipment).some(Boolean)
);
// Exact 10u × 5.2u proportional coordinates matching the Hero paperdoll 1:1.
const slots = [
  { key: "head", ru: "Шлем", en: "Helm", icon: "helm", x: 4, y: 0, width: 2, height: 2 },
  {
    key: "mainHand",
    ru: "Оружие",
    en: "Weapon",
    icon: "sword",
    x: 0.5,
    y: 0.6,
    width: 2,
    height: 4,
  },
  {
    key: "armor",
    ru: "Доспех",
    en: "Body armor",
    icon: "armor",
    x: 4,
    y: 2.2,
    width: 2,
    height: 3,
  },
  {
    key: "offHand",
    ru: "Левая рука",
    en: "Off-hand",
    icon: "offhand",
    x: 7.5,
    y: 0.6,
    width: 2,
    height: 4,
  },
] as const;
const slotStyle = (slot: (typeof slots)[number]) => ({
  left: (slot.x / 10) * 100 + "%",
  top: (slot.y / 5.2) * 100 + "%",
  width: (slot.width / 10) * 100 + "%",
  height: (slot.height / 5.2) * 100 + "%",
});
const isSlotInteractive = (key: (typeof slots)[number]["key"]) =>
  key !== "offHand" ||
  mercenaryUsesOffHand(store.build.mercenary.type) ||
  !!store.build.mercenary.equipment.offHand;
</script>
