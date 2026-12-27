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
