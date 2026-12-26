export interface CatalogRoute {
  section: "runewords" | "recipes" | "planner" | "ias";
}
export function parseCatalogHash(hash: string): CatalogRoute {
  const [section] = hash.replace(/^#\/?/, "").split(/[/?]/);
  if (section === "planner") return { section: "planner" };
  if (section === "ias") return { section: "ias" };
  return { section: ["recipes", "ricepes"].includes(section) ? "recipes" : "runewords" };
}
