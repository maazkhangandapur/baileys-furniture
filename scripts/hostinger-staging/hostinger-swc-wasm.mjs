import { cp, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sourcePackagePath = fileURLToPath(
  import.meta.resolve("@next/swc-wasm-nodejs/package.json"),
);
const nextPackagePath = fileURLToPath(import.meta.resolve("next/package.json"));
const sourceDirectory = path.dirname(sourcePackagePath);
const nextDirectory = path.dirname(nextPackagePath);

const [sourcePackage, nextPackage] = await Promise.all([
  readFile(sourcePackagePath, "utf8").then(JSON.parse),
  readFile(nextPackagePath, "utf8").then(JSON.parse),
]);

if (sourcePackage.version !== nextPackage.version) {
  throw new Error(
    `Next.js ${nextPackage.version} does not match SWC WASM ${sourcePackage.version}.`,
  );
}

const fallbackDirectory = path.join(
  nextDirectory,
  "wasm",
  "@next",
  "swc-wasm-nodejs",
);
await mkdir(path.dirname(fallbackDirectory), { recursive: true });
await cp(sourceDirectory, fallbackDirectory, { recursive: true, force: true });

console.log(`Prepared the Next.js ${nextPackage.version} SWC WASM fallback.`);
