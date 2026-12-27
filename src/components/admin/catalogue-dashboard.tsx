"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";

import {
  archiveProductAction,
  updateBedAddonPriceAction,
  updateMaterialAdjustmentAction,
  updateProductAction,
  updateProductTierPricesAction,
  updateWardrobeAddonPriceAction,
} from "@/app/admin/catalogue/actions";
import { ProductMediaModal } from "./product-media-modal";
import {
  computeAdminCatalogueCounts,
  computeMinFromPricePence,
  countArchivedProducts,
  filterAdminCatalogueProducts,
  formatPenceToPounds,
  formatPriceKeyLabel,
  parsePoundsToPence,
  tryParsePoundsToPence,
  type AdminBedAddonRow,
  type AdminMaterialAdjustmentRow,
  type AdminPricingAddonsData,
  type AdminProductSummary,
  type AdminWardrobeAddonRow,
} from "@/lib/admin/catalogue-contract";
import {
  type NavCategory,
  navigationCategories as defaultNavCategories,
} from "@/lib/catalogue/navigation";
import type { ProductAvailability } from "@/types/database";

type RowDraft = {
  availability: ProductAvailability;
  cod_eligible: boolean;
};

type RowFeedback = {
  type: "success" | "error";
  message: string;
};

function buildRowDraftsMap(
  items: readonly AdminProductSummary[],
): Record<string, RowDraft> {
  const map: Record<string, RowDraft> = {};
  for (const p of items) {
    map[p.id] = {
      availability: p.availability,
      cod_eligible: p.cod_eligible,
    };
  }
  return map;
}

