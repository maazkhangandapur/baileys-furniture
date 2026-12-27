import assert from "node:assert/strict";
import test from "node:test";

import { handleOrderSessionPost } from "../src/lib/orders/session-http.ts";

const origin = "https://staging.example.test";
const cookie = "__Host-bf-order-session=signed; Path=/; HttpOnly; Secure; SameSite=Strict";

function dependencies(overrides = {}) {
  return {
    placementEnabled: true,
    getExpectedOrigin: () => origin,
    issueSession: () => ({ cookie }),
    ...overrides,
  };
}

function request(body) {
  return new Request(`${origin}/api/orders/session/`, {
    method: "POST",
    headers: { Origin: origin },
    ...(body === undefined
      ? {}
      : body instanceof ReadableStream
        ? { body, duplex: "half" }
        : { body }),
  });
}

test("an empty session POST is accepted", async () => {
  const response = await handleOrderSessionPost(request(), dependencies());

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get("set-cookie"), cookie);
});

test("a zero-byte POST represented by a non-null stream is accepted", async () => {
  const emptyStream = new ReadableStream({
    start(controller) {
      controller.close();
    },
  });
  const response = await handleOrderSessionPost(
    request(emptyStream),
    dependencies(),
  );

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
});

test("a nonempty session POST is rejected", async () => {
  const response = await handleOrderSessionPost(request("{}"), dependencies());

  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, "INVALID_REQUEST");
});

test("an invalid session origin is rejected before issuing a cookie", async () => {
  let issued = false;
  const invalidOriginRequest = new Request(`${origin}/api/orders/session/`, {
    method: "POST",
    headers: { Origin: "https://attacker.example" },
  });
  const response = await handleOrderSessionPost(
    invalidOriginRequest,
    dependencies({
      issueSession: () => {
        issued = true;
        return { cookie };
      },
    }),
  );

  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, "INVALID_ORIGIN");
  assert.equal(issued, false);
});

test("disabled order placement rejects the session request", async () => {
  const response = await handleOrderSessionPost(
    request(),
    dependencies({ placementEnabled: false }),
  );

  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, "ORDER_PLACEMENT_DISABLED");
});

test("a missing or invalid signing secret fails closed", async () => {
  const response = await handleOrderSessionPost(
    request(),
    dependencies({
      issueSession: () => {
        throw new Error("Missing required order backend configuration");
      },
    }),
  );

  assert.equal(response.status, 503);
  assert.equal(
    (await response.json()).error.code,
    "ORDER_PROTECTION_UNAVAILABLE",
  );
  assert.equal(response.headers.get("set-cookie"), null);
});
