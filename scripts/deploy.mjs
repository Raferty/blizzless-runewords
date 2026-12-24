import { execFileSync } from "node:child_process";
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import process from "node:process";
import ghPages from "gh-pages";

const manifestName = "release-assets.json";
function assetPaths(value) {
  if (
    value.version !== 1 ||
    !Array.isArray(value.assets) ||
    !value.assets.every(
      (path) => typeof path === "string" && /^assets\/(?!\.\.?$)[\w.-]+$/.test(path)
    )
  )
    throw new Error("Invalid release asset manifest");
  return value.assets;
}

// Keep the current build plus four previous builds. Old open tabs may still
// request their hashed lazy JS/CSS chunks after a new release is published.
export async function retainReleaseAssets({
  directory = "dist",
  cwd = process.cwd(),
  ref = "origin/gh-pages",
  keep = 5,
} = {}) {
  if (!Number.isInteger(keep) || keep < 1) throw new Error("Invalid release count");
  const git = (...args) =>
    execFileSync("git", args, { cwd, maxBuffer: 32 * 1024 * 1024 });
  const target = resolve(cwd, directory);
  let current;
  try {
    current = assetPaths(JSON.parse(await readFile(resolve(target, manifestName))));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    current = (await readdir(resolve(target, "assets")))
      .map((file) => `assets/${file}`)
      .sort();
    assetPaths({ version: 1, assets: current });
  }
  // The manifest lists only this build's files, never the retained files. This
  // bounds retention across releases rather than accumulating assets forever.
  await writeFile(
    resolve(target, manifestName),
    JSON.stringify({ version: 1, assets: current }, null, 2) + "\n"
  );
  const present = new Set(current);
  const revisions =
    keep === 1
      ? []
      : git("rev-list", `-${keep - 1}`, ref)
          .toString()
          .trim()
          .split("\n")
          .filter(Boolean);
  let retained = 0;
  for (const revision of revisions) {
    const files = git("ls-tree", "-r", "--name-only", revision)
      .toString()
      .trim()
      .split("\n");
    const assets = files.includes(manifestName)
      ? assetPaths(JSON.parse(git("show", `${revision}:${manifestName}`).toString()))
      : assetPaths({
          version: 1,
          assets: files.filter((file) => file.startsWith("assets/")),
        });
    for (const path of assets) {
      if (present.has(path)) continue;
      const destination = resolve(target, path);
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, git("show", `${revision}:${path}`));
      present.add(path);
      retained++;
    }
  }
  return { current: current.length, retained, releases: revisions.length + 1 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  execFileSync("git", ["fetch", "origin", "gh-pages"], { stdio: "inherit" });
  const result = await retainReleaseAssets();
  console.log("Release assets:", result);
  if (!process.argv.includes("--prepare-only"))
    await promisify(ghPages.publish)("dist", {
      message: `Publish ${execFileSync("git", ["rev-parse", "--short", "HEAD"]).toString().trim()}`,
    });
}
