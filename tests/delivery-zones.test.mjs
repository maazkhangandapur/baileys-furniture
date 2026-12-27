import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  AdminAuthorizationError,
  authorizeDeliveryZoneAdmin,
} from "../src/lib/admin/authorization.ts";
import {
  InvalidDeliveryZoneRuleError,
  parseDeliveryZoneRuleFormData,
} from "../src/lib/admin/delivery-zone-contract.ts";
import {
  APPROVED_DELIVERY_AREAS,
  APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION,
  buildApprovedDeliveryAreaRuleInputs,
  inspectApprovedDeliveryAreaImport,
} from "../src/lib/admin/approved-delivery-areas.ts";
import {
  evaluateDeliveryPostcode,
  getUkPostcodeArea,
  normalizeDeliveryRulePattern,
  normalizeUkPostcode,
  resolveDeliveryEligibilityWithDecisionLoader,
} from "../src/lib/checkout/delivery.ts";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function rule(id, matchType, normalizedPattern, decision, enabled = true) {
  return { id, matchType, normalizedPattern, decision, enabled };
}

test("UK postcode and rule patterns normalize without broad prefix semantics", () => {
  assert.equal(normalizeUkPostcode(" e14 5ab "), "E14 5AB");
  assert.equal(normalizeUkPostcode("GIR 0AA"), "GIR 0AA");
  assert.equal(normalizeUkPostcode("E14"), null);
  assert.equal(normalizeUkPostcode("ZZ1 1ZZ"), null);
  assert.equal(getUkPostcodeArea(" e14 5ab "), "E");
  assert.equal(getUkPostcodeArea("EX2 4XX"), "EX");
  assert.equal(getUkPostcodeArea("EC1A 1AA"), "EC");
  assert.equal(getUkPostcodeArea("EN1 1AA"), "EN");
  assert.equal(getUkPostcodeArea("NW1 1AA"), "NW");
  assert.equal(getUkPostcodeArea("SW1A 1AA"), "SW");
  assert.equal(normalizeDeliveryRulePattern("area", " e "), "E");
  assert.equal(normalizeDeliveryRulePattern("area", "ex"), "EX");
  assert.equal(normalizeDeliveryRulePattern("area", "E1"), null);
  assert.equal(normalizeDeliveryRulePattern("outward", " e14 "), "E14");
  assert.equal(normalizeDeliveryRulePattern("sector", "e14 5"), "E145");
  assert.equal(normalizeDeliveryRulePattern("full_postcode", "e14 5ab"), "E145AB");
});

test("UK postcode syntax accepts legitimate London and uncommon standard formats", () => {
  const validFormats = new Map([
    ["WC2N5DU", "WC2N 5DU"],
    ["EC1N8JT", "EC1N 8JT"],
    ["EC1M3JB", "EC1M 3JB"],
    ["EC4M 7RF", "EC4M 7RF"],
    ["W1A 1HQ", "W1A 1HQ"],
    ["N1C 4AG", "N1C 4AG"],
    ["DN55 1PT", "DN55 1PT"],
    ["GIR 0AA", "GIR 0AA"],
  ]);
  for (const [input, expected] of validFormats) {
    assert.equal(normalizeUkPostcode(input), expected, input);
  }

  for (const malformed of [
    "EC1I 8JT",
    "WC2N 5CI",
    "EC1N 8J",
    "EC1N8JTEXTRA",
    "Q1 1AA",
  ]) {
    assert.equal(normalizeUkPostcode(malformed), null, malformed);
  }

  assert.equal(normalizeDeliveryRulePattern("outward", "ec1n"), "EC1N");
  assert.equal(normalizeDeliveryRulePattern("outward", "ec1m"), "EC1M");
  assert.equal(normalizeDeliveryRulePattern("outward", "wc2n"), "WC2N");
  assert.equal(normalizeDeliveryRulePattern("sector", "ec1n 8"), "EC1N8");
  assert.equal(normalizeDeliveryRulePattern("full_postcode", "ec1n 8jt"), "EC1N8JT");
  assert.equal(normalizeDeliveryRulePattern("outward", "ec1i"), null);
});

