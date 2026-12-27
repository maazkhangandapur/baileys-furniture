import { isOrderPlacementEnabled } from "@/lib/orders/config.server";
import { handleOrderSessionPost } from "@/lib/orders/session-http";
import { issueOrderSession } from "@/lib/orders/session.server";
import { getSiteUrl } from "@/lib/site-url";

export async function POST(request: Request): Promise<Response> {
  return handleOrderSessionPost(request, {
    placementEnabled: isOrderPlacementEnabled(),
    getExpectedOrigin: () => getSiteUrl().origin,
    issueSession: issueOrderSession,
  });
}
