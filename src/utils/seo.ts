import type { CatalogSection } from "./navigation";

const SITE_ORIGIN = "https://raferty.github.io";
const SITE_BASE = "/blizzless-runewords/";

interface SectionSeoCopy {
  path: string;
  ru: {
    title: string;
    description: string;
  };
  en: {
    title: string;
    description: string;
  };
}

export const SECTION_SEO: Record<CatalogSection, SectionSeoCopy> = {
  runewords: {
    path: "",
    ru: {
      title: "Blizzless Рунные слова, Планнер персонажей, Куб и IAS — Diablo II",
      description:
        "Справочник рунных слов (Runewords), планнер персонажей с экспортом .d2s, рецепты Хорадрического Куба и калькулятор скорости атаки (IAS) для Diablo II Resurrected Blizzless.",
    },
    en: {
      title: "Blizzless Runewords, Character Planner, Cube & IAS Calculator — Diablo II",
      description:
        "Diablo II Resurrected Blizzless Runewords catalog (original, reworked and custom recipes), Character Planner with .d2s export/import, Horadric Cube recipes, and IAS Calculator.",
    },
  },
  planner: {
    path: "planner/",
    ru: {
      title: "Планнер персонажей Blizzless — Character Planner (.d2s) Diablo II",
      description:
        "Онлайн планнер персонажей для Diablo II Blizzless: все 8 классов, дерево умений, расчёт урона и статов, крафт, готовые билды, экспорт и импорт сейвов .d2s.",
    },
    en: {
      title: "Blizzless Character Planner — D2R Build & .d2s Save Planner",
      description:
        "Online Character Planner for Diablo II Resurrected Blizzless: all 8 classes, skill trees, damage and breakpoint calculations, crafting, presets, and .d2s save export/import.",
    },
  },
  recipes: {
    path: "recipes/",
    ru: {
      title: "Рецепты Хорадрического Куба Blizzless — Крафт и апгрейды Diablo II",
      description:
        "Полный справочник рецептов Хорадрического Куба и крафта для Diablo II Blizzless: кастерский, кровавый, защитный крафт, апгрейды предметов, рун и самоцветов.",
    },
    en: {
      title: "Blizzless Horadric Cube Recipes & Crafting — Diablo II Resurrected",
      description:
        "Complete Horadric Cube and crafting recipes catalog for Diablo II Resurrected Blizzless: Caster, Blood, Safety, Hit Power crafts, item upgrades, runes, and sockets.",
    },
  },
  ias: {
    path: "ias/",
    ru: {
      title: "Калькулятор IAS Blizzless — Брейкпоинты скорости атаки Diablo II",
      description:
        "Калькулятор скорости атаки (IAS Calculator) для Diablo II Resurrected и Blizzless: расчёт фреймов для всех классов, форм волка/медведя, Fanaticism, Burst of Speed, Frenzy и наёмников.",
    },
    en: {
      title: "Blizzless IAS Calculator — Diablo II Attack Speed Breakpoints",
      description:
        "Diablo II Resurrected & Blizzless IAS Calculator: attack speed frames and breakpoints for all classes, Werewolf/Werebear forms, Fanaticism, Frenzy, Burst of Speed, and mercenaries.",
    },
  },
};

function setMeta(selector: string, content: string) {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) el.setAttribute("content", content);
}

export function syncDocumentSeo(section: CatalogSection, lang: "ru" | "en") {
  if (typeof document === "undefined") return;
  const entry = SECTION_SEO[section];
  const copy = entry[lang];
  const canonicalUrl = `${SITE_ORIGIN}${SITE_BASE}${entry.path}`;

  document.documentElement.lang = lang;
  document.title = copy.title;
  setMeta('meta[name="description"]', copy.description);
  setMeta('meta[property="og:title"]', copy.title);
  setMeta('meta[property="og:description"]', copy.description);
  setMeta('meta[property="og:url"]', canonicalUrl);
  setMeta('meta[name="twitter:title"]', copy.title);
  setMeta('meta[name="twitter:description"]', copy.description);

  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonical) canonical.setAttribute("href", canonicalUrl);
}
