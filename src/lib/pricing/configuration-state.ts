import type {
  ProductConfigurationGroup,
  ProductConfigurationModel,
  ProductConfigurationValue,
} from "./engine.ts";

export type ConfigurationSelections = Record<string, string[]>;
export type ConfigurationQuantities = Record<string, number>;

function selectedKeysForGroup(
  configuration: ProductConfigurationModel,
  selections: Readonly<ConfigurationSelections>,
  groupCode: string,
): string[] {
  const group = configuration.groups.find((candidate) => candidate.code === groupCode);
  if (!group) return [];
  const selectedIds = new Set(selections[groupCode] ?? []);
  return group.values
    .filter((value) => selectedIds.has(value.id))
    .map((value) => value.key);
}

export function isConfigurationValueAvailable(
  configuration: ProductConfigurationModel,
  value: ProductConfigurationValue,
  selections: Readonly<ConfigurationSelections>,
): boolean {
  return value.dependencies.every((dependency) => {
    const selectedKeys = selectedKeysForGroup(
      configuration,
      selections,
      dependency.groupCode,
    );
    return selectedKeys.some((key) => dependency.allowedValueKeys.includes(key));
  });
}

function preferredDefault(
  configuration: ProductConfigurationModel,
  group: ProductConfigurationGroup,
  selections: Readonly<ConfigurationSelections>,
): ProductConfigurationValue | undefined {
  const available = group.values.filter((value) =>
    isConfigurationValueAvailable(configuration, value, selections),
  );
  return available.find((value) => value.key.startsWith("no_")) ?? available[0];
}

export function reconcileConfigurationSelections(
  configuration: ProductConfigurationModel,
  requested: Readonly<ConfigurationSelections>,
): ConfigurationSelections {
  let reconciled: ConfigurationSelections = Object.fromEntries(
    configuration.groups.map((group) => [
      group.code,
      [...(requested[group.code] ?? [])],
    ]),
  );

  for (let pass = 0; pass < configuration.groups.length + 1; pass += 1) {
    let changed = false;
    const next: ConfigurationSelections = { ...reconciled };

    for (const group of configuration.groups) {
      const requestedIds = new Set(reconciled[group.code] ?? []);
      let selected = group.values
        .filter(
          (value) =>
            requestedIds.has(value.id) &&
            isConfigurationValueAvailable(configuration, value, reconciled),
        )
        .map((value) => value.id);

      if (group.selectionMode === "single") selected = selected.slice(0, 1);
      if (selected.length === 0) {
        const defaultValue = preferredDefault(configuration, group, reconciled);
        if (defaultValue && (group.required || defaultValue.key.startsWith("no_"))) {
          selected = [defaultValue.id];
        }
      }

      if (selected.join("|") !== (reconciled[group.code] ?? []).join("|")) {
        changed = true;
      }
      next[group.code] = selected;
    }

    reconciled = next;
    if (!changed) break;
  }

  return reconciled;
}

export function createInitialConfigurationSelections(
  configuration: ProductConfigurationModel,
): ConfigurationSelections {
  return reconcileConfigurationSelections(configuration, {});
}

export type VariantSearchParams = Readonly<{
  size?: string | null;
  chairs?: string | null;
  colour?: string | null;
  material?: string | null;
}>;

