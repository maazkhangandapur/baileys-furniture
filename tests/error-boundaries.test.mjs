import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

test("src/app/error.tsx meets British Heritage error boundary specifications", async () => {
  const content = await readFile(
    path.join(repositoryRoot, "src", "app", "error.tsx"),
    "utf8",
  );

  // 1. Client Component directive
  assert.match(content, /^"use client";/m);

  // 2. Prop signature: error and reset
  assert.match(content, /error:\s*Error\s*&\s*\{\s*digest\?:/);
  assert.match(content, /reset:\s*\(\)\s*=>\s*void/);

  // 3. useEffect error logging
  assert.match(content, /useEffect\(\s*\(\)\s*=>\s*\{[\s\S]*console\.error/);

  // 4. British Heritage styling tokens & copy
  assert.match(content, /#FAF7F2/);
  assert.match(content, /#8C5E35/);
  assert.match(content, /#1A1816/);
  assert.match(content, /Try Again/);
  assert.match(content, /reset\(\)/);
  assert.match(content, /Return to Home/);
  assert.match(content, /href="\/"/);
  assert.match(content, /support@baileysfurniture\.co\.uk/);
  assert.match(content, /error\.digest/);
});

test("src/app/global-error.tsx meets root layout error boundary specifications", async () => {
  const content = await readFile(
    path.join(repositoryRoot, "src", "app", "global-error.tsx"),
    "utf8",
  );

  // 1. Client Component directive
  assert.match(content, /^"use client";/m);

  // 2. HTML and BODY tags (required by Next.js App Router for root layout failures)
  assert.match(content, /<html/);
  assert.match(content, /<body/);

  // 3. Prop signature: error and reset
  assert.match(content, /error:\s*Error\s*&\s*\{\s*digest\?:/);
  assert.match(content, /reset:\s*\(\)\s*=>\s*void/);

  // 4. useEffect error logging
  assert.match(content, /useEffect\(\s*\(\)\s*=>\s*\{[\s\S]*console\.error/);

  // 5. British Heritage styling tokens & fallback link
  assert.match(content, /#FAF7F2/);
  assert.match(content, /#8C5E35/);
  assert.match(content, /#1A1816/);
  assert.match(content, /font-serif/);
  assert.match(content, /Try Again/);
  assert.match(content, /reset\(\)/);
  assert.match(content, /<a[\s\S]*href="\/"/);
  assert.match(content, /support@baileysfurniture\.co.uk/);
  assert.match(content, /error\.digest/);
});
