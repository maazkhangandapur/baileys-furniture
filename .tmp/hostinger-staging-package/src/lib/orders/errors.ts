export type OrderPersistenceErrorCode =
  | "IDEMPOTENCY_CONFLICT"
  | "CATALOGUE_CHANGED"
  | "PERSISTENCE_UNAVAILABLE";

export class OrderPersistenceError extends Error {
  readonly code: OrderPersistenceErrorCode;

  constructor(code: OrderPersistenceErrorCode, message: string) {
    super(message);
    this.name = "OrderPersistenceError";
    this.code = code;
  }
}

export class OrderRateLimitUnavailableError extends Error {
  constructor() {
    super("Order submission abuse protection is unavailable.");
    this.name = "OrderRateLimitUnavailableError";
  }
}
