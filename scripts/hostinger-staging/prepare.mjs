import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "../..");
export const stagingDirectory = path.join(
  repositoryRoot,
  ".tmp",
  "hostinger-staging-package",
);

const rootFiles = [
  "HOSTINGER_STAGING.md",
  "next-env.d.ts",
  "package-lock.json",
  "tsconfig.json",
];

const stagingFiles = [
  "hostinger-swc-wasm.mjs",
  "next.config.mjs",
  "postcss.config.mjs",
];

export function createStagingManifest(sourceManifest) {
  const deploymentDevDependencies = { ...sourceManifest.devDependencies };
  for (const packageName of ["csv-parse", "eslint", "eslint-config-next"]) {
    delete deploymentDevDependencies[packageName];
  }

  return {
    ...sourceManifest,
    scripts: {
      build: "next build --webpack",
      start: "next start",
      postinstall: "node hostinger-swc-wasm.mjs",
    },
    devDependencies: {
      ...deploymentDevDependencies,
      "@next/swc-wasm-nodejs": sourceManifest.dependencies.next,
      "@tailwindcss/postcss": "4.3.3",
      postcss: "^8.5.16",
    },
  };
}

async function copyIfNonemptyDirectory(source, destination) {
  try {
    if (!(await stat(source)).isDirectory()) return;
    if ((await readdir(source)).length === 0) return;
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }

  await cp(source, destination, { recursive: true });
}

export async function prepareStagingDirectory() {
  const expectedParent = path.join(repositoryRoot, ".tmp") + path.sep;
  const resolvedDestination = path.resolve(stagingDirectory);
  if (!resolvedDestination.startsWith(expectedParent)) {
    throw new Error("Refusing to replace a staging directory outside .tmp.");
  }

  await rm(resolvedDestination, { recursive: true, force: true });
  await mkdir(resolvedDestination, { recursive: true });

  for (const relativePath of rootFiles) {
    await cp(
      path.join(repositoryRoot, relativePath),
      path.join(resolvedDestination, relativePath),
    );
  }

  for (const filename of stagingFiles) {
    await cp(
      path.join(scriptDirectory, filename),
      path.join(resolvedDestination, filename),
    );
  }

  await cp(path.join(repositoryRoot, "src"), path.join(resolvedDestination, "src"), {
    recursive: true,
  });
  await copyIfNonemptyDirectory(
    path.join(repositoryRoot, "public"),
    path.join(resolvedDestination, "public"),
  );

  const sourceManifest = JSON.parse(
    await readFile(path.join(repositoryRoot, "package.json"), "utf8"),
  );
  const stagingManifest = createStagingManifest(sourceManifest);
  await writeFile(
    path.join(resolvedDestination, "package.json"),
    `${JSON.stringify(stagingManifest, null, 2)}\n`,
    "utf8",
  );

  return resolvedDestination;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const destination = await prepareStagingDirectory();
  console.log(destination);
}
