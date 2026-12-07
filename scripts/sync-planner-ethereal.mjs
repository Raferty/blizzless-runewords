import { readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";

const data = JSON.parse(await readFile("public/data/planner-save/data.json"));
const cube = gunzipSync(await readFile("scripts/fixtures/planner/cubemain.txt.gz"));
const [header, ...lines] = cube
  .toString("utf8")
  .replace(/^\uFEFF/, "")
  .split(/\r?\n/);
const keys = header.split("\t");
const rows = lines
  .map((line) => Object.fromEntries(line.split("\t").map((v, i) => [keys[i], v])))
  .filter((r) => r.enabled === "1");
const normalize = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const forbidden = [],
  required = [],
  recipeExceptions = [];
for (const [id, row] of Object.entries(data.uniqueItems)) {
  const props = Array.from({ length: 12 }, (_, i) => row[`prop${i + 1}`]);
  if (props.includes("ethereal")) required.push(id);
  if (!props.includes("indestruct") || props.includes("ethereal")) continue;
  const recipe = rows.some(
    (r) =>
      Array.from({ length: 5 }, (_, i) => r[`mod ${i + 1}`]).includes("ethereal") &&
      (normalize(r.output) === normalize(row.index) || r.output === row.code + ",uni")
  );
  (recipe ? recipeExceptions : forbidden).push(id);
}
await writeFile(
  "src/shared/planner-ethereal.json",
  JSON.stringify(
    {
      source:
        "Blizzless uniqueItems and verified cube outputs; intrinsic properties only, excluding socket/runeword bonuses",
      cubeSha256: createHash("sha256").update(cube).digest("hex"),
      forbidden,
      required,
      recipeExceptions,
    },
    null,
    2
  ) + "\n"
);
console.log(
  `Ethereal uniques: ${forbidden.length} forbidden, ${required.length} forced, ${recipeExceptions.length} recipe exceptions`
);
