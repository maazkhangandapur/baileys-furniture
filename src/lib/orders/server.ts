import "server-only";

import { previewCurrentServerCheckout } from "@/lib/checkout/server";
import type { OrderCreationRequest } from "./contract";
import {
  buildOrderSnapshotDraft,
  type OrderSnapshotDraft,
  type SafeOrderConfirmation,
} from "./foundation";
import { createOrderIdempotencyMetadata } from "./idempotency";

export type PreparedOrderTransaction = Readonly<{
  idempotencyKeyHash: string;
  requestFingerprint: string;
  snapshot: OrderSnapshotDraft;
}>;

export type AtomicOrderCreateResult = Readonly<{
  outcome: "created" | "replayed";
  confirmation: SafeOrderConfirmation;
  orderId?: string;
}>;

/**
 * Implementations must use one database transaction. A duplicate key
 * with the same fingerprint returns the existing minimal confirmation; the
 * same key with another fingerprint is a conflict. No implementation or
 * externally reachable entry point exists in Phase 6A.
 */
export interface AtomicOrderRepository {
  createAtomically(
    prepared: PreparedOrderTransaction,
    paymentIntentId?: string,
    userId?: string | null,
  ): Promise<AtomicOrderCreateResult>;
}

/**
 * Reuses the live pricing, availability, configuration and delivery engines
 * against uncached submission-time catalogue data.
 */
export async function prepareServerOrderTransaction(
  request: OrderCreationRequest,
): Promise<PreparedOrderTransaction> {
  const preview = await previewCurrentServerCheckout(request);
  return {
    ...createOrderIdempotencyMetadata(request),
    snapshot: buildOrderSnapshotDraft(request, preview),
  };
}