export function CatalogueDashboard({
  products: initialProducts,
  navigationTree = defaultNavCategories,
}: Readonly<{
  products: readonly AdminProductSummary[];
  addonsData?: AdminPricingAddonsData;
  navigationTree?: readonly NavCategory[];
}>) {
  const router = useRouter();
  const [products, setProducts] = useState<AdminProductSummary[]>(
    () => [...initialProducts],
  );
  const [search, setSearch] = useState("");
  const [filterAvailability, setFilterAvailability] = useState<
    "all" | ProductAvailability
  >("all");
  const [filterMissingImagesOnly, setFilterMissingImagesOnly] = useState(false);
  const [archiveView, setArchiveView] = useState<"active" | "archived">("active");
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [archivingIds, setArchivingIds] = useState<Record<string, boolean>>({});
  const [selectedCategoryPath, setSelectedCategoryPath] = useState<string | null>(
    null,
  );
  const [openDropdownCategory, setOpenDropdownCategory] = useState<string | null>(
    null,
  );
  const categoryMenuRef = useRef<HTMLDivElement>(null);

  // Close subcategory dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        categoryMenuRef.current &&
        !categoryMenuRef.current.contains(event.target as Node)
      ) {
        setOpenDropdownCategory(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Per-row drafts: keyed by product ID for quick table edits (stock / COD)
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>(() =>
    buildRowDraftsMap(initialProducts),
  );

  // Sync local list and clean drafts when Server Component refreshes initialProducts
  useEffect(() => {
    setProducts([...initialProducts]);
    setDrafts(buildRowDraftsMap(initialProducts));
  }, [initialProducts]);

  // Track pending save operations per table row
  const [savingIds, setSavingIds] = useState<Record<string, boolean>>({});
  // Per-row inline feedback (success / error messages)
  const [feedbacks, setFeedbacks] = useState<Record<string, RowFeedback>>({});

  // Unified "Manage Pricing" modal state
  const [activePricingProduct, setActivePricingProduct] =
    useState<AdminProductSummary | null>(null);

  // Product Media Manager modal state
  const [activeMediaProduct, setActiveMediaProduct] =
    useState<AdminProductSummary | null>(null);

  const handleProductMediaUpdated = useCallback(
    (
      productId: string,
      summary: { imageCount: number; primaryImageUrl: string | null },
    ) => {
      setProducts((prev) =>
        prev.map((item) =>
          item.id === productId
            ? {
                ...item,
                imageCount: summary.imageCount,
                primaryImageUrl: summary.primaryImageUrl,
              }
            : item,
        ),
      );
      setActiveMediaProduct((prev) =>
        prev && prev.id === productId
          ? {
              ...prev,
              imageCount: summary.imageCount,
              primaryImageUrl: summary.primaryImageUrl,
            }
          : prev,
      );
      setActivePricingProduct((prev) =>
        prev && prev.id === productId
          ? {
              ...prev,
              imageCount: summary.imageCount,
              primaryImageUrl: summary.primaryImageUrl,
            }
          : prev,
      );
    },
    [],
  );

  // Modal Section 1: Tier drafts
  const [tierDrafts, setTierDrafts] = useState<Record<string, string>>({});
  const [savingTiers, setSavingTiers] = useState(false);
  const [tierFeedback, setTierFeedback] = useState<RowFeedback | null>(null);

  // Modal Section 2: Bed Add-ons drafts
  const [bedDrafts, setBedDrafts] = useState<Record<string, string>>({});
  const [bedSavingIds, setBedSavingIds] = useState<Record<string, boolean>>({});
  const [bedFeedbacks, setBedFeedbacks] = useState<Record<string, RowFeedback>>({});

  // Modal Section 3: Material adjustments drafts
  const [materialDrafts, setMaterialDrafts] = useState<Record<string, string>>({});
  const [materialSavingIds, setMaterialSavingIds] = useState<Record<string, boolean>>({});
  const [materialFeedbacks, setMaterialFeedbacks] = useState<Record<string, RowFeedback>>({});

  // Modal Section 4: Wardrobe add-ons drafts
  const [wardrobeDrafts, setWardrobeDrafts] = useState<Record<string, string>>({});
  const [wardrobeSavingIds, setWardrobeSavingIds] = useState<Record<string, boolean>>({});
  const [wardrobeFeedbacks, setWardrobeFeedbacks] = useState<Record<string, RowFeedback>>({});

  const [isPending, startTransition] = useTransition();

  // Counts for filter tabs
  const counts = useMemo(
    () => computeAdminCatalogueCounts(products),
    [products],
  );
  const archivedCount = useMemo(
    () => countArchivedProducts(products),
    [products],
  );

  // Active category breadcrumb info
  const activeCategoryInfo = useMemo(() => {
    if (!selectedCategoryPath || !navigationTree) return null;
    for (const cat of navigationTree) {
      if (cat.href === selectedCategoryPath) {
        return { category: cat, link: null };
      }
      if (cat.sections) {
        for (const sec of cat.sections) {
          for (const link of sec.links) {
            if (link.href === selectedCategoryPath) {
              return { category: cat, link };
            }
          }
        }
      }
    }
    return null;
  }, [selectedCategoryPath, navigationTree]);

  // Filtered product list based on archive view, search, availability tab, missing images, and selected category
  const filteredProducts = useMemo(
    () =>
      filterAdminCatalogueProducts(products, {
        search,
        availability: filterAvailability,
        categoryPath: selectedCategoryPath,
        missingImagesOnly: filterMissingImagesOnly,
        archiveView,
      }),
    [
      products,
      search,
      filterAvailability,
      selectedCategoryPath,
      filterMissingImagesOnly,
      archiveView,
    ],
  );

  async function handleToggleArchive(
    product: AdminProductSummary,
    archived: boolean,
  ) {
    setArchivingIds((prev) => ({ ...prev, [product.id]: true }));
    setFeedbacks((prev) => {
      const next = { ...prev };
      delete next[product.id];
      return next;
    });

    try {
      const result = await archiveProductAction(product.id, archived);
      if (!result.ok) {
        setFeedbacks((prev) => ({
          ...prev,
          [product.id]: { type: "error", message: result.error },
        }));
        return;
      }

      setConfirmArchiveId(null);
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, import_ready: !archived } : p,
        ),
      );
      setFeedbacks((prev) => ({
        ...prev,
        [product.id]: {
          type: "success",
          message: archived ? "Archived" : "Restored",
        },
      }));
      router.refresh();
    } catch (error) {
      setFeedbacks((prev) => ({
        ...prev,
        [product.id]: {
          type: "error",
          message:
            error instanceof Error
              ? error.message
              : "Failed to update archive status.",
        },
      }));
    } finally {
      setArchivingIds((prev) => ({ ...prev, [product.id]: false }));
    }
  }

  function getDraft(product: AdminProductSummary): RowDraft {
    return (
      drafts[product.id] ?? {
        availability: product.availability,
        cod_eligible: product.cod_eligible,
      }
    );
  }

  function handleDraftChange(productId: string, updates: Partial<RowDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [productId]: {
        ...(prev[productId] ?? {
          availability: "available",
          cod_eligible: true,
        }),
        ...updates,
      },
    }));
    // Clear previous feedback on edit
    setFeedbacks((prev) => {
      if (!prev[productId]) return prev;
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  }

  function isRowDirty(product: AdminProductSummary): boolean {
    const draft = getDraft(product);
    return (
      draft.availability !== product.availability ||
      draft.cod_eligible !== product.cod_eligible
    );
  }

  // Quick Table Row Save (Stock Status or COD Eligible)
  async function handleSaveRow(product: AdminProductSummary) {
    const draft = getDraft(product);

    setSavingIds((prev) => ({ ...prev, [product.id]: true }));
    setFeedbacks((prev) => {
      const next = { ...prev };
      delete next[product.id];
      return next;
    });

    startTransition(async () => {
      try {
        const result = await updateProductAction({
          productId: product.id,
          availability: draft.availability,
          cod_eligible: draft.cod_eligible,
          from_price_pence: product.from_price_pence,
        });

        if (!result.ok) {
          setFeedbacks((prev) => ({
            ...prev,
            [product.id]: { type: "error", message: result.error },
          }));
        } else {
          // Update product in local state
          setProducts((prev) =>
            prev.map((p) => (p.id === result.product.id ? result.product : p)),
          );
          setDrafts((prev) => ({
            ...prev,
            [result.product.id]: {
              availability: result.product.availability,
              cod_eligible: result.product.cod_eligible,
            },
          }));
          setFeedbacks((prev) => ({
            ...prev,
            [product.id]: { type: "success", message: "Saved" },
          }));
        }
      } catch (error) {
        setFeedbacks((prev) => ({
          ...prev,
          [product.id]: {
            type: "error",
            message:
              error instanceof Error
                ? error.message
                : "Failed to update product.",
          },
        }));
      } finally {
        setSavingIds((prev) => ({ ...prev, [product.id]: false }));
      }
    });
  }

  // Open Unified "Manage Pricing" Modal
  function handleOpenPricingModal(product: AdminProductSummary) {
    setActivePricingProduct(product);

    // 1. Tiers
    const initialTierDrafts: Record<string, string> = {};
    for (const p of product.prices ?? []) {
      initialTierDrafts[p.id] = formatPenceToPounds(p.price_pence);
    }
    initialTierDrafts[product.id] = formatPenceToPounds(product.from_price_pence);
    setTierDrafts(initialTierDrafts);
    setTierFeedback(null);

    // 2. Bed Add-ons
    const initialBedDrafts: Record<string, string> = {};
    for (const b of product.bedAddons ?? []) {
      initialBedDrafts[b.id] = formatPenceToPounds(b.price_pence);
    }
    setBedDrafts(initialBedDrafts);
    setBedFeedbacks({});

    // 3. Materials
    const initialMaterialDrafts: Record<string, string> = {};
    for (const m of product.materialAdjustments ?? []) {
      initialMaterialDrafts[m.id] = formatPenceToPounds(m.adjustment_pence);
    }
    setMaterialDrafts(initialMaterialDrafts);
    setMaterialFeedbacks({});

    // 4. Wardrobes
    const initialWardrobeDrafts: Record<string, string> = {};
    for (const w of product.wardrobeAddons ?? []) {
      initialWardrobeDrafts[w.id] = formatPenceToPounds(w.addon_price_pence);
    }
    setWardrobeDrafts(initialWardrobeDrafts);
    setWardrobeFeedbacks({});
  }

  const handleClosePricingModal = useCallback(() => {
    if (savingTiers) return;
    setActivePricingProduct(null);
    setTierDrafts({});
    setTierFeedback(null);
    setBedDrafts({});
    setBedFeedbacks({});
    setMaterialDrafts({});
    setMaterialFeedbacks({});
    setWardrobeDrafts({});
    setWardrobeFeedbacks({});
  }, [savingTiers]);

  // Handle ESC key for modal
  useEffect(() => {
    if (!activePricingProduct) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !savingTiers) {
        handleClosePricingModal();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activePricingProduct, savingTiers, handleClosePricingModal]);

  // Live minimum price computation in modal
  const liveMinFromPrice = useMemo(() => {
    if (!activePricingProduct || !activePricingProduct.prices?.length) return null;
    const parsedPences = activePricingProduct.prices.map((p) =>
      tryParsePoundsToPence(tierDrafts[p.id] ?? ""),
    );
    if (parsedPences.some((val) => val === null)) return null;
    return computeMinFromPricePence(
      parsedPences.map((price_pence) => ({ price_pence: price_pence as number })),
    );
  }, [activePricingProduct, tierDrafts]);

  const isTierDraftDirty = useMemo(() => {
    if (!activePricingProduct) return false;
    return activePricingProduct.prices.some(
      (p) => tierDrafts[p.id] !== formatPenceToPounds(p.price_pence),
    );
  }, [activePricingProduct, tierDrafts]);

  // Save Size Tier Prices (Modal Section 1)
  async function handleSaveTiers() {
    if (!activePricingProduct) return;

    const tierPrices: Array<{ id: string; price_pence: number }> = [];
    try {
      for (const p of activePricingProduct.prices) {
        const rawValue = tierDrafts[p.id];
        if (rawValue === undefined || rawValue.trim() === "") {
          throw new Error(
            `Please enter a price for ${formatPriceKeyLabel(p.price_key)}.`,
          );
        }
        const pence = parsePoundsToPence(rawValue);
        tierPrices.push({ id: p.id, price_pence: pence });
      }
    } catch (err) {
      setTierFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Invalid price format.",
      });
      return;
    }

    setSavingTiers(true);
    setTierFeedback(null);

    try {
      const result = await updateProductTierPricesAction({
        productId: activePricingProduct.id,
        tierPrices,
      });

      if (!result.ok) {
        setTierFeedback({ type: "error", message: result.error });
        return;
      }

      // Update product in local state & in active modal
      setProducts((prev) =>
        prev.map((p) => (p.id === result.product.id ? result.product : p)),
      );
      setActivePricingProduct(result.product);

      // Synchronize table draft
      setDrafts((prev) => ({
        ...prev,
        [result.product.id]: {
          availability: result.product.availability,
          cod_eligible: result.product.cod_eligible,
        },
      }));

      // Update tier drafts with new prices
      const refreshedTierDrafts: Record<string, string> = {};
      for (const p of result.product.prices) {
        refreshedTierDrafts[p.id] = formatPenceToPounds(p.price_pence);
      }
      setTierDrafts(refreshedTierDrafts);

      setTierFeedback({
        type: "success",
        message: "Size tier prices saved and storefront cache revalidated.",
      });
    } catch (err) {
      setTierFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to update tier prices.",
      });
    } finally {
      setSavingTiers(false);
    }
  }

  // Save Single Base Price (Modal Section 1 fallback)
  async function handleSaveSingleBasePrice() {
    if (!activePricingProduct) return;
    const priceRow = activePricingProduct.prices[0];
    const key = priceRow ? priceRow.id : activePricingProduct.id;
    const rawVal =
      tierDrafts[key] ??
      formatPenceToPounds(activePricingProduct.from_price_pence);

    let pence: number;
    try {
      pence = parsePoundsToPence(rawVal);
    } catch (err) {
      setTierFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Invalid price format.",
      });
      return;
    }

    setSavingTiers(true);
    setTierFeedback(null);

    try {
      const result = await updateProductAction({
        productId: activePricingProduct.id,
        availability: activePricingProduct.availability,
        cod_eligible: activePricingProduct.cod_eligible,
        from_price_pence: pence,
      });

      if (!result.ok) {
        setTierFeedback({ type: "error", message: result.error });
        return;
      }

      setProducts((prev) =>
        prev.map((p) => (p.id === result.product.id ? result.product : p)),
      );
      setActivePricingProduct(result.product);

      setDrafts((prev) => ({
        ...prev,
        [result.product.id]: {
          availability: result.product.availability,
          cod_eligible: result.product.cod_eligible,
        },
      }));

      // Update tier drafts with new price
      const refreshedTierDrafts: Record<string, string> = {};
      for (const p of result.product.prices ?? []) {
        refreshedTierDrafts[p.id] = formatPenceToPounds(p.price_pence);
      }
      refreshedTierDrafts[result.product.id] = formatPenceToPounds(
        result.product.from_price_pence,
      );
      setTierDrafts(refreshedTierDrafts);

      setTierFeedback({
        type: "success",
        message: "Base price saved and storefront cache revalidated.",
      });
    } catch (err) {
      setTierFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to update base price.",
      });
    } finally {
      setSavingTiers(false);
    }
  }

  // Save Bed Add-on Price (Modal Section 2)
  async function handleSaveBedAddon(addon: AdminBedAddonRow) {
    const draftStr =
      bedDrafts[addon.id] ?? formatPenceToPounds(addon.price_pence);
    let pence: number;
    try {
      pence = parsePoundsToPence(draftStr);
    } catch (err) {
      setBedFeedbacks((prev) => ({
        ...prev,
        [addon.id]: {
          type: "error",
          message:
            err instanceof Error ? err.message : "Invalid price format.",
        },
      }));
      return;
    }

    setBedSavingIds((prev) => ({ ...prev, [addon.id]: true }));
    setBedFeedbacks((prev) => {
      const next = { ...prev };
      delete next[addon.id];
      return next;
    });

    try {
      const result = await updateBedAddonPriceAction({
        id: addon.id,
        price_pence: pence,
      });

      if (!result.ok) {
        setBedFeedbacks((prev) => ({
          ...prev,
          [addon.id]: { type: "error", message: result.error },
        }));
      } else {
        // Sync in active modal
        setActivePricingProduct((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            bedAddons: prev.bedAddons.map((b) =>
              b.id === result.row.id
                ? {
                    ...b,
                    price_pence: result.row.price_pence,
                    updated_at: result.row.updated_at,
                  }
                : b,
            ),
          };
        });

        // Sync across all products in products list
        setProducts((prev) =>
          prev.map((p) => ({
            ...p,
            bedAddons: p.bedAddons.map((b) =>
              b.id === result.row.id
                ? {
                    ...b,
                    price_pence: result.row.price_pence,
                    updated_at: result.row.updated_at,
                  }
                : b,
            ),
          })),
        );

        setBedFeedbacks((prev) => ({
          ...prev,
          [addon.id]: { type: "success", message: "Saved" },
        }));
      }
    } catch (err) {
      setBedFeedbacks((prev) => ({
        ...prev,
        [addon.id]: {
          type: "error",
          message: err instanceof Error ? err.message : "Failed to save.",
        },
      }));
    } finally {
      setBedSavingIds((prev) => ({ ...prev, [addon.id]: false }));
    }
  }

  // Save Fabric / Material Adjustment Price (Modal Section 3)
  async function handleSaveMaterialAdjustment(
    adj: AdminMaterialAdjustmentRow,
  ) {
    const draftStr =
      materialDrafts[adj.id] ?? formatPenceToPounds(adj.adjustment_pence);
    let pence: number;
    try {
      pence = parsePoundsToPence(draftStr);
    } catch (err) {
      setMaterialFeedbacks((prev) => ({
        ...prev,
        [adj.id]: {
          type: "error",
          message:
            err instanceof Error ? err.message : "Invalid price format.",
        },
      }));
      return;
    }

    setMaterialSavingIds((prev) => ({ ...prev, [adj.id]: true }));
    setMaterialFeedbacks((prev) => {
      const next = { ...prev };
      delete next[adj.id];
      return next;
    });

    try {
      const result = await updateMaterialAdjustmentAction({
        id: adj.id,
        adjustment_pence: pence,
      });

      if (!result.ok) {
        setMaterialFeedbacks((prev) => ({
          ...prev,
          [adj.id]: { type: "error", message: result.error },
        }));
      } else {
        // Sync matching material and size across modal
        setActivePricingProduct((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            materialAdjustments: prev.materialAdjustments.map((m) =>
              m.material === result.row.material && m.size === result.row.size
                ? {
                    ...m,
                    adjustment_pence: result.row.adjustment_pence,
                    updated_at: result.row.updated_at,
                  }
                : m,
            ),
          };
        });

        // Sync matching material and size across all products
        setProducts((prev) =>
          prev.map((p) => ({
            ...p,
            materialAdjustments: p.materialAdjustments.map((m) =>
              m.material === result.row.material && m.size === result.row.size
                ? {
                    ...m,
                    adjustment_pence: result.row.adjustment_pence,
                    updated_at: result.row.updated_at,
                  }
                : m,
            ),
          })),
        );

        setMaterialFeedbacks((prev) => ({
          ...prev,
          [adj.id]: { type: "success", message: "Saved" },
        }));
      }
    } catch (err) {
      setMaterialFeedbacks((prev) => ({
        ...prev,
        [adj.id]: {
          type: "error",
          message: err instanceof Error ? err.message : "Failed to save.",
        },
      }));
    } finally {
      setMaterialSavingIds((prev) => ({ ...prev, [adj.id]: false }));
    }
  }

  // Save Wardrobe Add-on Price (Modal Section 4)
  async function handleSaveWardrobeAddon(addon: AdminWardrobeAddonRow) {
    const draftStr =
      wardrobeDrafts[addon.id] ??
      formatPenceToPounds(addon.addon_price_pence);
    let pence: number;
    try {
      pence = parsePoundsToPence(draftStr);
    } catch (err) {
      setWardrobeFeedbacks((prev) => ({
        ...prev,
        [addon.id]: {
          type: "error",
          message:
            err instanceof Error ? err.message : "Invalid price format.",
        },
      }));
      return;
    }

    setWardrobeSavingIds((prev) => ({ ...prev, [addon.id]: true }));
    setWardrobeFeedbacks((prev) => {
      const next = { ...prev };
      delete next[addon.id];
      return next;
    });

    try {
      const result = await updateWardrobeAddonPriceAction({
        id: addon.id,
        addon_price_pence: pence,
      });

      if (!result.ok) {
        setWardrobeFeedbacks((prev) => ({
          ...prev,
          [addon.id]: { type: "error", message: result.error },
        }));
      } else {
        // Sync in active modal
        setActivePricingProduct((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            wardrobeAddons: prev.wardrobeAddons.map((w) =>
              w.id === result.row.id
                ? {
                    ...w,
                    addon_price_pence: result.row.addon_price_pence,
                    updated_at: result.row.updated_at,
                  }
                : w,
            ),
          };
        });

        // Sync across all products in products list
        setProducts((prev) =>
          prev.map((p) => ({
            ...p,
            wardrobeAddons: p.wardrobeAddons.map((w) =>
              w.id === result.row.id
                ? {
                    ...w,
                    addon_price_pence: result.row.addon_price_pence,
                    updated_at: result.row.updated_at,
                  }
                : w,
            ),
          })),
        );

        setWardrobeFeedbacks((prev) => ({
          ...prev,
          [addon.id]: { type: "success", message: "Saved" },
        }));
      }
    } catch (err) {
      setWardrobeFeedbacks((prev) => ({
        ...prev,
        [addon.id]: {
          type: "error",
          message: err instanceof Error ? err.message : "Failed to save.",
        },
      }));
    } finally {
      setWardrobeSavingIds((prev) => ({ ...prev, [addon.id]: false }));
    }
  }

  // Bed add-ons grouped by addon_group in modal
  const modalBedGroups = useMemo(() => {
    if (!activePricingProduct?.bedAddons?.length) return [];
    const map = new Map<string, AdminBedAddonRow[]>();
    for (const b of activePricingProduct.bedAddons) {
      const list = map.get(b.addon_group) ?? [];
      list.push(b);
      map.set(b.addon_group, list);
    }
    return Array.from(map.entries());
  }, [activePricingProduct?.bedAddons]);

  return (
    <div className="space-y-6">
      {/* Search & Status Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {/* Search Input */}
        <div className="relative w-full max-w-md">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU (e.g. BF-P001), or slug..."
            className="w-full rounded-xl border border-[#EAE3D6] bg-white px-4 py-2.5 pl-10 text-sm text-[#1A1816] placeholder:text-[#5C5751] focus:border-[#8C5E35] focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35]"
          />
          <svg
            aria-hidden="true"
            className="absolute top-3 left-3 h-4 w-4 text-[#5C5751]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>

        {/* Availability & Media Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-xl border border-[#EAE3D6] bg-white p-1">
            <button
              type="button"
              onClick={() => setFilterAvailability("all")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterAvailability === "all"
                  ? "bg-neutral-950 text-white shadow-xs"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              All ({counts.all})
            </button>
            <button
              type="button"
              onClick={() => setFilterAvailability("available")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterAvailability === "available"
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              Available ({counts.available})
            </button>
            <button
              type="button"
              onClick={() => setFilterAvailability("out_of_stock")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterAvailability === "out_of_stock"
                  ? "bg-stone-800 text-white shadow-xs"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              Out of Stock ({counts.out_of_stock})
            </button>
          </div>

          <button
            type="button"
            aria-pressed={filterMissingImagesOnly}
            onClick={() => setFilterMissingImagesOnly((prev) => !prev)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              filterMissingImagesOnly
                ? "border-[#8C5E35] bg-[#8C5E35] text-white shadow-xs"
                : "border-[#EAE3D6] bg-white text-[#1A1816] hover:border-[#8C5E35]/50 hover:bg-[#FAF7F2]"
            }`}
          >
            Missing Images ({counts.missingImages})
          </button>

          <button
            type="button"
            aria-pressed={archiveView === "archived"}
            onClick={() =>
              setArchiveView((prev) =>
                prev === "archived" ? "active" : "archived",
              )
            }
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              archiveView === "archived"
                ? "border-stone-800 bg-stone-800 text-white shadow-xs"
                : "border-[#EAE3D6] bg-white text-[#1A1816] hover:border-stone-400 hover:bg-stone-50"
            }`}
          >
            Archived ({archivedCount})
          </button>

          <Link
            href="/admin/catalogue/new/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#192721] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#243830]"
          >
            + New Product
          </Link>
        </div>
      </div>

      {archiveView === "archived" && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-300 bg-stone-100 px-4 py-3 text-xs font-medium text-stone-800"
        >
          <span>
            Viewing <strong>Archived</strong> products ({archivedCount}). Archived products are hidden from storefront listings, search, and sitemap while preserving order history.
          </span>
          <button
            type="button"
            onClick={() => setArchiveView("active")}
            className="rounded-lg border border-stone-400 bg-white px-3 py-1 font-semibold text-stone-900 hover:bg-stone-50"
          >
            Return to Active Products
          </button>
        </div>
      )}

      {/* Category Filter Menu (Storefront Navigation Parity) */}
      <div ref={categoryMenuRef} className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* All Categories Button */}
          <button
            type="button"
            onClick={() => {
              setSelectedCategoryPath(null);
              setOpenDropdownCategory(null);
            }}
            title="All Categories"
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all border ${
              selectedCategoryPath === null
                ? "bg-[#1A1816] text-white border-[#1A1816] shadow-xs"
                : "border-[#EAE3D6] bg-white text-[#1A1816] hover:border-[#8C5E35]/50 hover:bg-[#FAF7F2]"
            }`}
          >
            All
          </button>

          {/* Top-Level Categories & Subcategory Dropdowns */}
          {navigationTree.map((cat) => {
            const hasSubcategories = Boolean(cat.sections && cat.sections.length > 0);
            const isSelectedExact = selectedCategoryPath === cat.href;
            const isChildSelected = Boolean(
              cat.sections?.some((sec) =>
                sec.links.some((l) => l.href === selectedCategoryPath),
              ),
            );
            const isActive = isSelectedExact || isChildSelected;
            const isDropdownOpen = openDropdownCategory === cat.name;

            return (
              <div key={cat.name} className="relative inline-flex items-center">
                {/* Unified Split-Button Pill */}
                <div
                  className={`inline-flex items-center overflow-hidden rounded-lg border transition-colors ${
                    isActive
                      ? "bg-[#1A1816] text-white border-[#1A1816] shadow-xs"
                      : "bg-white text-[#1A1816] border-[#EAE3D6] hover:border-[#8C5E35]/50 hover:bg-[#FAF7F2]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategoryPath(cat.href);
                      setOpenDropdownCategory(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? "text-white hover:bg-white/10"
                        : "text-[#1A1816] hover:text-[#8C5E35]"
                    }`}
                    title={`Filter by ${cat.name}`}
                  >
                    {cat.name}
                  </button>

                  {hasSubcategories && (
                    <button
                      type="button"
                      onClick={() =>
                        setOpenDropdownCategory((prev) =>
                          prev === cat.name ? null : cat.name,
                        )
                      }
                      aria-label={`Toggle ${cat.name} subcategories`}
                      aria-expanded={isDropdownOpen}
                      className={`border-l px-2 py-1.5 text-xs transition-colors ${
                        isActive
                          ? "border-white/20 text-white hover:bg-white/10"
                          : "border-[#EAE3D6] text-[#5C5751] hover:bg-[#FAF7F2] hover:text-[#1A1816]"
                      }`}
                    >
                      <svg
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          isDropdownOpen ? "rotate-180" : ""
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </button>
                  )}
                </div>

                {/* Subcategories Dropdown Menu */}
                {hasSubcategories && isDropdownOpen && (
                  <div className="absolute top-full left-0 z-30 mt-1 min-w-[220px] max-w-sm rounded-xl border border-[#EAE3D6] bg-white p-2 shadow-lg ring-1 ring-black/5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategoryPath(cat.href);
                        setOpenDropdownCategory(null);
                      }}
                      className={`w-full text-left rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors flex items-center justify-between ${
                        isSelectedExact
                          ? "bg-[#1A1816] text-white"
                          : "text-[#1A1816] hover:bg-[#FAF7F2]"
                      }`}
                    >
                      <span>{cat.viewAllText ?? `All ${cat.name}`}</span>
                      {isSelectedExact && <span className="text-xs">✓</span>}
                    </button>
                    <div className="my-1.5 border-t border-[#EAE3D6]" />
                    {cat.sections?.map((sec, secIdx) => (
                      <div key={secIdx} className="space-y-1">
                        {sec.title && (
                          <div className="px-3 pt-1.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-[#5C5751]">
                            {sec.title}
                          </div>
                        )}
                        {sec.links.map((link) => {
                          const isLinkSelected =
                            selectedCategoryPath === link.href;
                          return (
                            <button
                              key={link.href}
                              type="button"
                              onClick={() => {
                                setSelectedCategoryPath(link.href);
                                setOpenDropdownCategory(null);
                              }}
                              className={`w-full text-left rounded-lg px-3 py-1.5 text-xs transition-colors flex items-center justify-between ${
                                isLinkSelected
                                  ? "bg-[#1A1816] text-white font-semibold"
                                  : "text-neutral-700 hover:bg-[#FAF7F2] hover:text-neutral-900"
                              }`}
                            >
                              <span>{link.name}</span>
                              {isLinkSelected && <span className="text-xs">✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Active Category Filter Breadcrumb Bar */}
        {selectedCategoryPath && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#5C5751]">
            <span className="font-medium">Filtered Category:</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] px-3 py-1 text-xs font-semibold text-[#8C5E35] border border-[#EAE3D6]">
              {activeCategoryInfo?.link ? (
                <>
                  <span>{activeCategoryInfo.category.name}</span>
                  <span className="text-[#5C5751]/60">›</span>
                  <span>{activeCategoryInfo.link.name}</span>
                </>
              ) : activeCategoryInfo?.category ? (
                <span>{activeCategoryInfo.category.name} (All)</span>
              ) : (
                <span>{selectedCategoryPath}</span>
              )}
              <button
                type="button"
                onClick={() => setSelectedCategoryPath(null)}
                className="ml-1 rounded-full p-0.5 text-neutral-500 hover:bg-[#EAE3D6] hover:text-neutral-900"
                aria-label="Clear category filter"
              >
                <svg
                  className="h-3 w-3"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </span>
            <span className="text-neutral-500">
              ({filteredProducts.length}{" "}
              {filteredProducts.length === 1 ? "product" : "products"})
            </span>
          </div>
        )}
      </div>

      {/* Product List Table */}
      <div className="overflow-hidden rounded-2xl border border-[#EAE3D6] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAE3D6] bg-[#FAF7F2] text-xs font-bold uppercase tracking-wider text-[#5C5751]">
                <th scope="col" className="px-6 py-4">
                  Product & Options
                </th>
                <th scope="col" className="px-6 py-4">
                  Base Price (£)
                </th>
                <th scope="col" className="px-6 py-4">
                  Stock Status
                </th>
                <th scope="col" className="px-6 py-4 text-center">
                  COD Eligible
                </th>
                <th scope="col" className="px-6 py-4 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE3D6] text-sm">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-12 text-center text-sm text-[#5C5751]"
                  >
                    No products matched your search or filter.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const draft = getDraft(product);
                  const isDirty = isRowDirty(product);
                  const isSaving = Boolean(savingIds[product.id]);
                  const feedback = feedbacks[product.id];
                  const hasMultiSizes = Boolean(
                    product.prices && product.prices.length > 1,
                  );
                  const hasBedAddons = Boolean(
                    product.bedAddons && product.bedAddons.length > 0,
                  );
                  const hasFabrics = Boolean(
                    product.materialAdjustments &&
                      product.materialAdjustments.length > 0,
                  );
                  const hasWardrobes = Boolean(
                    product.wardrobeAddons &&
                      product.wardrobeAddons.length > 0,
                  );

                  return (
                    <tr
                      key={product.id}
                      className={`transition-colors hover:bg-stone-50/70 ${
                        isDirty ? "bg-amber-50/25" : ""
                      }`}
                    >
                      {/* Product Name, Thumbnail, SKU, Storefront link & Option Summary Badges */}
                      <td className="px-6 py-4">
                        <div className="flex items-start gap-3.5">
                          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#EAE3D6] bg-[#FAF7F2]">
                            {product.primaryImageUrl ? (
                              <Image
                                src={product.primaryImageUrl}
                                alt={product.name}
                                fill
                                sizes="48px"
                                unoptimized
                                className="object-cover"
                              />
                            ) : (
                              <div
                                aria-hidden="true"
                                className="flex h-full w-full items-center justify-center text-[#A79B8C]"
                              >
                                <svg
                                  className="h-5 w-5"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                  strokeWidth={1.6}
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                                  />
                                </svg>
                              </div>
                            )}
                          </div>

                          <div className="flex min-w-0 flex-col gap-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-[#1A1816]">
                                {product.name}
                              </span>
                              <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 font-mono">
                                {product.product_code}
                              </span>
                              {product.import_ready === false && (
                                <span className="inline-flex items-center rounded-md border border-stone-300 bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-800">
                                  Archived
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-3">
                              {product.import_ready !== false ? (
                                <Link
                                  href={product.canonical_path}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-xs text-[#8C5E35] hover:underline"
                                >
                                  <span>Storefront page</span>
                                  <span aria-hidden="true">↗</span>
                                </Link>
                              ) : (
                                <span className="text-xs text-stone-500">
                                  Hidden from storefront
                                </span>
                              )}
                            </div>

                            {/* Summary Configuration Badges */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {hasMultiSizes ? (
                                <span className="inline-flex items-center rounded-md border border-[#EAE3D6] bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-semibold text-[#5C5751]">
                                  {product.prices.length} sizes
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                                  Base price
                                </span>
                              )}
                              {hasBedAddons && (
                                <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                  {product.bedAddons.length} bed add-ons
                                </span>
                              )}
                              {hasFabrics && (
                                <span className="inline-flex items-center rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-900">
                                  {product.materialAdjustments.length} fabrics
                                </span>
                              )}
                              {hasWardrobes && (
                                <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-900">
                                  {product.wardrobeAddons.length} companion pieces
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Base Price Column (Read-only formatted text; managed via modal) */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="text-sm font-semibold text-[#1A1816]">
                            {hasMultiSizes ? "From " : ""}
                            £{formatPenceToPounds(product.from_price_pence)}
                          </span>
                          <span className="text-[11px] text-[#5C5751]">
                            {hasMultiSizes
                              ? `Min of ${product.prices.length} sizes`
                              : "Standard base price"}
                          </span>
                        </div>
                      </td>

                      {/* Stock Availability select */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <select
                          value={draft.availability}
                          onChange={(e) =>
                            handleDraftChange(product.id, {
                              availability: e.target
                                .value as ProductAvailability,
                            })
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35] ${
                            draft.availability === "available"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-stone-200 bg-stone-100 text-stone-700"
                          }`}
                        >
                          <option value="available">In Stock</option>
                          <option value="out_of_stock">Out of Stock</option>
                        </select>
                      </td>

                      {/* COD Eligible toggle */}
                      <td className="px-6 py-4 text-center whitespace-nowrap">
                        <label className="inline-flex cursor-pointer items-center justify-center">
                          <input
                            type="checkbox"
                            checked={draft.cod_eligible}
                            onChange={(e) =>
                              handleDraftChange(product.id, {
                                cod_eligible: e.target.checked,
                              })
                            }
                            className="h-4 w-4 rounded-md border-[#EAE3D6] text-[#8C5E35] focus:ring-[#8C5E35]"
                          />
                          <span className="sr-only">
                            COD Eligible for {product.name}
                          </span>
                        </label>
                      </td>

                      {/* Actions: Media Button + Manage Pricing Button + Archive/Restore + Quick Row Save */}
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {feedback ? (
                            <span
                              className={`text-xs font-medium ${
                                feedback.type === "success"
                                  ? "text-emerald-700"
                                  : "text-red-700"
                              }`}
                            >
                              {feedback.message}
                            </span>
                          ) : null}

                          {/* Quick Table Save (for stock, COD, or single price) */}
                          {isDirty && (
                            <button
                              type="button"
                              disabled={isSaving || isPending}
                              onClick={() => handleSaveRow(product)}
                              className="rounded-lg bg-[#8C5E35] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#724B2A] transition-all disabled:opacity-50"
                            >
                              {isSaving ? "Saving…" : "Save"}
                            </button>
                          )}

                          {/* Edit Details & SEO Link */}
                          <Link
                            href={`/admin/catalogue/${product.id}/`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE3D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1816] transition-colors hover:border-[#8C5E35] hover:bg-[#FAF7F2]"
                          >
                            <span>Edit Details & SEO</span>
                          </Link>

                          {/* Manage Media Button */}
                          <button
                            type="button"
                            onClick={() => setActiveMediaProduct(product)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE3D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1816] transition-colors hover:border-[#8C5E35] hover:bg-[#FAF7F2]"
                          >
                            <span>Media ({product.imageCount})</span>
                          </button>

                          {/* Manage Pricing Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenPricingModal(product)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE3D6] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#8C5E35] transition-colors hover:border-[#8C5E35] hover:bg-amber-50"
                          >
                            <span>Manage Pricing</span>
                            <span aria-hidden="true">→</span>
                          </button>

                          {/* 2-Step Archive / Unarchive Control */}
                          {confirmArchiveId === product.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={Boolean(archivingIds[product.id])}
                                onClick={() =>
                                  void handleToggleArchive(
                                    product,
                                    product.import_ready !== false,
                                  )
                                }
                                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 ${
                                  product.import_ready === false
                                    ? "bg-emerald-700 hover:bg-emerald-800"
                                    : "bg-red-600 hover:bg-red-700"
                                }`}
                              >
                                {archivingIds[product.id]
                                  ? "Updating…"
                                  : product.import_ready === false
                                    ? "Confirm Restore"
                                    : "Confirm Archive"}
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(archivingIds[product.id])}
                                onClick={() => setConfirmArchiveId(null)}
                                className="rounded-lg border border-[#EAE3D6] bg-white px-2 py-1.5 text-xs font-medium text-[#5C5751] hover:bg-stone-50"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={Boolean(archivingIds[product.id])}
                              onClick={() => setConfirmArchiveId(product.id)}
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                                product.import_ready === false
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                  : "border-stone-200 bg-stone-50 text-stone-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                              }`}
                            >
                              {product.import_ready === false
                                ? "Restore"
                                : "Archive"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unified "Manage Pricing" Modal */}
      {activePricingProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pricing-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingTiers) {
              handleClosePricingModal();
            }
          }}
        >
          <div className="relative max-h-[90vh] w-full max-w-4xl flex flex-col rounded-3xl border border-[#EAE3D6] bg-[#FAF7F2] shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#EAE3D6] bg-white px-6 py-5">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="pricing-modal-title"
                    className="text-lg font-bold text-[#1A1816]"
                  >
                    {activePricingProduct.name}
                  </h2>
                  <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 font-mono">
                    {activePricingProduct.product_code}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#5C5751]">
                  <Link
                    href={activePricingProduct.canonical_path}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#8C5E35] hover:underline"
                  >
                    View Storefront page ↗
                  </Link>
                  <span>•</span>
                  <span>
                    Pricing Basis:{" "}
                    <strong>{activePricingProduct.pricing_basis}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Current Storefront:{" "}
                    <strong>
                      £{formatPenceToPounds(activePricingProduct.from_price_pence)}
                    </strong>
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClosePricingModal}
                disabled={savingTiers}
                className="rounded-full p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700 transition-colors disabled:opacity-50"
                aria-label="Close modal"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* SECTION 1: Base / Size Tier Prices */}
              <div className="rounded-2xl border border-[#EAE3D6] bg-white p-5 shadow-xs">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-[#EAE3D6] pb-3 mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#1A1816] uppercase tracking-wider">
                      {activePricingProduct.prices &&
                      activePricingProduct.prices.length > 1
                        ? "1. Size & Variant Tier Prices"
                        : "1. Base Product Price"}
                    </h3>
                    <p className="text-xs text-[#5C5751]">
                      {activePricingProduct.prices &&
                      activePricingProduct.prices.length > 1
                        ? "Configure individual prices for each size tier. The lowest price automatically becomes the starting price."
                        : "Configure the single base price for this product."}
                    </p>
                  </div>

                  {activePricingProduct.prices &&
                    activePricingProduct.prices.length > 1 &&
                    liveMinFromPrice !== null && (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs">
                        <span className="text-[#5C5751]">Starting From:</span>
                        <strong className="text-[#8C5E35] font-bold">
                          £{formatPenceToPounds(liveMinFromPrice)}
                        </strong>
                      </div>
                    )}
                </div>

                {activePricingProduct.prices &&
                activePricingProduct.prices.length > 1 ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {activePricingProduct.prices.map((p) => {
                        const parsedDraftPence = tryParsePoundsToPence(tierDrafts[p.id] ?? "");
                        const isMin =
                          liveMinFromPrice !== null &&
                          parsedDraftPence !== null &&
                          liveMinFromPrice === parsedDraftPence;
                        return (
                          <div
                            key={p.id}
                            className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                              isMin
                                ? "border-amber-300 bg-amber-50/30"
                                : "border-[#EAE3D6] bg-stone-50/40"
                            }`}
                          >
                            <div className="flex flex-col min-w-0">
                              <span className="text-sm font-semibold text-[#1A1816] truncate">
                                {formatPriceKeyLabel(p.price_key)}
                              </span>
                              <span className="text-[11px] font-mono text-[#5C5751]">
                                {p.price_code}
                              </span>
                            </div>

                            <div className="relative w-28 shrink-0">
                              <span
                                aria-hidden="true"
                                className="absolute top-2 left-2.5 text-sm font-semibold text-[#5C5751]"
                              >
                                £
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={tierDrafts[p.id] ?? ""}
                                onChange={(e) => {
                                  setTierDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: e.target.value,
                                  }));
                                  if (tierFeedback) setTierFeedback(null);
                                }}
                                className="w-full rounded-lg border border-[#EAE3D6] bg-white py-1.5 pr-2 pl-6 text-sm font-semibold text-[#1A1816] focus:border-[#8C5E35] focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35]"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <div>
                        {tierFeedback && (
                          <span
                            className={`text-xs font-semibold ${
                              tierFeedback.type === "success"
                                ? "text-emerald-700"
                                : "text-red-700"
                            }`}
                          >
                            {tierFeedback.message}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={savingTiers || !isTierDraftDirty}
                        onClick={handleSaveTiers}
                        className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all shadow-xs ${
                          isTierDraftDirty
                            ? "bg-[#8C5E35] text-white hover:bg-[#724B2A]"
                            : "bg-stone-100 text-stone-400 cursor-not-allowed shadow-none"
                        } disabled:opacity-50`}
                      >
                        {savingTiers ? "Saving Size Prices…" : "Save Size Prices"}
                      </button>
                    </div>
                  </div>
                ) : (
                  // Single Base Price
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="relative w-40">
                      <span
                        aria-hidden="true"
                        className="absolute top-2 left-3 text-sm font-semibold text-[#5C5751]"
                      >
                        £
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={
                          activePricingProduct.prices[0]
                            ? tierDrafts[activePricingProduct.prices[0].id] ??
                              formatPenceToPounds(
                                activePricingProduct.from_price_pence,
                              )
                            : tierDrafts[activePricingProduct.id] ??
                              formatPenceToPounds(
                                activePricingProduct.from_price_pence,
                              )
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          const key =
                            activePricingProduct.prices[0]?.id ??
                            activePricingProduct.id;
                          setTierDrafts((prev) => ({
                            ...prev,
                            [key]: val,
                          }));
                          if (tierFeedback) setTierFeedback(null);
                        }}
                        className="w-full rounded-lg border border-[#EAE3D6] bg-white py-1.5 pr-2.5 pl-7 text-sm font-semibold text-[#1A1816] focus:border-[#8C5E35] focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35]"
                      />
                    </div>

                    <div className="flex items-center gap-3">
                      {tierFeedback && (
                        <span
                          className={`text-xs font-semibold ${
                            tierFeedback.type === "success"
                              ? "text-emerald-700"
                              : "text-red-700"
                          }`}
                        >
                          {tierFeedback.message}
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={savingTiers}
                        onClick={handleSaveSingleBasePrice}
                        className="rounded-xl bg-[#8C5E35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#724B2A] transition-all shadow-xs disabled:opacity-50"
                      >
                        {savingTiers ? "Saving Base Price…" : "Save Base Price"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 2: Bed Add-ons & Packages (Only rendered if bedAddons.length > 0) */}
              {activePricingProduct.bedAddons &&
                activePricingProduct.bedAddons.length > 0 && (
                  <div className="rounded-2xl border border-[#EAE3D6] bg-white p-5 shadow-xs space-y-5">
                    <div className="border-b border-[#EAE3D6] pb-3">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[#1A1816] uppercase tracking-wider">
                          2. Applicable Bed Add-ons & Upgrades
                        </h3>
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                          {activePricingProduct.bedAddons.length} Options
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#5C5751]">
                        Mattress, storage, and headboard packages applicable to this bed.
                        Items marked <em>Shared</em> synchronize across all beds in the catalogue.
                      </p>
                    </div>

                    <div className="space-y-6">
                      {modalBedGroups.map(([groupName, addons]) => (
                        <div key={groupName} className="space-y-2">
                          <h4 className="text-xs font-bold text-[#8C5E35] uppercase tracking-wider">
                            {groupName} ({addons.length})
                          </h4>
                          <div className="divide-y divide-[#EAE3D6] rounded-xl border border-[#EAE3D6] bg-stone-50/30 overflow-hidden">
                            {addons.map((addon) => {
                              const draftPrice =
                                bedDrafts[addon.id] ??
                                formatPenceToPounds(addon.price_pence);
                              const isDirty =
                                draftPrice !==
                                formatPenceToPounds(addon.price_pence);
                              const isSaving = Boolean(bedSavingIds[addon.id]);
                              const fb = bedFeedbacks[addon.id];

                              return (
                                <div
                                  key={addon.id}
                                  className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 transition-colors ${
                                    isDirty ? "bg-amber-50/40" : "bg-white"
                                  }`}
                                >
                                  <div className="flex flex-col min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-semibold text-[#1A1816]">
                                        {addon.option_name}
                                      </span>
                                      {addon.isShared ? (
                                        <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                          Shared
                                        </span>
                                      ) : (
                                        <span className="rounded-md border border-stone-200 bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700">
                                          Bed Specific
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] text-[#5C5751]">
                                      {addon.option_detail || "Standard option"}
                                      {addon.size ? ` • Size: ${addon.size}` : ""}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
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
                                        value={draftPrice}
                                        onChange={(e) => {
                                          setBedDrafts((prev) => ({
                                            ...prev,
                                            [addon.id]: e.target.value,
                                          }));
                                          setBedFeedbacks((prev) => {
                                            if (!prev[addon.id]) return prev;
                                            const n = { ...prev };
                                            delete n[addon.id];
                                            return n;
                                          });
                                        }}
                                        className="w-full rounded-lg border border-[#EAE3D6] bg-white py-1 pr-1.5 pl-5 text-xs font-semibold text-[#1A1816] focus:border-[#8C5E35] focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35]"
                                      />
                                    </div>

                                    {fb && (
                                      <span
                                        className={`text-[11px] font-semibold ${
                                          fb.type === "success"
                                            ? "text-emerald-700"
                                            : "text-red-700"
                                        }`}
                                      >
                                        {fb.message}
                                      </span>
                                    )}

                                    <button
                                      type="button"
                                      disabled={isSaving || !isDirty}
                                      onClick={() => handleSaveBedAddon(addon)}
                                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                                        isDirty
                                          ? "bg-[#8C5E35] text-white hover:bg-[#724B2A]"
                                          : "bg-stone-100 text-stone-400 cursor-not-allowed"
                                      } disabled:opacity-50`}
                                    >
                                      {isSaving ? "…" : "Save"}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* SECTION 3: Fabric & Material Surcharges (Only rendered if materialAdjustments.length > 0) */}
              {activePricingProduct.materialAdjustments &&
                activePricingProduct.materialAdjustments.length > 0 && (
                  <div className="rounded-2xl border border-[#EAE3D6] bg-white p-5 shadow-xs space-y-4">
                    <div className="border-b border-[#EAE3D6] pb-3">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[#1A1816] uppercase tracking-wider">
                          3. Fabric & Material Surcharges
                        </h3>
                        <span className="rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-xs font-semibold text-purple-900">
                          {activePricingProduct.materialAdjustments.length} Tiers
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#5C5751]">
                        Premium upholstery surcharges for this bed. Updates automatically sync all matching fabric and size combinations across the store.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {activePricingProduct.materialAdjustments.map((adj) => {
                        const draftVal =
                          materialDrafts[adj.id] ??
                          formatPenceToPounds(adj.adjustment_pence);
                        const isDirty =
                          draftVal !==
                          formatPenceToPounds(adj.adjustment_pence);
                        const isSaving = Boolean(materialSavingIds[adj.id]);
                        const fb = materialFeedbacks[adj.id];

                        return (
                          <div
                            key={adj.id}
                            className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                              isDirty
                                ? "border-amber-300 bg-amber-50/30"
                                : "border-[#EAE3D6] bg-white"
                            }`}
                          >
                            <div className="flex flex-col min-w-0">
                              <span className="text-xs font-semibold text-[#1A1816]">
                                {adj.material}
                              </span>
                              <span className="text-[11px] text-[#5C5751]">
                                Size: {adj.size}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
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
                                  value={draftVal}
                                  onChange={(e) => {
                                    setMaterialDrafts((prev) => ({
                                      ...prev,
                                      [adj.id]: e.target.value,
                                    }));
                                    setMaterialFeedbacks((prev) => {
                                      if (!prev[adj.id]) return prev;
                                      const n = { ...prev };
                                      delete n[adj.id];
                                      return n;
                                    });
                                  }}
                                  className="w-full rounded-lg border border-[#EAE3D6] bg-white py-1 pr-1.5 pl-5 text-xs font-semibold text-[#1A1816] focus:border-[#8C5E35] focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35]"
                                />
                              </div>

                              {fb && (
                                <span
                                  className={`text-[11px] font-semibold ${
                                    fb.type === "success"
                                      ? "text-emerald-700"
                                      : "text-red-700"
                                  }`}
                                >
                                  {fb.message}
                                </span>
                              )}

                              <button
                                type="button"
                                disabled={isSaving || !isDirty}
                                onClick={() => handleSaveMaterialAdjustment(adj)}
                                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                                  isDirty
                                    ? "bg-[#8C5E35] text-white hover:bg-[#724B2A]"
                                    : "bg-stone-100 text-stone-400 cursor-not-allowed"
                                } disabled:opacity-50`}
                              >
                                {isSaving ? "…" : "Save"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* SECTION 4: Wardrobe Companion Add-ons (Only rendered if wardrobeAddons.length > 0) */}
              {activePricingProduct.wardrobeAddons &&
                activePricingProduct.wardrobeAddons.length > 0 && (
                  <div className="rounded-2xl border border-[#EAE3D6] bg-white p-5 shadow-xs space-y-4">
                    <div className="border-b border-[#EAE3D6] pb-3">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[#1A1816] uppercase tracking-wider">
                          4. Companion Furniture Add-ons
                        </h3>
                        <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-900">
                          {activePricingProduct.wardrobeAddons.length} Items
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#5C5751]">
                        Matching bedside tables, chests, and companion pieces available with this complete wardrobe set.
                      </p>
                    </div>

                    <div className="divide-y divide-[#EAE3D6] rounded-xl border border-[#EAE3D6] bg-stone-50/30 overflow-hidden">
                      {activePricingProduct.wardrobeAddons.map((addon) => {
                        const draftPrice =
                          wardrobeDrafts[addon.id] ??
                          formatPenceToPounds(addon.addon_price_pence);
                        const isDirty =
                          draftPrice !==
                          formatPenceToPounds(addon.addon_price_pence);
                        const isSaving = Boolean(wardrobeSavingIds[addon.id]);
                        const fb = wardrobeFeedbacks[addon.id];

                        return (
                          <div
                            key={addon.id}
                            className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 transition-colors ${
                              isDirty ? "bg-amber-50/40" : "bg-white"
                            }`}
                          >
                            <span className="text-xs font-semibold text-[#1A1816]">
                              {addon.addon_item}
                            </span>

                            <div className="flex items-center gap-2 shrink-0">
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
                                  value={draftPrice}
                                  onChange={(e) => {
                                    setWardrobeDrafts((prev) => ({
                                      ...prev,
                                      [addon.id]: e.target.value,
                                    }));
                                    setWardrobeFeedbacks((prev) => {
                                      if (!prev[addon.id]) return prev;
                                      const n = { ...prev };
                                      delete n[addon.id];
                                      return n;
                                    });
                                  }}
                                  className="w-full rounded-lg border border-[#EAE3D6] bg-white py-1 pr-1.5 pl-5 text-xs font-semibold text-[#1A1816] focus:border-[#8C5E35] focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35]"
                                />
                              </div>

                              {fb && (
                                <span
                                  className={`text-[11px] font-semibold ${
                                    fb.type === "success"
                                      ? "text-emerald-700"
                                      : "text-red-700"
                                  }`}
                                >
                                  {fb.message}
                                </span>
                              )}

                              <button
                                type="button"
                                disabled={isSaving || !isDirty}
                                onClick={() => handleSaveWardrobeAddon(addon)}
                                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                                  isDirty
                                    ? "bg-[#8C5E35] text-white hover:bg-[#724B2A]"
                                    : "bg-stone-100 text-stone-400 cursor-not-allowed"
                                } disabled:opacity-50`}
                              >
                                {isSaving ? "…" : "Save"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-[#EAE3D6] bg-white px-6 py-4">
              <span className="text-xs text-[#5C5751]">
                Changes take effect across the storefront instantly upon saving.
              </span>
              <button
                type="button"
                onClick={handleClosePricingModal}
                disabled={savingTiers}
                className="rounded-xl bg-[#1A1816] px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 transition-colors disabled:opacity-50 shadow-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Media Manager Modal */}
      {activeMediaProduct && (
        <ProductMediaModal
          key={activeMediaProduct.id}
          product={activeMediaProduct}
          onClose={() => setActiveMediaProduct(null)}
          onProductMediaUpdated={handleProductMediaUpdated}
        />
      )}
    </div>
  );
}
