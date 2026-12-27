import "server-only";

import type { Json } from "@/types/database";
import { OrderPersistenceError } from "./errors";
import { toSafeOrderConfirmation, type OrderStatus } from "./foundation";
import type {
  AtomicOrderCreateResult,
  AtomicOrderRepository,
  PreparedOrderTransaction,
} from "./server";
import { createOrderBackendClient } from "./database.server";

type RpcFailure = Readonly<{ code?: string; message?: string }>;

function persistenceFailure(error: RpcFailure | null): never {
  if (
    error?.code === "PT409" &&
    error.message?.includes("ORDER_IDEMPOTENCY_CONFLICT")
  ) {
    throw new OrderPersistenceError(
      "IDEMPOTENCY_CONFLICT",
      "This request key was already used for different order details.",
    );
  }
  if (
    error?.code === "PT409" &&
    (error.message?.includes("ORDER_CATALOGUE_CHANGED") ||
      error.message?.includes("ORDER_DELIVERY_CHANGED"))
  ) {
    throw new OrderPersistenceError(
      "CATALOGUE_CHANGED",
      "The basket changed while the order was being placed.",
    );
  }
  throw new OrderPersistenceError(
    "PERSISTENCE_UNAVAILABLE",
    "Order storage is temporarily unavailable.",
  );
}

export class SupabaseAtomicOrderRepository implements AtomicOrderRepository {
  async createAtomically(
    prepared: PreparedOrderTransaction,
    paymentIntentId?: string,
    userId?: string | null,
  ): Promise<AtomicOrderCreateResult> {
    let result;
    try {
      if (paymentIntentId) {
        result = await createOrderBackendClient()
          .rpc("create_card_order", {
            p_idempotency_key_hash: prepared.idempotencyKeyHash,
            p_request_fingerprint: prepared.requestFingerprint,
            p_snapshot: prepared.snapshot as unknown as Json,
            p_payment_intent_id: paymentIntentId,
            p_user_id: userId ?? null,
          })
          .single();
      } else {
        result = await createOrderBackendClient()
          .rpc("create_cod_order", {
            p_idempotency_key_hash: prepared.idempotencyKeyHash,
            p_request_fingerprint: prepared.requestFingerprint,
            p_snapshot: prepared.snapshot as unknown as Json,
            p_user_id: userId ?? null,
          })
          .single();
      }
    } catch {
      return persistenceFailure(null);
    }

    if (result.error || !result.data) persistenceFailure(result.error);
    const row = result.data as {
      outcome: string;
      order_reference: string;
      status: string;
      order_payment_total_pence: number;
      assembly_total_pence: number;
      order_id?: string;
    };
    if (
      (row.outcome !== "created" && row.outcome !== "replayed") ||
      !/^BF-[0-9A-F]{4}(?:-[0-9A-F]{4}){3}$/.test(row.order_reference) ||
      (row.status !== "new" && row.status !== "confirmed") ||
      !Number.isSafeInteger(row.order_payment_total_pence) ||
      !Number.isSafeInteger(row.assembly_total_pence)
    ) {
      return persistenceFailure(null);
    }

    return {
      outcome: row.outcome as "created" | "replayed",
      confirmation: toSafeOrderConfirmation({
        orderReference: row.order_reference,
        status: row.status as OrderStatus,
        orderPaymentTotalPence: row.order_payment_total_pence,
        assemblyTotalPence: row.assembly_total_pence,
      }),
      orderId: row.order_id,
    };
  }
}

const repository = new SupabaseAtomicOrderRepository();

export function createOrderAtomically(
  prepared: PreparedOrderTransaction,
  paymentIntentId?: string,
  userId?: string | null,
): Promise<AtomicOrderCreateResult> {
  return repository.createAtomically(prepared, paymentIntentId, userId);
}