test("corrected syntax is classified separately from delivery-area eligibility", () => {
  const rules = [
    rule("ec", "area", "EC", "allow"),
    rule("e", "area", "E", "allow"),
    rule("n", "area", "N", "allow"),
    rule("w", "area", "W", "allow"),
  ];

  assert.equal(evaluateDeliveryPostcode("WC2N5DU", rules).state, "ineligible");
  assert.equal(evaluateDeliveryPostcode("EC1N8JT", rules).state, "eligible");
  assert.equal(evaluateDeliveryPostcode("EC1M3JB", rules).state, "eligible");
  assert.equal(evaluateDeliveryPostcode("EC4M7RF", rules).state, "eligible");
  assert.equal(evaluateDeliveryPostcode("EX2 4XX", rules).state, "ineligible");
  assert.equal(evaluateDeliveryPostcode("NG1 1AA", rules).state, "ineligible");
  assert.equal(evaluateDeliveryPostcode("WC1A 1AA", rules).state, "ineligible");
  assert.equal(evaluateDeliveryPostcode("not a postcode", rules).state, "invalid");
});

test("area rules use the parsed postcode area rather than unsafe prefixes", () => {
  const eRules = [rule("e", "area", "E", "allow")];
  assert.equal(evaluateDeliveryPostcode("E1 6AN", eRules).state, "eligible");
  assert.equal(evaluateDeliveryPostcode("EX2 4XX", eRules).state, "ineligible");

  const nRules = [rule("n", "area", "N", "allow")];
  assert.equal(evaluateDeliveryPostcode("N1 1AA", nRules).state, "eligible");
  assert.equal(evaluateDeliveryPostcode("NG1 1AA", nRules).state, "ineligible");

  const wRules = [rule("w", "area", "W", "allow")];
  assert.equal(evaluateDeliveryPostcode("W1A 1AA", wRules).state, "eligible");
  assert.equal(evaluateDeliveryPostcode("WC1A 1AA", wRules).state, "ineligible");
});

test("all 30 finalized postcode areas, including GU and RG, are eligible in full", () => {
  const approvedAreas = [
    ["AL", "AL1 1AA"], ["BR", "BR1 1AA"], ["CM", "CM1 1AA"],
    ["CR", "CR0 1AA"], ["CT", "CT1 1AA"], ["DA", "DA1 1AA"],
    ["E", "E1 1AA"], ["EC", "EC1A 1AA"], ["EN", "EN1 1AA"],
    ["GU", "GU1 1AA"], ["HA", "HA1 1AA"], ["HP", "HP1 1AA"],
    ["IG", "IG1 1AA"], ["KT", "KT1 1AA"], ["ME", "ME1 1AA"],
    ["N", "N1 1AA"], ["NW", "NW1 1AA"], ["RG", "RG1 1AA"],
    ["RH", "RH1 1AA"], ["RM", "RM1 1AA"], ["SE", "SE1 1AA"],
    ["SG", "SG1 1AA"], ["SL", "SL1 1AA"], ["SM", "SM1 1AA"],
    ["SS", "SS1 1AA"], ["SW", "SW1A 1AA"], ["TW", "TW1 1AA"],
    ["UB", "UB1 1AA"], ["W", "W1A 1AA"], ["WD", "WD1 1AA"],
  ];
  const rules = approvedAreas.map(([area]) =>
    rule(`area-${area}`, "area", area, "allow"),
  );

  assert.equal(approvedAreas.length, 30);
  for (const [area, postcode] of approvedAreas) {
    assert.equal(
      evaluateDeliveryPostcode(postcode, rules).state,
      "eligible",
      `${area} should be eligible`,
    );
  }
});

