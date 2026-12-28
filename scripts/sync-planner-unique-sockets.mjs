import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const bytes = await readFile("public/data/planner-save/data.json");
const data = JSON.parse(bytes);
const bases = { ...data.weapons, ...data.armor };

function baseMaxSockets(code) {
  const base = bases[code];
  if (!base || Number(base.quest || 0) > 0) return 0;
  const seen = new Set();
  const stack = [base.type];
  let typeCap = 6;
  while (stack.length) {
    const type = stack.pop();
    if (!type || seen.has(type)) continue;
    seen.add(type);
    const row = data.itemTypes[type];
    if (!row) continue;
    if (Number(row.maxsock40 || 0) > 0) typeCap = Math.min(typeCap, Number(row.maxsock40));
    if (row.equiv1) stack.push(row.equiv1);
    if (row.equiv2) stack.push(row.equiv2);
  }
  const gridCap = Number(base.invwidth || 0) * Number(base.invheight || 0);
  return Math.min(Number(base.gemsockets || 0), gridCap || 99, typeCap);
}

function collectInherent(definitions, baseKey, maxProps) {
  const result = {};
  for (const [id, row] of Object.entries(definitions)) {
    const cap = baseMaxSockets(row[baseKey]);
    if (!cap) continue;
    for (let i = 1; i <= maxProps; i++) {
      if (row[`prop${i}`] !== "sock") continue;
      const rawMin = Number(row[`min${i}`] || row[`par${i}`] || 0);
      const rawMax = Number(row[`max${i}`] || row[`par${i}`] || rawMin);
      result[id] = [Math.min(rawMin, cap), Math.min(rawMax, cap)];
    }
  }
  return result;
}

const inherent = collectInherent(data.uniqueItems, "code", 12);
const setInherent = collectInherent(data.setItems, "item", 9);
const socketableBases = Object.keys(bases)
  .filter((code) => baseMaxSockets(code) > 0)
  .sort();
await writeFile(
  "src/shared/planner-unique-sockets.json",
  JSON.stringify(
    {
      source:
        "Blizzless uniqueitems.txt and setitems.txt socket properties clamped to base item socket limits; one quest socket for eligible uniques/sets without inherent sockets",
      gameDataSha256: createHash("sha256").update(bytes).digest("hex"),
      socketableBases,
      inherent,
      setInherent,
    },
    null,
    2
  ) + "\n"
);
console.log(
  `Unique/set socket limits: ${Object.keys(data.uniqueItems).length} uniques (${Object.keys(inherent).length} inherent), ${Object.keys(data.setItems).length} sets (${Object.keys(setInherent).length} inherent), ${socketableBases.length} socketable bases.`
);
