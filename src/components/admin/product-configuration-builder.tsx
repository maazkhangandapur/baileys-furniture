"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { saveProductOptionsAndPricesAction } from "@/app/admin/catalogue/actions";
import { useProductWorkspaceBridge } from "@/components/admin/product-workspace-context";
import {
  formatPenceToPounds,
  parsePoundsToPence,
} from "@/lib/admin/catalogue-contract";
import type {
  AdminCompanionProductChoice,
  AdminProductConfigurationEditorData,
} from "@/lib/admin/catalogue-mutations.server";
import {
  ALLOWED_BED_SIZES,
  ALLOWED_UPHOLSTERY_MATERIALS,
  BED_ADDON_GROUPS,
  BED_ADDON_GROUP_TO_OPTION_NAME,
  computeBedAddonValueKey,
  getPriceLabelForKey,
  PRICING_BASES,
  SET_SIZE_TIER_PRESETS,
  SIZE_TIER_PRESETS,
  toSnakeCaseValueKey,
} from "@/lib/admin/product-create-contract";
import type {
  BedAddonGroup,
  BedSize,
  OptionKind,
  PriceKey,
  PricingBasis,
  UpholsteryMaterial,
} from "@/types/database";

type DraftOptionValue = {
  id?: string;
  label: string;
  value_key: string;
  keyTouched?: boolean;
  is_active: boolean;
};

type DraftOptionGroup = {
  id?: string;
  option_kind: Exclude<OptionKind, "NONE">;
  group_name: string;
  values: DraftOptionValue[];
};

type DraftPriceTier = {
  id?: string;
  price_key: PriceKey;
  price_pounds: string;
};

type DraftBedAddon = {
  id?: string;
  addon_group: BedAddonGroup;
  option_name: string;
  option_detail: string;
  size: BedSize | "";
  price_pounds: string;
};

type DraftMaterialAdjustment = {
  id?: string;
  material: UpholsteryMaterial;
  size: BedSize;
  adjustment_pounds: string;
};

type DraftWardrobeAddon = {
  id?: string;
  addon_product_id: string;
  addon_item: string;
  price_pounds: string;
};

type ProductConfigurationBuilderProps = Readonly<{
  productId: string;
  initialConfig: AdminProductConfigurationEditorData;
  companions: readonly AdminCompanionProductChoice[];
  embedded?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onSavingChange?: (saving: boolean) => void;
  onSaved?: (fromPricePence?: number) => void;
}>;

function serializeConfigDraft(params: {
  pricingBasis: PricingBasis;
  priceTiers: readonly DraftPriceTier[];
  optionGroups: readonly DraftOptionGroup[];
  bedAddons: readonly DraftBedAddon[];
  materialAdjustments: readonly DraftMaterialAdjustment[];
  wardrobeAddons: readonly DraftWardrobeAddon[];
  fixedComponents: ReadonlyArray<{ id?: string; component: string }>;
}): string {
  return JSON.stringify({
    pricingBasis: params.pricingBasis,
    priceTiers: params.priceTiers.map((t) => ({
      price_key: t.price_key,
      price_pounds: t.price_pounds,
    })),
    optionGroups: params.optionGroups.map((g) => ({
      option_kind: g.option_kind,
      group_name: g.group_name,
      values: g.values.map((v) => ({
        label: v.label,
        value_key: v.value_key,
        is_active: v.is_active,
      })),
    })),
    bedAddons: params.bedAddons.map((b) => ({
      addon_group: b.addon_group,
      option_name: b.option_name,
      option_detail: b.option_detail,
      size: b.size,
      price_pounds: b.price_pounds,
    })),
    materialAdjustments: params.materialAdjustments.map((m) => ({
      material: m.material,
      size: m.size,
      adjustment_pounds: m.adjustment_pounds,
    })),
    wardrobeAddons: params.wardrobeAddons.map((w) => ({
      addon_product_id: w.addon_product_id,
      addon_item: w.addon_item,
      price_pounds: w.price_pounds,
    })),
    fixedComponents: params.fixedComponents.map((fc) => fc.component),
  });
}

