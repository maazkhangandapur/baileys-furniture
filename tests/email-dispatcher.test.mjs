import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

test("Email subsystem configuration and Resend singleton enforce strict server isolation", async () => {
  const [resendModule, envExample] = await Promise.all([
    readFile(
      path.join(repositoryRoot, "src/lib/email/resend.ts"),
      "utf8",
    ),
    readFile(path.join(repositoryRoot, ".env.example"), "utf8"),
  ]);

  // Server-only boundary
  assert.match(resendModule, /import "server-only";/);

  // Singleton Resend instance & env fallback checks
  assert.match(resendModule, /export function getResendClient\(\)/);
  assert.match(resendModule, /process\.env\.RESEND_API_KEY/);
  assert.match(resendModule, /export function getEmailFrom\(\)/);
  assert.match(resendModule, /export function getAppUrl\(\)/);
  assert.match(
    resendModule,
    /Baileys Furniture <orders@baileysfurniture\.co\.uk>/,
  );

  // Documented environment variables in .env.example
  assert.match(envExample, /RESEND_API_KEY=/);
  assert.match(
    envExample,
    /EMAIL_FROM=Baileys Furniture <orders@baileysfurniture\.co\.uk>/,
  );
  assert.match(envExample, /NEXT_PUBLIC_APP_URL=https:\/\/baileysfurniture\.co\.uk/);
});

test("OrderConfirmationEmail template contains brand layout, line items, and tracking CTA", async () => {
  const template = await readFile(
    path.join(
      repositoryRoot,
      "src/lib/email/templates/order-confirmation.tsx",
    ),
    "utf8",
  );

  // React Email components
  assert.match(template, /@react-email\/components/);
  assert.match(template, /Html/);
  assert.match(template, /Preview/);
  assert.match(template, /Body/);
  assert.match(template, /Container/);
  assert.match(template, /Heading/);
  assert.match(template, /Text/);
  assert.match(template, /Button/);

  // Brand and Header
  assert.match(template, /BAILEYS FURNITURE/);
  assert.match(template, /Handcrafted Luxury Beds & Furniture/);
  assert.match(template, /Thank you for your order/);

  // Customer & Delivery Information
  assert.match(template, /order\.customerFullName/);
  assert.match(template, /order\.customerEmail/);
  assert.match(template, /order\.customerMobile/);
  assert.match(template, /order\.deliveryAddressLine1/);
  assert.match(template, /order\.deliveryPostcode/);
  assert.match(template, /order\.deliveryFloorNumber/);
  assert.match(template, /order\.deliveryHasSuitableWorkingLift/);

  // Payment Method: Cash on Delivery
  assert.match(template, /Cash on Delivery \(COD\)/);
  assert.match(template, /order\.orderPaymentTotalPence/);
  assert.match(template, /order\.floorHandlingChargePence/);

  // Configured line items and assembly
  assert.match(template, /item\.configurations/);
  assert.match(template, /cfg\.optionGroupLabel/);
  assert.match(template, /cfg\.optionValueLabel/);
  assert.match(template, /item\.assembly/);
  assert.match(template, /Pay technician directly after completion/);

  // Tracking Action Link
  assert.match(template, /track-order\/\?ref=/);
  assert.match(template, /Track Your Order Status/);
});

test("OrderStatusUpdateEmail template covers confirmed, delivered, and cancelled workflows", async () => {
  const template = await readFile(
    path.join(
      repositoryRoot,
      "src/lib/email/templates/order-status-update.tsx",
    ),
    "utf8",
  );

  // Status transitions handling
  assert.match(template, /ORDER CONFIRMED/);
  assert.match(template, /DELIVERED/);
  assert.match(template, /CANCELLED/);
  assert.match(template, /fromStatus/);
  assert.match(template, /toStatus/);

  // Cash on delivery reminders for confirmed orders
  assert.match(template, /Cash on Delivery Reminder/);
  assert.match(template, /orderPaymentTotalPence/);

  // Tracking CTA
  assert.match(template, /track-order\/\?ref=/);
  assert.match(template, /View Live Tracking & Details/);
});

test("Email dispatcher enforces non-blocking, strict error suppression and validation", async () => {
  const dispatcher = await readFile(
    path.join(repositoryRoot, "src/lib/email/dispatcher.ts"),
    "utf8",
  );

  // Server boundary
  assert.match(dispatcher, /import "server-only";/);

  // Required dispatch signatures
  assert.match(dispatcher, /export async function sendOrderConfirmationEmail/);
  assert.match(dispatcher, /export async function sendOrderStatusUpdateEmail/);

  // Input validation
  assert.match(dispatcher, /EMAIL_REGEX/);
  assert.match(dispatcher, /isValidEmail/);

  // Missing config safety checks
  assert.match(dispatcher, /RESEND_API_KEY.*not configured/);
  assert.match(dispatcher, /getResendClient\(\)/);

  // Strict error catching without throwing
  assert.match(dispatcher, /try \{/);
  assert.match(dispatcher, /\} catch \(error\) \{/);
  assert.match(dispatcher, /console\.error\(/);
  assert.doesNotMatch(dispatcher, /throw error;/);
});

test("Order placement and admin status update routes wire non-blocking email triggers", async () => {
  const [orderRoute, adminActions] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/app/api/orders/route.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/admin/orders/actions.ts"), "utf8"),
  ]);

  // Order route triggers order confirmation email detached from commit
  assert.match(orderRoute, /sendOrderConfirmationEmail/);
  assert.match(orderRoute, /result\.outcome === "created"/);
  assert.match(orderRoute, /void sendOrderConfirmationEmail/);

  // Stays compliant with route safety constraints
  assert.doesNotMatch(orderRoute, /console\.(log|info|warn|error)/);

  // Admin status update triggers status notification email
  assert.match(adminActions, /sendOrderStatusUpdateEmail/);
  assert.match(adminActions, /result\.fromStatus !== result\.toStatus/);
  assert.match(adminActions, /void sendOrderStatusUpdateEmail/);
});
