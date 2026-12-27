export type CatalogSection = "runewords" | "recipes" | "planner" | "ias";

export interface CatalogRoute {
  section: CatalogSection;
}

function normalizeSection(segment: string): CatalogSection | null {
  if (segment === "planner") return "planner";
  if (segment === "ias") return "ias";
  if (segment === "recipes" || segment === "ricepes") return "recipes";
  if (segment === "runewords") return "runewords";
  return null;
}

export function parseCatalogHash(hash: string): CatalogRoute {
  const [segment] = hash.replace(/^#\/?/, "").split(/[/?]/);
  return { section: normalizeSection(segment) ?? "runewords" };
}

export function parseCatalogPath(
  pathname: string,
  base: string = import.meta.env.BASE_URL ?? "/"
): CatalogRoute {
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  const relative = pathname.startsWith(normalizedBase)
    ? pathname.slice(normalizedBase.length)
    : pathname.replace(/^\/+/, "");
  const [segment] = relative.replace(/^\/+/, "").split(/[/?]/);
  return { section: normalizeSection(segment) ?? "runewords" };
}

export function parseCatalogRoute(
  pathname: string,
  hash: string,
  base: string = import.meta.env.BASE_URL ?? "/"
): CatalogRoute {
  const [hashSegment] = hash.replace(/^#\/?/, "").split(/[/?]/);
  const fromHash = normalizeSection(hashSegment);
  if (fromHash) return { section: fromHash };
  return parseCatalogPath(pathname, base);
}

export function sectionPath(
  section: CatalogSection,
  base: string = import.meta.env.BASE_URL ?? "/"
): string {
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return section === "runewords" ? normalizedBase : `${normalizedBase}${section}/`;
}