test("outward districts match exactly so E1 does not include E10", () => {
  const rules = [rule("e1", "outward", "E1", "allow")];
  assert.equal(evaluateDeliveryPostcode("E1 6AN", rules).state, "eligible");
  assert.equal(evaluateDeliveryPostcode("E10 6AB", rules).state, "ineligible");
});

test("most-specific allow and deny exceptions override broader districts", () => {
  const allowException = [
    rule("broad-deny", "outward", "E14", "deny"),
    rule("specific-allow", "full_postcode", "E145AB", "allow"),
  ];
  const allowed = evaluateDeliveryPostcode("E14 5AB", allowException);
  assert.equal(allowed.state, "eligible");
  assert.equal(allowed.matchedRuleId, "specific-allow");

  const denyException = [
    rule("broad-allow", "outward", "E14", "allow"),
    rule("sector-deny", "sector", "E145", "deny"),
  ];
  const denied = evaluateDeliveryPostcode("E14 5AB", denyException);
  assert.equal(denied.state, "ineligible");
  assert.equal(denied.matchedRuleId, "sector-deny");
});

test("area, outward, sector, and full-postcode precedence is deterministic", () => {
  const rules = [
    rule("area-allow", "area", "E", "allow"),
    rule("outward-deny", "outward", "E14", "deny"),
    rule("sector-allow", "sector", "E145", "allow"),
    rule("full-deny", "full_postcode", "E145AB", "deny"),
  ];

  assert.equal(evaluateDeliveryPostcode("E1 1AA", rules).matchedRuleId, "area-allow");
  assert.equal(evaluateDeliveryPostcode("E14 6AA", rules).matchedRuleId, "outward-deny");
  assert.equal(evaluateDeliveryPostcode("E14 5AD", rules).matchedRuleId, "sector-allow");
  assert.equal(evaluateDeliveryPostcode("E14 5AB", rules).matchedRuleId, "full-deny");
});

test("deny wins equal-specificity conflicts and disabled rules are ignored", () => {
  const conflicts = [
    rule("allow", "outward", "CR0", "allow"),
    rule("deny", "outward", "CR0", "deny"),
  ];
  assert.equal(evaluateDeliveryPostcode("CR0 1AA", conflicts).matchedRuleId, "deny");
  const disabledDeny = [
    rule("allow", "outward", "CR0", "allow"),
    rule("deny", "full_postcode", "CR01AA", "deny", false),
  ];
  assert.equal(evaluateDeliveryPostcode("CR0 1AA", disabledDeny).state, "eligible");
  assert.equal(evaluateDeliveryPostcode("CR0 1AA", []).state, "unconfigured");
});

test("authoritative postcode decisions map safely and query failures fail closed", async () => {
  let normalizedInput = null;
  const eligible = await resolveDeliveryEligibilityWithDecisionLoader(
    "sw1a 1aa",
    async (postcode) => {
      normalizedInput = postcode;
      return "eligible";
    },
  );
  assert.equal(normalizedInput, "SW1A1AA");
  assert.equal(eligible.state, "eligible");
  assert.equal(eligible.matchedRuleId, null);
  assert.match(eligible.message, /1–3 working days/);
  assert.doesNotMatch(eligible.message, /[ÂÃâ]/);

  const ineligible = await resolveDeliveryEligibilityWithDecisionLoader(
    "SW1A 1AA",
    async () => "ineligible",
  );
  assert.equal(ineligible.state, "ineligible");

  const unconfigured = await resolveDeliveryEligibilityWithDecisionLoader(
    "SW1A 1AA",
    async () => "unconfigured",
  );
  assert.equal(unconfigured.state, "unconfigured");
  assert.equal(
    unconfigured.message,
    "Delivery coverage could not be confirmed. Please try again later or contact us.",
  );

  const result = await resolveDeliveryEligibilityWithDecisionLoader(
    "SW1A 1AA",
    async () => {
      throw new Error("network unavailable");
    },
  );
  assert.equal(result.state, "unavailable");
  assert.equal(result.eligible, false);
  let queried = false;
  const malformed = await resolveDeliveryEligibilityWithDecisionLoader(
    "not-a-postcode",
    async () => {
      queried = true;
      return "eligible";
    },
  );
  assert.equal(malformed.state, "invalid");
  assert.equal(queried, false);
});

