import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("staging deployment adds crawler defenses without changing production defaults", async () => {
  const [config, layout, robots, exampleEnvironment, guide] = await Promise.all([
    readFile(path.join(root, "next.config.ts"), "utf8"),
    readFile(path.join(root, "src/app/layout.tsx"), "utf8"),
    readFile(path.join(root, "src/app/robots.ts"), "utf8"),
    readFile(path.join(root, ".env.example"), "utf8"),
    readFile(path.join(root, "HOSTINGER_STAGING.md"), "utf8"),
  ]);

  assert.match(config, /STAGING_DEPLOYMENT/);
  assert.match(config, /X-Robots-Tag/);
  assert.match(config, /noindex, nofollow, noarchive, nosnippet/);
  assert.match(config, /if \(!stagingDeployment\) return \[\]/);

  assert.match(layout, /STAGING_DEPLOYMENT/);
  assert.match(layout, /index: false, follow: false/);
  assert.match(layout, /index: true, follow: true/);

  assert.match(robots, /STAGING_DEPLOYMENT/);
  assert.match(robots, /disallow: "\/"/);
  assert.match(robots, /allow: "\/"/);

  assert.match(exampleEnvironment, /^STAGING_DEPLOYMENT=false$/m);
  assert.match(exampleEnvironment, /^STAGING_BASIC_AUTH_ENABLED=false$/m);
  assert.match(exampleEnvironment, /^STAGING_BASIC_AUTH_USERNAME=$/m);
  assert.match(exampleEnvironment, /^STAGING_BASIC_AUTH_PASSWORD=$/m);
  assert.match(exampleEnvironment, /^ORDER_PLACEMENT_ENABLED=false$/m);
  assert.doesNotMatch(exampleEnvironment, /^ORDER_CLIENT_IP_HEADER=/m);
  assert.match(exampleEnvironment, /^NEXT_PUBLIC_TURNSTILE_SITE_KEY=$/m);
  assert.match(exampleEnvironment, /^TURNSTILE_SECRET_KEY=$/m);
  assert.match(exampleEnvironment, /^ORDER_SESSION_SIGNING_SECRET=$/m);

  assert.match(guide, /not access control/i);
  assert.match(guide, /ORDER_PLACEMENT_ENABLED=false/);
  assert.match(guide, /STAGING_BASIC_AUTH_ENABLED=true/);
  assert.match(guide, /server-only/i);
  assert.match(guide, /Force HTTPS/);
  assert.match(guide, /do not guess/i);
});
