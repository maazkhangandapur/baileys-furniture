import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  createPosixZip,
  inspectZipMetadata,
  validatePosixZipEntries,
} from "../scripts/hostinger-staging/create-archive.mjs";
import { createStagingManifest } from "../scripts/hostinger-staging/prepare.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("the Hostinger staging manifest uses Webpack with local WASM fallback", async () => {
  const sourceManifest = JSON.parse(
    await readFile(path.join(root, "package.json"), "utf8"),
  );
  const stagingManifest = createStagingManifest(sourceManifest);

  assert.equal(sourceManifest.scripts.build, "next build");
  assert.equal(stagingManifest.scripts.build, "next build --webpack");
  assert.equal(
    stagingManifest.scripts.postinstall,
    "node hostinger-swc-wasm.mjs",
  );
  assert.equal(stagingManifest.dependencies.next, "16.5.0");
  assert.equal(stagingManifest.scripts.lint, undefined);
  assert.equal(stagingManifest.scripts.test, undefined);
  assert.equal(stagingManifest.devDependencies.eslint, undefined);
  assert.equal(stagingManifest.devDependencies["eslint-config-next"], undefined);
  assert.equal(stagingManifest.devDependencies["csv-parse"], undefined);
  assert.equal(
    stagingManifest.devDependencies["@next/swc-wasm-nodejs"],
    "16.5.0",
  );
  assert.equal(
    stagingManifest.devDependencies["@tailwindcss/postcss"],
    "4.3.3",
  );
  assert.equal(stagingManifest.devDependencies.postcss, "^8.5.16");
});

test("the JavaScript staging config preserves the TypeScript config settings", async () => {
  const [typescriptConfig, stagingConfig, postcssConfig, wasmInstaller] = await Promise.all([
    readFile(path.join(root, "next.config.ts"), "utf8"),
    readFile(
      path.join(root, "scripts/hostinger-staging/next.config.mjs"),
      "utf8",
    ),
    readFile(
      path.join(root, "scripts/hostinger-staging/postcss.config.mjs"),
      "utf8",
    ),
    readFile(
      path.join(root, "scripts/hostinger-staging/hostinger-swc-wasm.mjs"),
      "utf8",
    ),
  ]);

  for (const setting of [
    "cacheComponents: true",
    "partialPrefetching: true",
    "trailingSlash: true",
    "htmlLimitedBots: /.*/",
    "cpus: 1",
    "STAGING_DEPLOYMENT",
    "X-Robots-Tag",
    "noindex, nofollow, noarchive, nosnippet",
    'loaders: ["@tailwindcss/turbopack"]',
  ]) {
    assert.match(typescriptConfig, new RegExp(setting.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(stagingConfig, new RegExp(setting.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }

  assert.doesNotMatch(stagingConfig, /import type/);
  assert.match(postcssConfig, /"@tailwindcss\/postcss": \{\}/);
  assert.match(wasmInstaller, /sourcePackage\.version !== nextPackage\.version/);
  assert.match(wasmInstaller, /"wasm",\s*"@next",\s*"swc-wasm-nodejs"/);
});

test("the staging ZIP writer emits explicit Unix 0755 directories and 0644 files", async (t) => {
  const temporaryRoot = await mkdtemp(
    path.join(os.tmpdir(), "baileys-hostinger-zip-test-"),
  );
  t.after(() => rm(temporaryRoot, { recursive: true, force: true }));

  const sourceRoot = path.join(temporaryRoot, "source");
  const nestedDirectory = path.join(
    sourceRoot,
    "src",
    "app",
    "admin",
    "delivery-zones",
  );
  await mkdir(nestedDirectory, { recursive: true });
  await writeFile(path.join(nestedDirectory, "page.tsx"), "export default 1;\n");

  const archivePath = path.join(temporaryRoot, "package.zip");
  await createPosixZip(sourceRoot, archivePath);
  const entries = await inspectZipMetadata(archivePath);
  validatePosixZipEntries(entries);

  assert.deepEqual(
    entries.map((entry) => entry.name),
    [
      "src/",
      "src/app/",
      "src/app/admin/",
      "src/app/admin/delivery-zones/",
      "src/app/admin/delivery-zones/page.tsx",
    ],
  );
  assert.ok(entries.every((entry) => entry.createSystem === 3));
  assert.ok(
    entries
      .filter((entry) => entry.isDirectory)
      .every((entry) => entry.mode === 0o040755),
  );
  assert.ok(
    entries
      .filter((entry) => !entry.isDirectory)
      .every((entry) => entry.mode === 0o100644),
  );
  assert.ok(entries.every((entry) => !entry.name.includes("\\")));
});