test("admin authorization rejects anonymous and non-owner callers", async () => {
  await assert.rejects(
    authorizeDeliveryZoneAdmin({
      getAuthenticatedUser: async () => null,
      isConfiguredOwner: async () => true,
    }),
    (error) =>
      error instanceof AdminAuthorizationError && error.code === "UNAUTHENTICATED",
  );
  await assert.rejects(
    authorizeDeliveryZoneAdmin({
      getAuthenticatedUser: async () => ({ id: "user-1" }),
      isConfiguredOwner: async () => false,
    }),
    (error) =>
      error instanceof AdminAuthorizationError && error.code === "NOT_AUTHORIZED",
  );
});

test("only an explicitly configured owner passes authorization", async () => {
  const checked = [];
  const user = await authorizeDeliveryZoneAdmin({
    getAuthenticatedUser: async () => ({ id: "owner-id" }),
    isConfiguredOwner: async (userId) => {
      checked.push(userId);
      return userId === "owner-id";
    },
  });
  assert.equal(user.id, "owner-id");
  assert.deepEqual(checked, ["owner-id"]);
});

test("admin rule input is normalized and malformed rules are rejected", () => {
  const form = new FormData();
  form.set("matchType", "sector");
  form.set("pattern", "e14 5");
  form.set("decision", "deny");
  form.set("enabled", "on");
  form.set("description", "Specific exception");
  form.set("notes", "Reviewed by owner");
  assert.deepEqual(parseDeliveryZoneRuleFormData(form), {
    match_type: "sector",
    normalized_pattern: "E145",
    decision: "deny",
    enabled: true,
    description: "Specific exception",
    notes: "Reviewed by owner",
  });
  form.set("pattern", "E1* vulnerable-prefix");
  assert.throws(
    () => parseDeliveryZoneRuleFormData(form),
    InvalidDeliveryZoneRuleError,
  );
});

test("migration protects audit fields and restricts owner writes to business columns", async () => {
  const migration = await readFile(
    path.join(repositoryRoot, "supabase/migrations/202610120001_delivery_zone_management.sql"),
    "utf8",
  );
  assert.match(migration, /create table public\.delivery_zone_rules/);
  assert.match(migration, /create table public\.delivery_zone_admins/);
  assert.match(migration, /enable row level security/g);
  assert.match(migration, /public\.is_delivery_zone_owner\(\)/);
  assert.match(migration, /new\.id := old\.id/);
  assert.match(migration, /new\.created_by := old\.created_by/);
  assert.match(migration, /new\.created_at := old\.created_at/);
  assert.match(migration, /new\.created_by := auth\.uid\(\)/);
  assert.match(migration, /new\.updated_by := auth\.uid\(\)/);
  assert.match(migration, /new\.updated_at := now\(\)/);
  assert.doesNotMatch(
    migration,
    /grant\s+(?:select,\s*)?(?:insert|update)(?:,|\s+on)[^;]*delivery_zone_rules/i,
  );
  const insertGrant = migration.match(
    /grant insert \(([\s\S]*?)\) on public\.delivery_zone_rules to authenticated;/i,
  )?.[1];
  const updateGrant = migration.match(
    /grant update \(([\s\S]*?)\) on public\.delivery_zone_rules to authenticated;/i,
  )?.[1];
  const editableColumns = [
    "match_type",
    "normalized_pattern",
    "decision",
    "enabled",
    "description",
    "notes",
  ];
  assert.ok(insertGrant);
  assert.ok(updateGrant);
  for (const column of editableColumns) {
    assert.match(insertGrant, new RegExp(`\\b${column}\\b`));
    assert.match(updateGrant, new RegExp(`\\b${column}\\b`));
  }
  for (const protectedColumn of ["id", "created_by", "updated_by", "created_at", "updated_at"]) {
    assert.doesNotMatch(insertGrant, new RegExp(`\\b${protectedColumn}\\b`));
    assert.doesNotMatch(updateGrant, new RegExp(`\\b${protectedColumn}\\b`));
  }
  assert.match(migration, /grant select, delete on table public\.delivery_zone_rules to authenticated/);
  assert.doesNotMatch(migration, /grant (select|insert|update|delete|all)[^;]*delivery_zone_rules[^;]*anon/i);
  assert.doesNotMatch(migration, /insert\s+into\s+public\.(delivery_zone_rules|delivery_zone_admins)/i);
});

