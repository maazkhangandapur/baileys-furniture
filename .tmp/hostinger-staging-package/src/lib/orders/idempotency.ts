import { createHash } from "node:crypto";
import type { OrderCreationRequest } from "./contract.ts";

export type OrderIdempotencyMetadata = Readonly<{
  idempotencyKeyHash: string;
  requestFingerprint: string;
}>;

function canonicalJson(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(",")}}`;
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function createOrderIdempotencyMetadata(
  request: OrderCreationRequest,
): OrderIdempotencyMetadata {
  return {
    idempotencyKeyHash: sha256(request.idempotencyKey),
    // The high-entropy key salts the payload fingerprint so a database leak
    // does not leave a plain dictionary hash of guest PII.
    requestFingerprint: sha256(
      `${request.idempotencyKey}\0${canonicalJson(request)}`,
    ),
  };
}