export function resolveSelectionsFromSearchParams(
  configuration: ProductConfigurationModel,
  params?: VariantSearchParams | null,
): ConfigurationSelections {
  const initial = createInitialConfigurationSelections(configuration);
  if (!params) return initial;

  const merged: ConfigurationSelections = { ...initial };

  // 1. size -> group named "Size"
  if (params.size) {
    const targetSize = params.size.trim().toLowerCase();
    const sizeGroup = configuration.groups.find(
      (g) => g.name.toLowerCase() === "size",
    );
    if (sizeGroup) {
      const match = sizeGroup.values.find(
        (v) =>
          v.key.toLowerCase() === targetSize ||
          v.label.toLowerCase() === targetSize,
      );
      if (match) {
        merged[sizeGroup.code] = [match.id];
      }
    }
  }

  // 2. chairs -> group named "Chair Count"
  if (params.chairs) {
    const targetChairs = params.chairs.trim().toLowerCase();
    const chairGroup = configuration.groups.find(
      (g) => g.name.toLowerCase() === "chair count",
    );
    if (chairGroup) {
      const match = chairGroup.values.find(
        (v) =>
          v.key.toLowerCase() === targetChairs ||
          v.label.toLowerCase() === targetChairs ||
          v.key.toLowerCase() === `${targetChairs}_seater`,
      );
      if (match) {
        merged[chairGroup.code] = [match.id];
      }
    }
  }

  // 3. material -> group named "Material"
  if (params.material) {
    const targetMaterial = params.material.trim().toLowerCase();
    const materialGroup = configuration.groups.find(
      (g) => g.name.toLowerCase() === "material",
    );
    if (materialGroup) {
      const match = materialGroup.values.find(
        (v) =>
          v.key.toLowerCase() === targetMaterial ||
          v.label.toLowerCase() === targetMaterial,
      );
      if (match) {
        merged[materialGroup.code] = [match.id];
      }
    }
  }

  // 4. colour -> "Colour" / "Chair Colour" OR "Material-linked Colour"
  if (params.colour) {
    const targetColour = params.colour.trim().toLowerCase();
    const targetKey = targetColour.replace(/\s+/g, "_");

    // Direct Colour or Chair Colour group
    const directColourGroup = configuration.groups.find(
      (g) =>
        g.name.toLowerCase() === "colour" ||
        g.name.toLowerCase() === "chair colour",
    );
    if (directColourGroup) {
      const match = directColourGroup.values.find(
        (v) =>
          v.key.toLowerCase() === targetColour ||
          v.key.toLowerCase() === targetKey ||
          v.label.toLowerCase() === targetColour,
      );
      if (match) {
        merged[directColourGroup.code] = [match.id];
      }
    }

    // Material-linked Colour group
    const mlcGroup = configuration.groups.find(
      (g) => g.name.toLowerCase() === "material-linked colour",
    );
    if (mlcGroup) {
      const matchingValues = mlcGroup.values.filter((v) => {
        const vKey = v.key.toLowerCase();
        const vLabel = v.label.toLowerCase();
        return (
          vLabel === targetColour ||
          vLabel === targetKey ||
          vKey === targetColour ||
          vKey === targetKey ||
          vKey.endsWith(`_${targetKey}`) ||
          vKey.endsWith(`_${targetColour}`)
        );
      });

      if (matchingValues.length > 0) {
        // Try to find a match available under current merged selections
        const availableMatch = matchingValues.find((v) =>
          isConfigurationValueAvailable(configuration, v, merged),
        );

        if (availableMatch) {
          merged[mlcGroup.code] = [availableMatch.id];
        } else {
          // If not available with current material selection, pick the first matching colour
          // and adapt the material selection to satisfy this colour's dependency
          const firstMatch = matchingValues[0];
          merged[mlcGroup.code] = [firstMatch.id];

          const materialGroup = configuration.groups.find(
            (g) => g.name.toLowerCase() === "material",
          );
          if (materialGroup) {
            for (const dep of firstMatch.dependencies) {
              if (dep.groupCode === materialGroup.code) {
                const requiredMat = materialGroup.values.find((mv) =>
                  dep.allowedValueKeys.includes(mv.key),
                );
                if (requiredMat) {
                  merged[materialGroup.code] = [requiredMat.id];
                }
              }
            }
          }
        }
      }
    }
  }

  // 5. Reconcile to ensure all constraints and dependencies are satisfied
  return reconcileConfigurationSelections(configuration, merged);
}

export function flattenSelectedOptionValueIds(
  configuration: ProductConfigurationModel,
  selections: Readonly<ConfigurationSelections>,
): string[] {
  return configuration.groups.flatMap((group) => selections[group.code] ?? []);
}

export function reconcileConfigurationQuantities(
  configuration: ProductConfigurationModel,
  selections: Readonly<ConfigurationSelections>,
  requested: Readonly<ConfigurationQuantities>,
): ConfigurationQuantities {
  const selectedIds = new Set(flattenSelectedOptionValueIds(configuration, selections));
  const quantities: ConfigurationQuantities = {};
  for (const group of configuration.groups) {
    if (group.quantityMode !== "independent") continue;
    for (const value of group.values) {
      if (!selectedIds.has(value.id)) continue;
      const quantity = requested[value.id] ?? 1;
      quantities[value.id] =
        Number.isSafeInteger(quantity) && quantity > 0 ? Math.min(quantity, 99) : 1;
    }
  }
  return quantities;
}

export function isConfigurationComplete(
  configuration: ProductConfigurationModel,
  selections: Readonly<ConfigurationSelections>,
): boolean {
  return configuration.groups.every((group) => {
    if (!group.required) return true;
    const selected = selections[group.code] ?? [];
    return (
      selected.length === 1 &&
      group.values.some(
        (value) =>
          value.id === selected[0] &&
          isConfigurationValueAvailable(configuration, value, selections),
      )
    );
  });
}

export function configurationRequestSignature(
  configuration: ProductConfigurationModel,
  selections: Readonly<ConfigurationSelections>,
  quantities: Readonly<ConfigurationQuantities>,
): string {
  return JSON.stringify({
    selectedOptionValueIds: flattenSelectedOptionValueIds(configuration, selections),
    optionValueQuantities: Object.fromEntries(
      Object.entries(quantities).sort(([left], [right]) => left.localeCompare(right)),
    ),
  });
}