export function ProductConfigurationBuilder({
  productId,
  initialConfig,
  companions,
  embedded = false,
  onDirtyChange,
  onSavingChange,
  onSaved,
}: ProductConfigurationBuilderProps) {
  const router = useRouter();

  const [pricingBasis, setPricingBasis] = useState<PricingBasis>(
    initialConfig.pricing_basis,
  );
  const [priceTiers, setPriceTiers] = useState<DraftPriceTier[]>(() =>
    initialConfig.priceTiers.length > 0
      ? initialConfig.priceTiers.map((p) => ({
          id: p.id,
          price_key: p.price_key,
          price_pounds: formatPenceToPounds(p.price_pence),
        }))
      : [{ price_key: "base", price_pounds: "0.00" }],
  );
  const [optionGroups, setOptionGroups] = useState<DraftOptionGroup[]>(() =>
    initialConfig.optionGroups.map((g) => ({
      id: g.id,
      option_kind: g.option_kind,
      group_name: g.group_name,
      values: g.values.map((v) => ({
        id: v.id,
        label: v.label,
        value_key: v.value_key,
        keyTouched: true,
        is_active: v.is_active,
      })),
    })),
  );
  const [bedAddons, setBedAddons] = useState<DraftBedAddon[]>(() =>
    initialConfig.bedAddons.map((b) => ({
      id: b.id,
      addon_group: b.addon_group,
      option_name: b.option_name,
      option_detail: b.option_detail ?? "",
      size: b.size ?? "",
      price_pounds: formatPenceToPounds(b.price_pence),
    })),
  );
  const [materialAdjustments, setMaterialAdjustments] = useState<
    DraftMaterialAdjustment[]
  >(() =>
    initialConfig.materialAdjustments.map((m) => ({
      id: m.id,
      material: m.material,
      size: m.size,
      adjustment_pounds: formatPenceToPounds(m.adjustment_pence),
    })),
  );
  const [wardrobeAddons, setWardrobeAddons] = useState<DraftWardrobeAddon[]>(
    () =>
      initialConfig.wardrobeAddons.map((w) => ({
        id: w.id,
        addon_product_id: w.addon_product_id,
        addon_item: w.addon_item,
        price_pounds: formatPenceToPounds(w.addon_price_pence),
      })),
  );
  const [fixedComponents, setFixedComponents] = useState<
    Array<{ id?: string; component: string }>
  >(() => initialConfig.fixedComponents.map((fc) => ({ ...fc })));

  const [savedConfigSnapshot, setSavedConfigSnapshot] = useState(() =>
    serializeConfigDraft({
      pricingBasis,
      priceTiers,
      optionGroups,
      bedAddons,
      materialAdjustments,
      wardrobeAddons,
      fixedComponents,
    }),
  );

  const currentConfigSnapshot = serializeConfigDraft({
    pricingBasis,
    priceTiers,
    optionGroups,
    bedAddons,
    materialAdjustments,
    wardrobeAddons,
    fixedComponents,
  });
  const isDirty = currentConfigSnapshot !== savedConfigSnapshot;

  const workspaceBridge = useProductWorkspaceBridge();
  const effectiveOnDirtyChange = onDirtyChange ?? workspaceBridge?.onConfigDirtyChange;
  const effectiveOnSavingChange =
    onSavingChange ?? workspaceBridge?.onConfigSavingChange;
  const effectiveOnSaved = onSaved ?? workspaceBridge?.onConfigSaved;

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    effectiveOnDirtyChange?.(isDirty);
  }, [isDirty, effectiveOnDirtyChange]);

  useEffect(() => {
    effectiveOnSavingChange?.(saving);
  }, [saving, effectiveOnSavingChange]);

  function handlePricingBasisChange(nextBasis: PricingBasis) {
    setPricingBasis(nextBasis);
    setSaveMessage(null);
    setErrorMessage(null);
    if (nextBasis === "Base price") {
      setPriceTiers([{ price_key: "base", price_pounds: priceTiers[0]?.price_pounds ?? "499.00" }]);
    } else if (nextBasis === "Size-based") {
      const hasSizes = priceTiers.some((t) =>
        ["single", "small_double", "double", "king_size"].includes(t.price_key),
      );
      if (!hasSizes) {
        setPriceTiers(
          SIZE_TIER_PRESETS.map((p) => ({
            price_key: p.priceKey,
            price_pounds: "499.00",
          })),
        );
      }
    } else {
      const hasSeats = priceTiers.some((t) =>
        ["2_seater", "4_seater", "6_seater"].includes(t.price_key),
      );
      if (!hasSeats) {
        setPriceTiers([
          { price_key: "2_seater", price_pounds: "399.00" },
          { price_key: "4_seater", price_pounds: "549.00" },
        ]);
      }
    }
  }

  function syncTierOptionGroup() {
    if (pricingBasis === "Base price") return;
    const groupName = pricingBasis === "Size-based" ? "Size" : "Chair Count";
    const presets =
      pricingBasis === "Size-based" ? SIZE_TIER_PRESETS : SET_SIZE_TIER_PRESETS;
    const activePriceKeys = new Set(priceTiers.map((t) => t.price_key));
    const syncedValues: DraftOptionValue[] = presets
      .filter((p) => activePriceKeys.has(p.priceKey))
      .map((p) => ({
        label: p.optionLabel,
        value_key: p.optionValueKey,
        keyTouched: true,
        is_active: true,
      }));

    setOptionGroups((prev) => {
      const idx = prev.findIndex((g) => g.group_name === groupName);
      if (idx === -1) {
        return [
          {
            option_kind: "VARIANT",
            group_name: groupName,
            values: syncedValues,
          },
          ...prev,
        ];
      }
      const existingByKey = new Map(
        prev[idx].values.map((v) => [v.value_key, v]),
      );
      return prev.map((g, gIdx) =>
        gIdx === idx
          ? {
              ...g,
              option_kind: "VARIANT",
              values: syncedValues.map((sv) => ({
                ...(existingByKey.get(sv.value_key) ?? sv),
                is_active: true,
              })),
            }
          : g,
      );
    });
  }

  function addPresetGroup(preset: "Colour" | "Material" | "Size" | "Custom") {
    setSaveMessage(null);
    setErrorMessage(null);
    if (preset === "Colour") {
      setOptionGroups((prev) => [
        ...prev,
        {
          option_kind: "VARIANT",
          group_name: "Colour",
          values: [
            { label: "Black", value_key: "black", keyTouched: true, is_active: true },
            { label: "Grey", value_key: "grey", keyTouched: true, is_active: true },
          ],
        },
      ]);
    } else if (preset === "Material") {
      setOptionGroups((prev) => [
        ...prev,
        {
          option_kind: "VARIANT",
          group_name: "Material",
          values: [
            {
              label: "Plush Velvet",
              value_key: "plush_velvet",
              keyTouched: true,
              is_active: true,
            },
            {
              label: "Crush Velvet",
              value_key: "crush_velvet",
              keyTouched: true,
              is_active: true,
            },
          ],
        },
      ]);
    } else if (preset === "Size") {
      setOptionGroups((prev) => [
        ...prev,
        {
          option_kind: "VARIANT",
          group_name: "Size",
          values: SIZE_TIER_PRESETS.map((p) => ({
            label: p.optionLabel,
            value_key: p.optionValueKey,
            keyTouched: true,
            is_active: true,
          })),
        },
      ]);
    } else {
      setOptionGroups((prev) => [
        ...prev,
        {
          option_kind: "VARIANT",
          group_name: "",
          values: [
            { label: "Standard", value_key: "standard", keyTouched: false, is_active: true },
          ],
        },
      ]);
    }
  }

  function syncMaterialMatrix() {
    const sizeGroup = optionGroups.find(
      (g) => g.group_name === "Size" && g.option_kind === "VARIANT",
    );
    const matGroup = optionGroups.find(
      (g) => g.group_name === "Material" && g.option_kind === "VARIANT",
    );
    if (!sizeGroup || !matGroup) {
      setErrorMessage(
        "Create both 'Size' and 'Material' option groups before generating the surcharge matrix.",
      );
      return;
    }

    const existingMap = new Map(
      materialAdjustments.map((m) => [`${m.material}__${m.size}`, m]),
    );
    const nextMatrix: DraftMaterialAdjustment[] = [];
    for (const mVal of matGroup.values.filter((v) => v.is_active)) {
      if (
        !(ALLOWED_UPHOLSTERY_MATERIALS as readonly string[]).includes(
          mVal.label,
        )
      ) {
        continue;
      }
      for (const sVal of sizeGroup.values.filter((v) => v.is_active)) {
        if (!(ALLOWED_BED_SIZES as readonly string[]).includes(sVal.label)) {
          continue;
        }
        const existing = existingMap.get(`${mVal.label}__${sVal.label}`);
        nextMatrix.push(
          existing ?? {
            material: mVal.label as UpholsteryMaterial,
            size: sVal.label as BedSize,
            adjustment_pounds: "0.00",
          },
        );
      }
    }
    setMaterialAdjustments(nextMatrix);
    setErrorMessage(null);
  }

  function ensureAddonOptionValueForBedAddon(addon: DraftBedAddon) {
    const groupName = BED_ADDON_GROUP_TO_OPTION_NAME[addon.addon_group];
    const valueKey = computeBedAddonValueKey(
      addon.option_name,
      addon.option_detail,
    );
    if (!addon.option_name.trim() || !valueKey) return;
    const label = addon.option_detail.trim()
      ? `${addon.option_name.trim()} (${addon.option_detail.trim()})`
      : addon.option_name.trim();

    setOptionGroups((prev) => {
      const idx = prev.findIndex((g) => g.group_name === groupName);
      if (idx === -1) {
        return [
          ...prev,
          {
            option_kind: "ADDON",
            group_name: groupName,
            values: [
              {
                label: `No ${groupName.toLowerCase()}`,
                value_key: `no_${toSnakeCaseValueKey(groupName)}`,
                keyTouched: true,
                is_active: true,
              },
              {
                label,
                value_key: valueKey,
                keyTouched: true,
                is_active: true,
              },
            ],
          },
        ];
      }
      if (prev[idx].values.some((v) => v.value_key === valueKey)) {
        return prev;
      }
      return prev.map((g, gIdx) =>
        gIdx === idx
          ? {
              ...g,
              option_kind: "ADDON",
              values: [
                ...g.values,
                { label, value_key: valueKey, keyTouched: true, is_active: true },
              ],
            }
          : g,
      );
    });
  }

  function ensureOptionValuesForWardrobeAddons() {
    if (wardrobeAddons.length === 0) return;
    const desired = wardrobeAddons
      .filter((w) => w.addon_item.trim())
      .map((w) => ({
        label: w.addon_item.trim(),
        value_key: toSnakeCaseValueKey(w.addon_item),
        keyTouched: true,
        is_active: true,
      }));

    setOptionGroups((prev) => {
      const groupName = "Matching Bedroom Furniture";
      const idx = prev.findIndex((g) => g.group_name === groupName);
      if (idx === -1) {
        return [
          ...prev,
          { option_kind: "ADDON", group_name: groupName, values: desired },
        ];
      }
      const existingKeys = new Set(prev[idx].values.map((v) => v.value_key));
      const merged = [
        ...prev[idx].values,
        ...desired.filter((d) => !existingKeys.has(d.value_key)),
      ];
      return prev.map((g, gIdx) =>
        gIdx === idx ? { ...g, option_kind: "ADDON", values: merged } : g,
      );
    });
  }

  async function handleSaveConfiguration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setErrorMessage(null);

    try {
      const payload = {
        pricing_basis: pricingBasis,
        priceTiers: priceTiers.map((t) => ({
          ...(t.id ? { id: t.id } : {}),
          price_key: t.price_key,
          price_label: getPriceLabelForKey(t.price_key),
          price_pence: parsePoundsToPence(t.price_pounds),
        })),
        optionGroups: optionGroups.map((g) => ({
          ...(g.id ? { id: g.id } : {}),
          option_kind: g.option_kind,
          group_name: g.group_name,
          values: g.values.map((v) => ({
            ...(v.id ? { id: v.id } : {}),
            label: v.label,
            value_key: v.value_key || toSnakeCaseValueKey(v.label),
            is_active: v.is_active,
          })),
        })),
        bedAddons: bedAddons.map((b) => ({
          ...(b.id ? { id: b.id } : {}),
          addon_group: b.addon_group,
          option_name: b.option_name,
          option_detail: b.option_detail.trim() || null,
          size: b.size || null,
          price_pence: parsePoundsToPence(b.price_pounds),
        })),
        materialAdjustments: materialAdjustments.map((m) => ({
          ...(m.id ? { id: m.id } : {}),
          material: m.material,
          size: m.size,
          adjustment_pence: parsePoundsToPence(m.adjustment_pounds),
        })),
        wardrobeAddons: wardrobeAddons.map((w) => ({
          ...(w.id ? { id: w.id } : {}),
          addon_product_id: w.addon_product_id,
          addon_item: w.addon_item,
          addon_price_pence: parsePoundsToPence(w.price_pounds),
        })),
        fixedComponents: fixedComponents.filter((fc) => fc.component.trim()),
      };

      const res = await saveProductOptionsAndPricesAction(productId, payload);
      if (!res.ok) {
        setErrorMessage(res.error);
        return;
      }

      setSavedConfigSnapshot(currentConfigSnapshot);
      setSaveMessage(res.message);
      effectiveOnSaved?.(res.fromPricePence);
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to save options and pricing.",
      );
    } finally {
      setSaving(false);
    }
  }

  const availableTierChoices =
    pricingBasis === "Size-based"
      ? SIZE_TIER_PRESETS
      : pricingBasis === "Set-size based"
        ? SET_SIZE_TIER_PRESETS
        : [];

  return (
    <section
      aria-labelledby="product-configuration-heading"
      className={
        embedded
          ? "rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-6"
          : "rounded-2xl border border-[#EAE3D6] bg-white p-6 shadow-xs space-y-6"
      }
    >
      <div className="border-b border-[#D5CEC2] pb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A7B3E]">
            Pricing Tiers, Options &amp; Add-ons
          </p>
          <h2
            id="product-configuration-heading"
            className="mt-0.5 font-serif text-xl font-bold text-[#141F1A]"
          >
            Variants, Options, Pricing Tiers &amp; Add-ons
          </h2>
          <p className="mt-0.5 text-xs text-[#5C5751]">
            Configure variant selectors (colours, sizes, materials), pricing
            tiers, targeted bed add-ons, and included items. Saving syncs all
            options into the Media &amp; Colours tab automatically.
          </p>
        </div>

        <button
          type="submit"
          form="product-config-builder-form"
          disabled={saving}
          className="inline-flex items-center justify-center rounded-xl bg-[#192721] px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#243830] disabled:opacity-50"
        >
          {saving ? "Saving Configuration…" : "Save Options & Pricing"}
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800"
        >
          {errorMessage}
        </div>
      )}

      {saveMessage && !errorMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
        >
          {saveMessage}
        </div>
      )}

      <form
        id="product-config-builder-form"
        onSubmit={(e) => void handleSaveConfiguration(e)}
        className="space-y-6"
      >
        {/* 1. Pricing Basis & Tiers */}
        <div className="rounded-xl border border-[#EAE3D6] bg-[#FAF7F2]/50 p-4 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <label
                htmlFor="config-pricing-basis"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Pricing Basis
              </label>
              <select
                id="config-pricing-basis"
                value={pricingBasis}
                onChange={(e) =>
                  handlePricingBasisChange(e.target.value as PricingBasis)
                }
                className="rounded-lg border border-[#EAE3D6] bg-white px-3 py-2 text-sm font-semibold text-[#1A1816]"
              >
                {PRICING_BASES.map((basis) => (
                  <option key={basis} value={basis}>
                    {basis}
                  </option>
                ))}
              </select>
            </div>

            {pricingBasis !== "Base price" && (
              <div className="flex flex-wrap items-center gap-2">
                {availableTierChoices.map((preset) => {
                  const exists = priceTiers.some(
                    (t) => t.price_key === preset.priceKey,
                  );
                  return (
                    <button
                      key={preset.priceKey}
                      type="button"
                      disabled={exists}
                      onClick={() =>
                        setPriceTiers((prev) => [
                          ...prev,
                          { price_key: preset.priceKey, price_pounds: "499.00" },
                        ])
                      }
                      className="rounded-lg border border-[#EAE3D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#1A1816] hover:border-[#8C5E35] disabled:opacity-40"
                    >
                      + {preset.priceLabel}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={syncTierOptionGroup}
                  className="rounded-lg border border-[#8C5E35]/50 bg-amber-50 px-3 py-1 text-xs font-semibold text-[#8C5E35] hover:bg-amber-100"
                >
                  Sync {pricingBasis === "Size-based" ? "Size" : "Chair Count"}{" "}
                  Options
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {priceTiers.map((tier, idx) => (
              <div
                key={`${tier.price_key}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#EAE3D6] bg-white p-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1A1816]">
                    {getPriceLabelForKey(tier.price_key)}
                  </p>
                  <p className="font-mono text-[11px] text-[#5C5751]">
                    {tier.price_key}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative w-24">
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 left-2 text-xs font-semibold text-[#5C5751]"
                    >
                      £
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`${getPriceLabelForKey(tier.price_key)} price`}
                      value={tier.price_pounds}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPriceTiers((prev) =>
                          prev.map((row, rIdx) =>
                            rIdx === idx ? { ...row, price_pounds: val } : row,
                          ),
                        );
                      }}
                      className="w-full rounded-lg border border-[#EAE3D6] bg-white py-1 pr-2 pl-5 text-xs font-semibold text-[#1A1816]"
                    />
                  </div>

                  {priceTiers.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPriceTiers((prev) =>
                          prev.filter((_, rIdx) => rIdx !== idx),
                        )
                      }
                      aria-label={`Remove ${tier.price_key} tier`}
                      className="rounded-md px-1.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Variant & Add-on Option Groups */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#1A1816]">
              Option Groups ({optionGroups.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => addPresetGroup("Colour")}
                className="rounded-lg border border-[#EAE3D6] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#1A1816] hover:border-[#8C5E35]"
              >
                + Colour Group
              </button>
              <button
                type="button"
                onClick={() => addPresetGroup("Size")}
                className="rounded-lg border border-[#EAE3D6] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#1A1816] hover:border-[#8C5E35]"
              >
                + Size Group
              </button>
              <button
                type="button"
                onClick={() => addPresetGroup("Material")}
                className="rounded-lg border border-[#EAE3D6] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#1A1816] hover:border-[#8C5E35]"
              >
                + Material Group
              </button>
              <button
                type="button"
                onClick={() => addPresetGroup("Custom")}
                className="rounded-lg border border-[#8C5E35]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#8C5E35] hover:bg-[#FAF7F2]"
              >
                + Custom Group
              </button>
            </div>
          </div>

          {optionGroups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#EAE3D6] bg-[#FAF7F2]/40 px-4 py-4 text-xs text-[#5C5751]">
              Simple product (no variant or add-on selectors). Use the buttons
              above to add Colour, Size, Material, or custom option selectors.
            </p>
          ) : (
            <div className="space-y-4">
              {optionGroups.map((group, gIdx) => (
                <div
                  key={`${group.id ?? "new"}-${gIdx}`}
                  className="rounded-xl border border-[#EAE3D6] bg-[#FAF7F2]/50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <input
                        type="text"
                        placeholder="Group Name (e.g. Colour, Size)"
                        aria-label={`Option group ${gIdx + 1} name`}
                        value={group.group_name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOptionGroups((prev) =>
                            prev.map((row, idx) =>
                              idx === gIdx ? { ...row, group_name: val } : row,
                            ),
                          );
                        }}
                        className="w-56 rounded-lg border border-[#EAE3D6] bg-white px-3 py-1.5 text-sm font-semibold text-[#1A1816]"
                      />

                      <select
                        aria-label={`Option group ${gIdx + 1} kind`}
                        value={group.option_kind}
                        onChange={(e) => {
                          const kind = e.target.value as Exclude<
                            OptionKind,
                            "NONE"
                          >;
                          setOptionGroups((prev) =>
                            prev.map((row, idx) =>
                              idx === gIdx ? { ...row, option_kind: kind } : row,
                            ),
                          );
                        }}
                        className="rounded-lg border border-[#EAE3D6] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1A1816]"
                      >
                        <option value="VARIANT">VARIANT (Required)</option>
                        <option value="ADDON">ADDON (Optional)</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setOptionGroups((prev) =>
                          prev.filter((_, idx) => idx !== gIdx),
                        )
                      }
                      className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      Remove Group
                    </button>
                  </div>

                  {/* Option Values */}
                  <div className="space-y-2">
                    {group.values.map((val, vIdx) => (
                      <div
                        key={`${val.id ?? "val"}-${vIdx}`}
                        className="grid grid-cols-1 gap-2 rounded-lg border border-[#EAE3D6] bg-white p-2.5 sm:grid-cols-12 sm:items-center"
                      >
                        <input
                          type="text"
                          placeholder="Label (e.g. Black & Grey)"
                          aria-label={`Group ${gIdx + 1} option ${vIdx + 1} label`}
                          value={val.label}
                          onChange={(e) => {
                            const nextLabel = e.target.value;
                            setOptionGroups((prev) =>
                              prev.map((row, idx) =>
                                idx === gIdx
                                  ? {
                                      ...row,
                                      values: row.values.map((vRow, vRIdx) =>
                                        vRIdx === vIdx
                                          ? {
                                              ...vRow,
                                              label: nextLabel,
                                              value_key: vRow.keyTouched
                                                ? vRow.value_key
                                                : toSnakeCaseValueKey(nextLabel),
                                            }
                                          : vRow,
                                      ),
                                    }
                                  : row,
                              ),
                            );
                          }}
                          className="sm:col-span-5 rounded-md border border-[#EAE3D6] px-2.5 py-1 text-xs font-semibold text-[#1A1816]"
                        />

                        <input
                          type="text"
                          placeholder="value_key"
                          aria-label={`Group ${gIdx + 1} option ${vIdx + 1} key`}
                          value={val.value_key}
                          onChange={(e) => {
                            const nextKey = e.target.value;
                            setOptionGroups((prev) =>
                              prev.map((row, idx) =>
                                idx === gIdx
                                  ? {
                                      ...row,
                                      values: row.values.map((vRow, vRIdx) =>
                                        vRIdx === vIdx
                                          ? {
                                              ...vRow,
                                              value_key: nextKey,
                                              keyTouched: true,
                                            }
                                          : vRow,
                                      ),
                                    }
                                  : row,
                              ),
                            );
                          }}
                          className="sm:col-span-4 rounded-md border border-[#EAE3D6] bg-[#FAF7F2]/60 px-2.5 py-1 font-mono text-xs text-[#5C5751]"
                        />

                        <label className="sm:col-span-2 inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#1A1816]">
                          <input
                            type="checkbox"
                            checked={val.is_active}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setOptionGroups((prev) =>
                                prev.map((row, idx) =>
                                  idx === gIdx
                                    ? {
                                        ...row,
                                        values: row.values.map((vRow, vRIdx) =>
                                          vRIdx === vIdx
                                            ? { ...vRow, is_active: checked }
                                            : vRow,
                                        ),
                                      }
                                    : row,
                                ),
                              );
                            }}
                            className="h-3.5 w-3.5 rounded border-[#EAE3D6] text-[#8C5E35]"
                          />
                          <span>Active</span>
                        </label>

                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            disabled={group.values.length <= 1}
                            onClick={() =>
                              setOptionGroups((prev) =>
                                prev.map((row, idx) =>
                                  idx === gIdx
                                    ? {
                                        ...row,
                                        values: row.values.filter(
                                          (_, vRIdx) => vRIdx !== vIdx,
                                        ),
                                      }
                                    : row,
                                ),
                              )
                            }
                            aria-label={`Remove option ${vIdx + 1}`}
                            className="rounded px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-30"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() =>
                        setOptionGroups((prev) =>
                          prev.map((row, idx) =>
                            idx === gIdx
                              ? {
                                  ...row,
                                  values: [
                                    ...row.values,
                                    {
                                      label: "",
                                      value_key: "",
                                      keyTouched: false,
                                      is_active: true,
                                    },
                                  ],
                                }
                              : row,
                          ),
                        )
                      }
                      className="rounded-lg border border-dashed border-[#8C5E35]/50 bg-white px-3 py-1 text-xs font-semibold text-[#8C5E35] hover:bg-[#FAF7F2]"
                    >
                      + Add Option Value
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Material Price Adjustments & Targeted Bed Add-ons & Wardrobe Companions & Included Components */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Material Surcharges */}
          <div className="rounded-xl border border-[#EAE3D6] bg-[#FAF7F2]/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1A1816]">
                Fabric &amp; Material Surcharges ({materialAdjustments.length})
              </h3>
              <button
                type="button"
                onClick={syncMaterialMatrix}
                className="rounded-lg border border-[#EAE3D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#8C5E35] hover:border-[#8C5E35]"
              >
                Generate Size × Material Matrix
              </button>
            </div>

            {materialAdjustments.length === 0 ? (
              <p className="text-xs text-[#5C5751]">
                No fabric surcharges configured.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {materialAdjustments.map((m, idx) => (
                  <div
                    key={`${m.material}-${m.size}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#EAE3D6] bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#1A1816]">
                      {m.material} — {m.size}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span>£</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={m.adjustment_pounds}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMaterialAdjustments((prev) =>
                            prev.map((row, rIdx) =>
                              rIdx === idx
                                ? { ...row, adjustment_pounds: val }
                                : row,
                            ),
                          );
                        }}
                        className="w-20 rounded border border-[#EAE3D6] px-2 py-1 text-xs font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setMaterialAdjustments((prev) =>
                            prev.filter((_, rIdx) => rIdx !== idx),
                          )
                        }
                        className="px-1.5 text-red-600"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Included Fixed Components */}
          <div className="rounded-xl border border-[#EAE3D6] bg-[#FAF7F2]/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1A1816]">
                Included Components ({fixedComponents.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setFixedComponents((prev) => [...prev, { component: "" }])
                }
                className="rounded-lg border border-[#EAE3D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#8C5E35] hover:border-[#8C5E35]"
              >
                + Add Component
              </button>
            </div>

            {fixedComponents.length === 0 ? (
              <p className="text-xs text-[#5C5751]">
                Optional list of fixed components included with the product.
              </p>
            ) : (
              <div className="space-y-2">
                {fixedComponents.map((fc, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={fc.component}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFixedComponents((prev) =>
                          prev.map((row, rIdx) =>
                            rIdx === idx ? { ...row, component: val } : row,
                          ),
                        );
                      }}
                      placeholder="e.g. Upholstered Headboard & Base"
                      className="w-full rounded-lg border border-[#EAE3D6] bg-white px-3 py-1.5 text-xs text-[#1A1816]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFixedComponents((prev) =>
                          prev.filter((_, rIdx) => rIdx !== idx),
                        )
                      }
                      className="rounded px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 4. Targeted Bed Add-ons */}
        <div className="rounded-xl border border-[#EAE3D6] bg-[#FAF7F2]/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1A1816]">
                Product-Specific Bed Add-ons ({bedAddons.length})
              </h3>
              <p className="text-[11px] text-[#5C5751]">
                Targeted upgrades scoped solely to this product. Click &ldquo;Sync Option&rdquo; to auto-create the matching ADDON selector value.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setBedAddons((prev) => [
                  ...prev,
                  {
                    addon_group: "Standard Mattress Add-on",
                    option_name: "",
                    option_detail: "",
                    size: "",
                    price_pounds: "0.00",
                  },
                ])
              }
              className="rounded-lg border border-[#EAE3D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#8C5E35] hover:border-[#8C5E35]"
            >
              + Add Bed Add-on
            </button>
          </div>

          {bedAddons.map((addon, idx) => (
            <div
              key={`${addon.id ?? "ba"}-${idx}`}
              className="grid grid-cols-1 gap-2 rounded-lg border border-[#EAE3D6] bg-white p-3 sm:grid-cols-12 sm:items-center"
            >
              <select
                aria-label={`Bed add-on ${idx + 1} group`}
                value={addon.addon_group}
                onChange={(e) => {
                  const val = e.target.value as BedAddonGroup;
                  setBedAddons((prev) =>
                    prev.map((row, rIdx) =>
                      rIdx === idx ? { ...row, addon_group: val } : row,
                    ),
                  );
                }}
                className="sm:col-span-3 rounded border border-[#EAE3D6] px-2 py-1 text-xs"
              >
                {BED_ADDON_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Option name"
                value={addon.option_name}
                onChange={(e) => {
                  const val = e.target.value;
                  setBedAddons((prev) =>
                    prev.map((row, rIdx) =>
                      rIdx === idx ? { ...row, option_name: val } : row,
                    ),
                  );
                }}
                className="sm:col-span-2 rounded border border-[#EAE3D6] px-2 py-1 text-xs"
              />

              <input
                type="text"
                placeholder="Detail (optional)"
                value={addon.option_detail}
                onChange={(e) => {
                  const val = e.target.value;
                  setBedAddons((prev) =>
                    prev.map((row, rIdx) =>
                      rIdx === idx ? { ...row, option_detail: val } : row,
                    ),
                  );
                }}
                className="sm:col-span-2 rounded border border-[#EAE3D6] px-2 py-1 text-xs"
              />

              <select
                aria-label={`Bed add-on ${idx + 1} size`}
                value={addon.size}
                onChange={(e) => {
                  const val = e.target.value as BedSize | "";
                  setBedAddons((prev) =>
                    prev.map((row, rIdx) =>
                      rIdx === idx ? { ...row, size: val } : row,
                    ),
                  );
                }}
                className="sm:col-span-2 rounded border border-[#EAE3D6] px-2 py-1 text-xs"
              >
                <option value="">All Sizes</option>
                {ALLOWED_BED_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                aria-label={`Bed add-on ${idx + 1} price`}
                value={addon.price_pounds}
                onChange={(e) => {
                  const val = e.target.value;
                  setBedAddons((prev) =>
                    prev.map((row, rIdx) =>
                      rIdx === idx ? { ...row, price_pounds: val } : row,
                    ),
                  );
                }}
                className="sm:col-span-1 rounded border border-[#EAE3D6] px-2 py-1 text-xs font-semibold"
              />

              <div className="sm:col-span-2 flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={() => ensureAddonOptionValueForBedAddon(addon)}
                  className="rounded border border-[#EAE3D6] bg-[#FAF7F2] px-2 py-1 text-[11px] font-semibold text-[#8C5E35]"
                >
                  Sync Option
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setBedAddons((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                  }
                  className="px-1.5 text-xs font-semibold text-red-600"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* 5. Wardrobe Companion Add-ons */}
        {companions.length > 0 && (
          <div className="rounded-xl border border-[#EAE3D6] bg-[#FAF7F2]/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1A1816]">
                Companion Furniture Add-ons ({wardrobeAddons.length})
              </h3>
              <div className="flex gap-2">
                {wardrobeAddons.length > 0 && (
                  <button
                    type="button"
                    onClick={ensureOptionValuesForWardrobeAddons}
                    className="rounded-lg border border-[#EAE3D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#8C5E35]"
                  >
                    Sync Companion Options
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const first = companions.find((c) => c.id !== productId);
                    if (!first) return;
                    setWardrobeAddons((prev) => [
                      ...prev,
                      {
                        addon_product_id: first.id,
                        addon_item: first.name,
                        price_pounds: "199.00",
                      },
                    ]);
                  }}
                  className="rounded-lg border border-[#EAE3D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#8C5E35] hover:border-[#8C5E35]"
                >
                  + Add Companion Piece
                </button>
              </div>
            </div>

            {wardrobeAddons.map((w, idx) => (
              <div
                key={`${w.id ?? "wa"}-${idx}`}
                className="grid grid-cols-1 gap-2 rounded-lg border border-[#EAE3D6] bg-white p-3 sm:grid-cols-12 sm:items-center"
              >
                <select
                  value={w.addon_product_id}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const match = companions.find((c) => c.id === nextId);
                    setWardrobeAddons((prev) =>
                      prev.map((row, rIdx) =>
                        rIdx === idx
                          ? {
                              ...row,
                              addon_product_id: nextId,
                              addon_item: match?.name ?? row.addon_item,
                            }
                          : row,
                      ),
                    );
                  }}
                  className="sm:col-span-5 rounded border border-[#EAE3D6] px-2 py-1 text-xs"
                >
                  {companions
                    .filter((c) => c.id !== productId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.product_code})
                      </option>
                    ))}
                </select>

                <input
                  type="text"
                  value={w.addon_item}
                  onChange={(e) => {
                    const val = e.target.value;
                    setWardrobeAddons((prev) =>
                      prev.map((row, rIdx) =>
                        rIdx === idx ? { ...row, addon_item: val } : row,
                      ),
                    );
                  }}
                  placeholder="Companion label"
                  className="sm:col-span-4 rounded border border-[#EAE3D6] px-2 py-1 text-xs"
                />

                <input
                  type="text"
                  inputMode="decimal"
                  value={w.price_pounds}
                  onChange={(e) => {
                    const val = e.target.value;
                    setWardrobeAddons((prev) =>
                      prev.map((row, rIdx) =>
                        rIdx === idx ? { ...row, price_pounds: val } : row,
                      ),
                    );
                  }}
                  className="sm:col-span-2 rounded border border-[#EAE3D6] px-2 py-1 text-xs font-semibold"
                />

                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setWardrobeAddons((prev) =>
                        prev.filter((_, rIdx) => rIdx !== idx),
                      )
                    }
                    className="px-1.5 text-xs font-semibold text-red-600"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center rounded-xl bg-[#192721] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#243830] disabled:opacity-50"
          >
            {saving ? "Saving Configuration…" : "Save Options & Pricing"}
          </button>
        </div>
      </form>
    </section>
  );
}