test("additive area migration changes schema and eligibility only", async () => {
  const migration = await readFile(
    path.join(repositoryRoot, "supabase/migrations/202610130001_full_approved_delivery_areas.sql"),
    "utf8",
  );

  assert.match(migration, /match_type in \('area', 'outward', 'sector', 'full_postcode'\)/);
  assert.match(migration, /create or replace function public\.check_delivery_postcode/);
  assert.match(
    migration,
    /matching_rule\.match_type = 'area'[\s\S]*substring\(p_normalized_postcode from '\^\(\[A-Z\]\+\)'\)/,
  );
  assert.match(
    migration,
    /when 'full_postcode' then 4[\s\S]*when 'sector' then 3[\s\S]*when 'outward' then 2/,
  );
  assert.doesNotMatch(migration, /set_config\s*\(/i);
  assert.doesNotMatch(migration, /do\s+\$\$/i);
  assert.doesNotMatch(
    migration,
    /(?:insert\s+into|update|delete\s+from)\s+public\.delivery_zone_rules/i,
  );
});

test("additive syntax migration mirrors TypeScript formats without changing rules", async () => {
  const migration = await readFile(
    path.join(repositoryRoot, "supabase/migrations/202610130002_expand_uk_postcode_syntax.sql"),
    "utf8",
  );
  const rpcPattern = migration.match(
    /p_normalized_postcode !~ '([^']+)'/,
  )?.[1];
  const outwardPattern = migration.match(
    /match_type = 'outward' and normalized_pattern ~ '([^']+)'/,
  )?.[1];
  const sectorPattern = migration.match(
    /match_type = 'sector' and normalized_pattern ~ '([^']+)'/,
  )?.[1];
  assert.ok(rpcPattern);
  assert.ok(outwardPattern);
  assert.ok(sectorPattern);

  const sqlPostcodeSyntax = new RegExp(rpcPattern);
  const sqlOutwardSyntax = new RegExp(outwardPattern);
  const sqlSectorSyntax = new RegExp(sectorPattern);
  for (const postcode of [
    "WC2N5DU",
    "EC1N8JT",
    "EC1M3JB",
    "EC4M7RF",
    "W1A1HQ",
    "N1C4AG",
    "DN551PT",
    "GIR0AA",
  ]) {
    assert.equal(sqlPostcodeSyntax.test(postcode), true, postcode);
  }
  for (const malformed of ["EC1I8JT", "WC2N5CI", "EC1N8J", "Q11AA"]) {
    assert.equal(sqlPostcodeSyntax.test(malformed), false, malformed);
  }
  for (const outward of ["WC2N", "EC1N", "EC1M", "EC4M", "W1A", "N1C"]) {
    assert.equal(sqlOutwardSyntax.test(outward), true, outward);
  }
  assert.equal(sqlSectorSyntax.test("EC1N8"), true);

  const classifyWithApprovedAreaRules = (postcode) => {
    if (!sqlPostcodeSyntax.test(postcode)) return "invalid";
    const area = postcode.match(/^[A-Z]+/)?.[0];
    return APPROVED_DELIVERY_AREAS.includes(area) ? "eligible" : "ineligible";
  };
  assert.equal(classifyWithApprovedAreaRules("WC2N5DU"), "ineligible");
  assert.equal(classifyWithApprovedAreaRules("EC1N8JT"), "eligible");
  assert.equal(classifyWithApprovedAreaRules("EC1M3JB"), "eligible");

  assert.match(migration, /create or replace function public\.check_delivery_postcode/);
  assert.match(migration, /substring\(p_normalized_postcode from '\^\(\[A-Z\]\+\)'\)/);
  assert.match(migration, /when 'full_postcode' then 4[\s\S]*when 'sector' then 3[\s\S]*when 'outward' then 2/);
  assert.match(migration, /does not prove that a postcode is allocated or exists/i);
  assert.doesNotMatch(
    migration,
    /(?:insert\s+into|update|delete\s+from)\s+public\.delivery_zone_rules/i,
  );
});

