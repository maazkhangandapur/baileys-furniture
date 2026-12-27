import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { NextRequest } from "next/server.js";

import { proxy } from "../src/proxy.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const environmentNames = [
  "STAGING_DEPLOYMENT",
  "STAGING_BASIC_AUTH_ENABLED",
  "STAGING_BASIC_AUTH_USERNAME",
  "STAGING_BASIC_AUTH_PASSWORD",
];
const username = "staging-reviewer";
const password = "correct-horse-battery-staging-only";

function authorization(valueUsername = username, valuePassword = password) {
  return `Basic ${Buffer.from(
    `${valueUsername}:${valuePassword}`,
    "utf8",
  ).toString("base64")}`;
}

async function withEnvironment(values, callback) {
  const original = new Map(
    environmentNames.map((name) => [name, process.env[name]]),
  );
  try {
    for (const name of environmentNames) {
      const value = values[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    return await callback();
  } finally {
    for (const [name, value] of original) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

function stagingEnvironment(overrides = {}) {
  return {
    STAGING_DEPLOYMENT: "true",
    STAGING_BASIC_AUTH_ENABLED: "true",
    STAGING_BASIC_AUTH_USERNAME: username,
    STAGING_BASIC_AUTH_PASSWORD: password,
    ...overrides,
  };
}

function request(pathname, auth) {
  return new NextRequest(`https://staging.example.test${pathname}`, {
    headers: auth ? { authorization: auth } : undefined,
  });
}

test("staging Basic Authentication protects pages and APIs", async (t) => {
  await t.test("an unauthorized page request is challenged", async () => {
    await withEnvironment(stagingEnvironment(), async () => {
      const response = proxy(request("/checkout/"));
      assert.equal(response.status, 401);
      assert.match(response.headers.get("www-authenticate") ?? "", /^Basic /);
      assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
      assert.equal(await response.text(), "Authentication required.");
    });
  });

  await t.test("invalid credentials do not reach the application", async () => {
    await withEnvironment(stagingEnvironment(), async () => {
      const response = proxy(request("/", authorization(username, `${password}-wrong`)));
      assert.equal(response.status, 401);
      assert.equal(response.headers.get("x-middleware-next"), null);
    });
  });

  await t.test("valid credentials pass without forwarding Authorization", async () => {
    await withEnvironment(stagingEnvironment(), async () => {
      const response = proxy(request("/", authorization()));
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-middleware-next"), "1");
      assert.equal(response.headers.get("x-middleware-request-authorization"), null);
      assert.doesNotMatch(
        response.headers.get("x-middleware-override-headers") ?? "",
        /authorization/i,
      );
    });
  });

  await t.test("the Orders API is protected before its route handler", async () => {
    await withEnvironment(stagingEnvironment(), async () => {
      const unauthorized = proxy(request("/api/orders/"));
      assert.equal(unauthorized.status, 401);
      assert.equal(unauthorized.headers.get("x-middleware-next"), null);

      const authorized = proxy(request("/api/orders/", authorization()));
      assert.equal(authorized.status, 200);
      assert.equal(authorized.headers.get("x-middleware-next"), "1");
    });
  });

  await t.test("missing credentials and a disabled gate fail closed", async () => {
    await withEnvironment(
      stagingEnvironment({ STAGING_BASIC_AUTH_PASSWORD: undefined }),
      async () => {
        const response = proxy(request("/"));
        assert.equal(response.status, 503);
        assert.equal(response.headers.get("www-authenticate"), null);
        assert.equal(await response.text(), "Staging access is unavailable.");
      },
    );

    await withEnvironment(
      stagingEnvironment({ STAGING_BASIC_AUTH_ENABLED: "false" }),
      async () => {
        assert.equal(proxy(request("/")).status, 503);
      },
    );
  });

  await t.test("a malformed staging deployment flag fails closed", async () => {
    await withEnvironment(
      stagingEnvironment({ STAGING_DEPLOYMENT: "tru" }),
      async () => {
        assert.equal(proxy(request("/")).status, 503);
      },
    );
  });

  await t.test("mismatched staging and protection flags fail closed", async () => {
    await withEnvironment(
      stagingEnvironment({ STAGING_DEPLOYMENT: "false" }),
      async () => {
        assert.equal(proxy(request("/")).status, 503);
      },
    );
  });

  await t.test("production behavior remains an unconditional pass-through", async () => {
    await withEnvironment(
      { STAGING_DEPLOYMENT: "false" },
      async () => {
        const response = proxy(request("/api/orders/"));
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("x-middleware-next"), "1");
      },
    );
  });
});

test("the staging proxy contains no client-side or logging escape hatch", async () => {
  const source = await readFile(path.join(root, "src/proxy.ts"), "utf8");
  assert.doesNotMatch(source, /NEXT_PUBLIC_[A-Z_]*AUTH/);
  assert.doesNotMatch(source, /console\./);
  assert.match(source, /requestHeaders\.delete\("authorization"\)/);
});
