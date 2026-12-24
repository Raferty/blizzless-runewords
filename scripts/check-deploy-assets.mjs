import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { retainReleaseAssets } from "./deploy.mjs";

const cwd = await mkdtemp(join(tmpdir(), "blizzless-release-"));
const git = (...args) => execFileSync("git", args, { cwd });
const manifest = (assets) => JSON.stringify({ version: 1, assets });
try {
  git("init", "-q");
  git("config", "user.name", "Release test");
  git("config", "user.email", "release@example.invalid");
  await mkdir(join(cwd, "assets"));
  for (let release = 1; release <= 6; release++) {
    await writeFile(join(cwd, `assets/app-${release}.js`), `release ${release}`);
    await writeFile(join(cwd, `assets/style-${release}.css`), `style ${release}`);
    if (release > 1)
      await writeFile(
        join(cwd, "release-assets.json"),
        manifest([`assets/app-${release}.js`, `assets/style-${release}.css`])
      );
    git("add", ".");
    git("commit", "-qm", `Release ${release}`);
  }
  const fresh = async () => {
    await rm(join(cwd, "dist"), { recursive: true, force: true });
    await mkdir(join(cwd, "dist/assets"), { recursive: true });
    await writeFile(join(cwd, "dist/assets/current.js"), "current");
  };
  await fresh();
  const options = { cwd, ref: "HEAD", keep: 3 };
  assert.deepEqual(await retainReleaseAssets(options), {
    current: 1,
    retained: 4,
    releases: 3,
  });
  assert.deepEqual((await readdir(join(cwd, "dist/assets"))).sort(), [
    "app-5.js",
    "app-6.js",
    "current.js",
    "style-5.css",
    "style-6.css",
  ]);
  assert.deepEqual(JSON.parse(await readFile(join(cwd, "dist/release-assets.json"))), {
    version: 1,
    assets: ["assets/current.js"],
  });
  // Preparing twice keeps the current manifest bounded, and current files win.
  await writeFile(join(cwd, "dist/assets/current.js"), "newest");
  await retainReleaseAssets(options);
  assert.equal(await readFile(join(cwd, "dist/assets/current.js"), "utf8"), "newest");
  assert.deepEqual(
    JSON.parse(await readFile(join(cwd, "dist/release-assets.json"))).assets,
    ["assets/current.js"]
  );
  await fresh();
  await writeFile(join(cwd, "dist/assets/app-6.js"), "current file wins");
  await retainReleaseAssets(options);
  assert.equal(
    await readFile(join(cwd, "dist/assets/app-6.js"), "utf8"),
    "current file wins"
  );
  // Bootstrap from a release made before manifests existed.
  await fresh();
  await retainReleaseAssets({ cwd, ref: "HEAD~5", keep: 2 });
  assert.equal(await readFile(join(cwd, "dist/assets/style-1.css"), "utf8"), "style 1");
  // No retention when only the current release is requested.
  await fresh();
  await retainReleaseAssets({ cwd, ref: "HEAD", keep: 1 });
  assert.deepEqual(await readdir(join(cwd, "dist/assets")), ["current.js"]);
  for (const badPath of ["../outside.js", "assets/.", "assets/.."]) {
    await writeFile(join(cwd, "dist/release-assets.json"), manifest([badPath]));
    await assert.rejects(retainReleaseAssets(options), /Invalid release asset manifest/);
  }
  console.log(
    "Release retention: bounded history, legacy releases, current assets, idempotence and path validation passed"
  );
} finally {
  await rm(cwd, { recursive: true, force: true });
}
