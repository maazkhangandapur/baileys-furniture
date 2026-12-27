import "server-only";

import { getOrderTurnstileConfig } from "./config.server";
import {
  verifyTurnstileToken,
  type TurnstileVerificationResult,
} from "./turnstile-verification";

export function verifyOrderTurnstile(
  token: string,
): Promise<TurnstileVerificationResult> {
  return verifyTurnstileToken(token, getOrderTurnstileConfig());
}
