"use client";

import { useActionState, useMemo, useState } from "react";

import type { DeliveryZoneRuleRow } from "@/types/database";
import { formatDeliveryRulePattern } from "@/lib/checkout/delivery";
import {
  createDeliveryZoneRule,
  deleteDeliveryZoneRule,
  importApprovedDeliveryAreaRules,
  toggleDeliveryZoneRule,
  updateDeliveryZoneRule,
  type DeliveryZoneActionState,
} from "@/app/admin/delivery-zones/actions";
import {
  APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION,
  inspectApprovedDeliveryAreaImport,
} from "@/lib/admin/approved-delivery-areas";

const matchTypeLabels = {
  area: "Postcode area",
  outward: "Outward district",
  sector: "Postcode sector",
  full_postcode: "Full postcode",
} as const;

const INITIAL_ACTION_STATE: DeliveryZoneActionState = {};

export function DeliveryZoneDashboard({
  rules,
}: Readonly<{ rules: readonly DeliveryZoneRuleRow[] }>) {
  const [search, setSearch] = useState("");
  const [decision, setDecision] = useState("all");
  const [enabled, setEnabled] = useState("all");
  const [importState, importAction, importPending] = useActionState(
    importApprovedDeliveryAreaRules,
    INITIAL_ACTION_STATE,
  );

  const importPreview = useMemo(
    () => inspectApprovedDeliveryAreaImport(rules),
    [rules],
  );
  const duplicateCount = importPreview.filter(
    (item) => item.duplicateRuleIds.length > 0,
  ).length;
  const conflictCount = importPreview.filter(
    (item) => item.conflictingDenyRuleIds.length > 0,
  ).length;
  const bulkImportBlocked = duplicateCount > 0 || conflictCount > 0;
  const filteredRules = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rules.filter((rule) => {
      if (decision !== "all" && rule.decision !== decision) return false;
      if (enabled !== "all" && String(rule.enabled) !== enabled) return false;
      if (!query) return true;
      return [rule.normalized_pattern, rule.description, rule.notes ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [decision, enabled, rules, search]);

  return (
    <div className="space-y-7">
      <section
        aria-labelledby="approved-area-import-heading"
        className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7"
      >
        <h2
          id="approved-area-import-heading"
          className="text-xl font-semibold text-neutral-950"
        >
          Phase 5B.2 approved-area import
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-neutral-600">
          Preview the 30 finalized area-level ALLOW rules. Importing creates all
          30 enabled rules in one atomic database statement. It never changes
          an existing rule.
        </p>

        <ul className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-10">
          {importPreview.map((item) => {
            const hasDuplicate = item.duplicateRuleIds.length > 0;
            const hasConflict = item.conflictingDenyRuleIds.length > 0;
            const status = hasConflict
              ? "DENY conflict"
              : hasDuplicate
                ? "Existing ALLOW"
                : "Ready";
            return (
              <li
                key={item.area}
                className={`rounded-lg border px-2 py-2 text-center ${
                  hasConflict
                    ? "border-red-200 bg-red-50 text-red-800"
                    : hasDuplicate
                      ? "border-amber-200 bg-amber-50 text-amber-800"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800"
                }`}
              >
                <span className="block text-sm font-bold">{item.area}</span>
                <span className="block text-[0.65rem] font-semibold">
                  {status}
                </span>
              </li>
            );
          })}
        </ul>

        {bulkImportBlocked ? (
          <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Import blocked: {duplicateCount} area(s) already have an ALLOW rule
            and {conflictCount} area(s) contain an enabled DENY rule. Review and
            resolve those rules manually; this importer will not overwrite or
            disable them.
          </p>
        ) : (
          <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            Preview passed: all 30 rules are new and no enabled DENY conflict
            was found.
          </p>
        )}

        <form action={importAction} className="mt-5 max-w-xl">
          <fieldset disabled={importPending} className="min-w-0 border-0 p-0">
            <label className="text-sm font-medium text-neutral-700">
              Type <strong>{APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION}</strong> to
              confirm
              <input
                name="confirmation"
                required
                pattern={APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION}
                autoComplete="off"
                className="checkout-input mt-2"
                disabled={bulkImportBlocked}
              />
            </label>
            <ActionFeedback state={importState} />
            <button
              type="submit"
              disabled={bulkImportBlocked}
              className="mt-3 min-h-11 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
            >
              {importPending ? "Importing rules..." : "Import 30 enabled ALLOW rules"}
            </button>
          </fieldset>
        </form>
      </section>

      <details className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
        <summary className="cursor-pointer text-lg font-semibold text-neutral-950">
          Add delivery rule
        </summary>
        <RuleForm action={createDeliveryZoneRule} submitLabel="Add rule" />
      </details>

      <section aria-labelledby="delivery-rules-heading" className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="delivery-rules-heading" className="text-xl font-semibold text-neutral-950">Delivery rules</h2>
            <p className="mt-1 text-sm text-neutral-600">{rules.length} configured · {rules.filter((rule) => rule.enabled).length} enabled</p>
          </div>
          <div className="grid w-full gap-3 sm:grid-cols-3 lg:w-auto">
            <label className="text-sm font-medium text-neutral-700">
              Search
              <input value={search} onChange={(event) => setSearch(event.target.value)} type="search" className="checkout-input mt-1 min-w-52" placeholder="Pattern or description" />
            </label>
            <label className="text-sm font-medium text-neutral-700">
              Decision
              <select value={decision} onChange={(event) => setDecision(event.target.value)} className="checkout-input mt-1">
                <option value="all">All</option>
                <option value="allow">Allow</option>
                <option value="deny">Deny</option>
              </select>
            </label>
            <label className="text-sm font-medium text-neutral-700">
              Status
              <select value={enabled} onChange={(event) => setEnabled(event.target.value)} className="checkout-input mt-1">
                <option value="all">All</option>
                <option value="true">Enabled</option>
                <option value="false">Disabled</option>
              </select>
            </label>
          </div>
        </div>

        <div className="mt-6 space-y-4">
          {filteredRules.length === 0 ? (
            <p className="rounded-xl bg-stone-100 p-5 text-sm text-neutral-600">No rules match the current filters.</p>
          ) : filteredRules.map((rule) => (
            <article key={rule.id} className="rounded-xl border border-stone-200 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-neutral-950">
                      {formatDeliveryRulePattern({ matchType: rule.match_type, normalizedPattern: rule.normalized_pattern })}
                    </h3>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${rule.decision === "allow" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>{rule.decision}</span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${rule.enabled ? "bg-blue-100 text-blue-800" : "bg-stone-200 text-stone-700"}`}>{rule.enabled ? "enabled" : "disabled"}</span>
                  </div>
                  <p className="mt-2 text-sm text-neutral-800">{rule.description}</p>
                  <p className="mt-1 text-xs text-neutral-500">{matchTypeLabels[rule.match_type]} · specificity {rule.match_type === "full_postcode" ? 4 : rule.match_type === "sector" ? 3 : rule.match_type === "outward" ? 2 : 1}</p>
                  {rule.notes ? <p className="mt-2 text-sm text-neutral-600">{rule.notes}</p> : null}
                </div>
                <ToggleRuleForm rule={rule} />
              </div>

              <div className="mt-4 grid gap-3 border-t border-stone-200 pt-4 lg:grid-cols-2">
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-neutral-700">Edit rule</summary>
                  <RuleForm action={updateDeliveryZoneRule} submitLabel="Save changes" rule={rule} />
                </details>
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-red-700">Delete rule</summary>
                  <DeleteRuleForm ruleId={rule.id} />
                </details>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function ActionFeedback({ state }: Readonly<{ state: DeliveryZoneActionState }>) {
  if (state.error) {
    return (
      <p
        role="alert"
        className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
      >
        {state.error}
      </p>
    );
  }
  if (state.success && state.message) {
    return (
      <p
        role="status"
        className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-900"
      >
        {state.message}
      </p>
    );
  }
  return null;
}

function ToggleRuleForm({ rule }: Readonly<{ rule: DeliveryZoneRuleRow }>) {
  const [state, action, isPending] = useActionState(
    toggleDeliveryZoneRule,
    INITIAL_ACTION_STATE,
  );

  return (
    <div className="flex flex-col items-end gap-1.5">
      <form action={action}>
        <input type="hidden" name="ruleId" value={rule.id} />
        <input type="hidden" name="enabled" value={String(!rule.enabled)} />
        <button
          type="submit"
          disabled={isPending}
          className="min-h-10 rounded-lg border border-stone-300 px-3 text-sm font-semibold text-neutral-700 disabled:opacity-50"
        >
          {isPending ? "Updating..." : rule.enabled ? "Disable" : "Enable"}
        </button>
      </form>
      {state.error ? (
        <p role="alert" className="text-xs font-medium text-red-700">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

function DeleteRuleForm({ ruleId }: Readonly<{ ruleId: string }>) {
  const [state, action, isPending] = useActionState(
    deleteDeliveryZoneRule,
    INITIAL_ACTION_STATE,
  );

  return (
    <form
      action={action}
      className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4"
    >
      <input type="hidden" name="ruleId" value={ruleId} />
      <label className="text-sm text-red-900">
        Type <strong>DELETE</strong> to confirm
        <input
          name="confirmation"
          required
          pattern="DELETE"
          autoComplete="off"
          className="checkout-input mt-2 border-red-300"
        />
      </label>
      <ActionFeedback state={state} />
      <button
        type="submit"
        disabled={isPending}
        className="mt-3 min-h-10 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
      >
        {isPending ? "Deleting..." : "Permanently delete"}
      </button>
    </form>
  );
}

function RuleForm({
  action,
  submitLabel,
  rule,
}: Readonly<{
  action: (
    prevState: DeliveryZoneActionState,
    formData: FormData,
  ) => Promise<DeliveryZoneActionState>;
  submitLabel: string;
  rule?: DeliveryZoneRuleRow;
}>) {
  const [state, formAction, isPending] = useActionState(
    action,
    INITIAL_ACTION_STATE,
  );

  return (
    <form action={formAction} className="mt-5 grid gap-4 sm:grid-cols-2">
      {rule ? <input type="hidden" name="ruleId" value={rule.id} /> : null}
      <label className="text-sm font-medium text-neutral-700">
        Match type
        <select name="matchType" defaultValue={rule?.match_type ?? "area"} className="checkout-input mt-1">
          <option value="area">Postcode area — e.g. E</option>
          <option value="outward">Outward district — e.g. E14</option>
          <option value="sector">Postcode sector — e.g. E14 5</option>
          <option value="full_postcode">Full postcode — e.g. E14 5AB</option>
        </select>
      </label>
      <label className="text-sm font-medium text-neutral-700">
        Postcode pattern
        <input name="pattern" required defaultValue={rule ? formatDeliveryRulePattern({ matchType: rule.match_type, normalizedPattern: rule.normalized_pattern }) : ""} className="checkout-input mt-1 uppercase" />
      </label>
      <label className="text-sm font-medium text-neutral-700">
        Decision
        <select name="decision" defaultValue={rule?.decision ?? "allow"} className="checkout-input mt-1">
          <option value="allow">Allow free delivery</option>
          <option value="deny">Deny delivery</option>
        </select>
      </label>
      <label className="flex min-h-12 items-center gap-3 self-end rounded-xl border border-stone-300 px-4 text-sm font-medium text-neutral-700">
        <input type="checkbox" name="enabled" defaultChecked={rule?.enabled ?? true} />
        Enabled
      </label>
      <label className="text-sm font-medium text-neutral-700 sm:col-span-2">
        Description
        <input name="description" required maxLength={200} defaultValue={rule?.description ?? ""} className="checkout-input mt-1" />
      </label>
      <label className="text-sm font-medium text-neutral-700 sm:col-span-2">
        Notes (optional)
        <textarea name="notes" maxLength={2000} rows={3} defaultValue={rule?.notes ?? ""} className="checkout-input mt-1 resize-y" />
      </label>
      <div className="sm:col-span-2">
        <ActionFeedback state={state} />
      </div>
      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={isPending}
          className="min-h-11 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {isPending ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