test("bulk import prepares exactly 30 enabled area ALLOW rules", () => {
  const expectedAreas = [
    "AL", "BR", "CM", "CR", "CT", "DA", "E", "EC", "EN", "GU",
    "HA", "HP", "IG", "KT", "ME", "N", "NW", "RG", "RH", "RM",
    "SE", "SG", "SL", "SM", "SS", "SW", "TW", "UB", "W", "WD",
  ];

  assert.deepEqual(APPROVED_DELIVERY_AREAS, expectedAreas);
  assert.equal(new Set(APPROVED_DELIVERY_AREAS).size, 30);
  assert.equal(APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION, "IMPORT 30 AREA RULES");
  const inputs = buildApprovedDeliveryAreaRuleInputs();
  assert.equal(inputs.length, 30);
  assert.deepEqual(inputs.map((input) => input.normalized_pattern), expectedAreas);
  for (const input of inputs) {
    assert.equal(input.match_type, "area");
    assert.equal(input.decision, "allow");
    assert.equal(input.enabled, true);
  }
});

test("bulk import preview flags duplicates and exact-area enabled DENY conflicts", () => {
  const preview = inspectApprovedDeliveryAreaImport([
    { id: "existing-e", match_type: "area", normalized_pattern: "E", decision: "allow", enabled: false },
    { id: "deny-gu", match_type: "outward", normalized_pattern: "GU1", decision: "deny", enabled: true },
    { id: "disabled-rg", match_type: "sector", normalized_pattern: "RG11", decision: "deny", enabled: false },
    { id: "deny-ex", match_type: "outward", normalized_pattern: "EX2", decision: "deny", enabled: true },
  ]);
  const byArea = new Map(preview.map((item) => [item.area, item]));

  assert.deepEqual(byArea.get("E")?.duplicateRuleIds, ["existing-e"]);
  assert.deepEqual(byArea.get("E")?.conflictingDenyRuleIds, []);
  assert.deepEqual(byArea.get("GU")?.conflictingDenyRuleIds, ["deny-gu"]);
  assert.deepEqual(byArea.get("RG")?.conflictingDenyRuleIds, []);
});

