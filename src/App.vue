<template>
  <TheHeader
    v-model:search="activeSearch"
    :search-placeholder="searchPlaceholder"
    :section="route.section"
    @navigate="navigateToSection"
  />
  <RunewordsCatalog v-if="route.section === 'runewords'" />
  <RecipesCatalog v-else-if="route.section === 'recipes'" v-model:search="recipeSearch" />
  <IasCalculator v-else-if="route.section === 'ias'" />
  <CharacterPlanner v-else />
</template>
<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import TheHeader from "@/components/TheHeader.vue";
import RunewordsCatalog from "@/components/RunewordsCatalog.vue";
import { useInfoStore, useRunewordsStore } from "@/store";
import { useText } from "@/composables/useText";
import { parseCatalogRoute, sectionPath, type CatalogSection } from "@/utils/navigation";
import { syncDocumentSeo } from "@/utils/seo";
const RecipesCatalog = defineAsyncComponent(
  () => import("@/components/RecipesCatalog.vue")
);
const CharacterPlanner = defineAsyncComponent(
  () => import("@/components/CharacterPlanner.vue")
);
const IasCalculator = defineAsyncComponent(
  () => import("@/components/IasCalculator.vue")
);
const info = useInfoStore();
const words = useRunewordsStore();
const t = useText();
const readRoute = () => parseCatalogRoute(window.location.pathname, window.location.hash);
const route = ref(readRoute());
const recipeSearch = ref("");
const syncRoute = () => {
  route.value = readRoute();
};
const navigateToSection = (section: CatalogSection) => {
  const target = sectionPath(section);
  if (window.location.pathname !== target || window.location.hash) {
    window.history.pushState(null, "", target);
  }
  route.value = { section };
};
watch(
  [() => route.value.section, () => info.currentLang],
  ([section, lang]) => {
    syncDocumentSeo(section, lang);
  },
  { immediate: true }
);
onMounted(() => {
  window.addEventListener("hashchange", syncRoute);
  window.addEventListener("popstate", syncRoute);
});
onBeforeUnmount(() => {
  window.removeEventListener("hashchange", syncRoute);
  window.removeEventListener("popstate", syncRoute);
});
const activeSearch = computed({
  get: () => (route.value.section === "recipes" ? recipeSearch.value : words.search),
  set: (value: string) => {
    if (route.value.section === "recipes") recipeSearch.value = value;
    else words.search = value;
  },
});
const searchPlaceholder = computed(() =>
  route.value.section === "recipes"
    ? t("Рецепт, ингредиент или результат…", "Recipe, ingredient or result…")
    : t("Название, руна или тип предмета…", "Name, rune or item type…")
);
</script>
