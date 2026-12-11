import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const bytes = await readFile("public/data/planner-save/data.json");
const data = JSON.parse(bytes);
const inherent = {};
for (const [id, row] of Object.entries(data.uniqueItems)) {
  for (let i = 1; i <= 12; i++) {
    if (row[`prop${i}`] !== "sock") continue;
    const min = Number(row[`min${i}`] || row[`par${i}`] || 0);
    const max = Number(row[`max${i}`] || row[`par${i}`] || min);
    inherent[id] = [min, max];
  }
}
const socketableBases = Object.entries({ ...data.weapons, ...data.armor })
  .filter(([, base]) => base.gemsockets > 0)
  .map(([code]) => code)
  .sort();
await writeFile(
  "src/shared/planner-unique-sockets.json",
  JSON.stringify(
    {
      source:
        "Blizzless uniqueitems.txt socket properties; one quest socket for eligible uniques without inherent sockets",
      gameDataSha256: createHash("sha256").update(bytes).digest("hex"),
      socketableBases,
      inherent,
    },
    null,
    2
  ) + "\n"
);
console.log(
  `Unique socket limits: ${Object.keys(data.uniqueItems).length} definitions, ${Object.keys(inherent).length} inherent exceptions, ${socketableBases.length} socketable bases.`
);