test("public postcode RPC returns one decision without enumerating rule data", async () => {
  const migration = await readFile(
    path.join(repositoryRoot, "supabase/migrations/202610120001_delivery_zone_management.sql"),
    "utf8",
  );
  const rpc = migration.match(
    /create function public\.check_delivery_postcode\([\s\S]*?\$\$;/i,
  )?.[0];
  assert.ok(rpc);
  assert.match(rpc, /returns text/);
  assert.match(rpc, /security definer/);
  assert.match(rpc, /set search_path = ''/);
  assert.match(rpc, /then 'invalid'/);
  assert.match(rpc, /then 'unconfigured'/);
  assert.match(rpc, /then 'eligible'/);
  assert.match(rpc, /else 'ineligible'/);
  assert.match(rpc, /when 'full_postcode' then 3[\s\S]*when 'sector' then 2/);
  assert.match(rpc, /case matching_rule\.decision when 'deny' then 1 else 0 end desc/);
  assert.match(rpc, /where matching_rule\.enabled/);
  assert.match(rpc, /limit 1/);
  assert.doesNotMatch(rpc, /rule\.id|description|notes|created_by|updated_by|created_at|updated_at/);
  assert.doesNotMatch(rpc, /execute\s+|format\s*\(/i);
  assert.doesNotMatch(migration, /get_active_delivery_zone_rules/);
  assert.match(
    migration,
    /grant execute on function public\.check_delivery_postcode\(text\) to anon, authenticated/,
  );
});

test("admin mutations reauthorize server-side and checkout uses a fresh non-enumerating decision", async () => {
  const [actions, dashboard, adminServer, checkoutServer, ruleServer, endpoint] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/app/admin/delivery-zones/actions.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/components/admin/delivery-zone-dashboard.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/admin/delivery-zones.server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/checkout/server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/checkout/delivery-rules.server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/api/checkout/preview/route.ts"), "utf8"),
  ]);
  assert.equal((actions.match(/getDeliveryZoneAdminContext\(\)/g) ?? []).length, 5);
  assert.match(actions, /\.insert\(input\)/);
  assert.match(actions, /\.insert\(inputs\)/);
  assert.match(actions, /inspectApprovedDeliveryAreaImport\(existingRules\)/);
  assert.match(actions, /APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION/);
  assert.match(actions, /\.update\(input\)/);
  assert.match(actions, /\.update\(\{ enabled \}\)/);
  assert.match(actions, /\.delete\(\)/);
  assert.doesNotMatch(actions, /created_by|updated_by|created_at|updated_at/);
  assert.match(adminServer, /auth\.getUser\(\)/);
  assert.match(adminServer, /rpc\("is_delivery_zone_owner"\)/);
  assert.doesNotMatch(`${actions}\n${adminServer}`, /service[_-]?role/i);
  assert.doesNotMatch(actions, /set_config|request\.jwt\.claim\.sub/i);
  assert.match(dashboard, /Phase 5B\.2 approved-area import/);
  assert.match(dashboard, /disabled=\{bulkImportBlocked\}/);
  assert.match(dashboard, /importApprovedDeliveryAreaRules/);
  assert.match(checkoutServer, /getCurrentDeliveryEligibility/);
  assert.match(ruleServer, /cache: "no-store"/);
  assert.match(ruleServer, /check_delivery_postcode/);
  assert.match(ruleServer, /p_normalized_postcode/);
  assert.doesNotMatch(ruleServer, /get_active_delivery_zone_rules|\.from\("delivery_zone_rules"\)/);
  assert.match(endpoint, /consumeProcessRateLimit/);
});

test("admin delivery-zone rendering waits for a request before Supabase Auth", async () => {
  const [deliveryPage, loginPage, adminServer, supabaseServer] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/app/admin/delivery-zones/page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/admin/login/page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/admin/delivery-zones.server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/supabase/server.ts"), "utf8"),
  ]);
  const requestBoundary = deliveryPage.indexOf("await connection()");
  const protectedRead = deliveryPage.indexOf("listDeliveryZoneRulesForOwner()");

  assert.match(deliveryPage, /import \{ connection \} from "next\/server"/);
  assert.ok(requestBoundary >= 0);
  assert.ok(protectedRead > requestBoundary);
  assert.match(deliveryPage, /redirect\("\/admin\/login\/"\)/);
  assert.match(deliveryPage, /error\.code === "NOT_AUTHORIZED"/);
  assert.match(deliveryPage, /Owner access is not configured/);
  assert.match(adminServer, /supabase\.auth\.getUser\(\)/);
  assert.match(adminServer, /rpc\("is_delivery_zone_owner"\)/);
  assert.match(adminServer, /from\("delivery_zone_rules"\)/);
  assert.match(supabaseServer, /await cookies\(\)/);
  assert.doesNotMatch(`${deliveryPage}\n${adminServer}\n${supabaseServer}`, /use cache/);

  assert.doesNotMatch(loginPage, /createClient|supabase|auth\.getUser/);
  assert.doesNotMatch(loginPage, /connection\(\)/);
});
