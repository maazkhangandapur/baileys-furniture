import { createHash } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parse } from "csv-parse/sync";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "../..");
const sourceDirectory = path.join(projectRoot, "data/import/v1");
const businessRulesPath = path.join(
  projectRoot,
  "data/config/product-business-rules.csv",
);
const materialColourValuesPath = path.join(
  projectRoot,
  "data/config/material-colour-values.csv",
);
const optionCorrectionsPath = path.join(
  projectRoot,
  "data/config/catalogue-option-corrections.csv",
);
const foundationMigrationPath = path.join(
  projectRoot,
  "supabase/migrations/202610110001_catalogue_foundation.sql",
);
const optionDisplayOrderMigrationPath = path.join(
  projectRoot,
  "supabase/migrations/202610110002_allow_none_option_display_order_zero.sql",
);
const schemaDocumentationPath = path.join(
  projectRoot,
  "docs/catalogue-database-schema.md",
);
const outputDirectory = path.join(
  projectRoot,
  "data/generated/catalogue-import-v1",
);

const sourceFiles = {
  manifest: "00_import_manifest.csv",
  categories: "01_categories.csv",
  products: "02_products.csv",
  productCategories: "03_product_category_map.csv",
  productOptions: "04_product_options.csv",
  productPrices: "05_product_prices.csv",
  bedAddons: "06_bed_addons.csv",
  materialAdjustments: "07_material_adjustments.csv",
  wardrobeAddons: "08_wardrobe_addons.csv",
  fixedComponents: "09_fixed_components.csv",
};

const expectedHeaders = {
  manifest: [
    "Import Order",
    "File",
    "Rows",
    "Purpose",
    "Depends On",
    "Launch Required",
  ],
  categories: [
    "Category ID",
    "Parent Category ID",
    "Section",
    "Page Level",
    "Label",
    "Slug",
    "URL",
    "Route Status",
    "Launch Indexable",
    "Include in Sitemap",
    "Robots",
    "Product Count",
    "Primary Keyword",
    "Secondary Keywords",
    "Search Intent",
    "SEO Title",
    "Title Len",
    "Meta Description",
    "Meta Len",
    "H1",
    "Intro Copy",
    "Below-Grid Copy",
    "Content Sections",
    "Internal Links",
    "FAQ",
    "Breadcrumb",
    "Schema",
    "Canonical / Indexation Rule",
    "Implementation Notes",
    "Content Status",
  ],
  products: [
    "Product ID",
    "Category",
    "Subcategory / Collection",
    "Product Name",
    "Slug",
    "Canonical Product URL",
    "Primary Category ID",
    "Primary Category URL",
    "H1",
    "Primary Keyword",
    "Secondary Keywords",
    "SEO Title",
    "Title Len",
    "Meta Description",
    "Meta Len",
    "Short Description",
    "Full Product Description",
    "Key Features",
    "Confirmed Specs",
    "Raw Variants / Add-ons",
    "Internal Link Targets",
    "FAQ Prompts",
    "Technical Notes",
    "Source URL 1",
    "Source URL 2",
    "SEO Status",
    "Content Risk",
    "Pricing Basis",
    "From Price (£)",
    "Base Price (£)",
    "Single (£)",
    "Small Double (£)",
    "Double (£)",
    "King Size (£)",
    "2 Seater (£)",
    "4 Seater (£)",
    "6 Seater (£)",
    "Pricing Notes",
    "Pricing Source Product",
    "SEO QA",
    "Import Ready",
  ],
  productCategories: [
    "Relation ID",
    "Product ID",
    "Category ID",
    "Section",
    "Category Label",
    "Category URL",
    "Relation Role",
    "Show in Listing",
    "Launch Active",
    "Notes",
  ],
  productOptions: [
    "Option Group ID",
    "Product ID",
    "Product Name",
    "Category",
    "Subcategory",
    "Product Model",
    "Option Kind",
    "Group Name",
    "Display Order",
    "Creates Separate URL",
    "Raw Configuration Source",
    "Implementation Rule",
  ],
  productPrices: [
    "Price ID",
    "Product ID",
    "Product Name",
    "Category",
    "Pricing Basis",
    "Price Key",
    "Price Label",
    "Price GBP",
    "From Price GBP",
  ],
  bedAddons: [
    "Add-on Price ID",
    "Add-on Group",
    "Target Product ID",
    "Target Product",
    "Linked Product ID",
    "Option Name",
    "Option Detail",
    "Size",
    "Price GBP",
    "Notes",
  ],
  materialAdjustments: [
    "Material Adjustment ID",
    "Product ID",
    "Product Name",
    "Material",
    "Size",
    "Price Adjustment GBP",
    "Notes",
  ],
  wardrobeAddons: [
    "Wardrobe Add-on ID",
    "Collection",
    "Complete Set Product ID",
    "Complete Set Product",
    "Add-on Product ID",
    "Add-on Item",
    "Add-on Price GBP",
    "Quantity Rule",
    "Finish Rule",
  ],
  fixedComponents: [
    "Fixed Component ID",
    "Product ID",
    "Product Name",
    "Category",
    "Component",
  ],
  businessRules: [
    "Product ID",
    "Product Name",
    "Category",
    "Subcategory / Collection",
    "Availability",
    "COD Eligible",
    "COD Rule",
  ],
  materialColourValues: [
    "Material",
    "Material Aliases",
    "Colour Value Key",
    "Colour Label",
    "Display Order",
    "Active",
    "Source Product ID",
    "Source / Authority",
  ],
  optionCorrections: [
    "Option Group ID",
    "Product ID",
    "Action",
    "Reason",
    "Source / Authority",
    "Active",
  ],
};

const expectedSourceCounts = {
  categories: 56,
  products: 199,
  productCategories: 580,
  productOptions: 361,
  productPrices: 401,
  bedAddons: 183,
  materialAdjustments: 284,
  wardrobeAddons: 52,
  fixedComponents: 38,
  businessRules: 199,
};

const expectedPreparedCounts = {
  ...expectedSourceCounts,
  productOptions: 358,
};

const tableOutputNames = {
  categories: "categories.json",
  products: "products.json",
  productCategories: "product_categories.json",
  productOptions: "product_options.json",
  productOptionValues: "product_option_values.json",
  productPrices: "product_prices.json",
  bedAddons: "bed_addons.json",
  materialPriceAdjustments: "material_price_adjustments.json",
  wardrobeAddons: "wardrobe_addons.json",
  fixedComponents: "fixed_components.json",
};

const priceColumns = {
  base: "Base Price (£)",
  single: "Single (£)",
  small_double: "Small Double (£)",
  double: "Double (£)",
  king_size: "King Size (£)",
  "2_seater": "2 Seater (£)",
  "4_seater": "4 Seater (£)",
  "6_seater": "6 Seater (£)",
};

const sizePriceKeys = new Set([
  "single",
  "small_double",
  "double",
  "king_size",
]);

const validations = [];
const errors = [];
const warnings = [];

function addValidation(id, description, expected, actual, passed, details) {
  validations.push({
    id,
    description,
    expected,
    actual,
    status: passed ? "passed" : "failed",
    ...(details ? { details } : {}),
  });

  if (!passed) {
    errors.push(`${id}: ${description}`);
  }
}

function nullable(value) {
  return value === "" ? null : value;
}

function parseBoolean(value, field, rowId, trueValue = "YES", falseValue = "NO") {
  if (value === trueValue) return true;
  if (value === falseValue) return false;
  throw new Error(
    `${rowId}: ${field} must be ${trueValue} or ${falseValue}; received ${JSON.stringify(value)}`,
  );
}

function parseInteger(value, field, rowId) {
  if (!/^(0|[1-9][0-9]*)$/.test(value)) {
    throw new Error(`${rowId}: ${field} is not a non-negative integer: ${value}`);
  }
  return Number.parseInt(value, 10);
}

function parsePence(value, field, rowId) {
  const match = /^(0|[1-9][0-9]*)(?:\.([0-9]{1,2}))?$/.exec(value);
  if (!match) {
    throw new Error(`${rowId}: ${field} is not an exact GBP amount: ${value}`);
  }

  const pounds = BigInt(match[1]);
  const fractionalPence = BigInt((match[2] ?? "").padEnd(2, "0"));
  const pence = pounds * 100n + fractionalPence;

  if (pence > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`${rowId}: ${field} exceeds JavaScript's safe integer range`);
  }

  return Number(pence);
}

function uuidBytes(uuid) {
  return Buffer.from(uuid.replaceAll("-", ""), "hex");
}

function deterministicUuid(name) {
  const namespace = uuidBytes("6ba7b811-9dad-11d1-80b4-00c04fd430c8");
  const hash = createHash("sha1")
    .update(namespace)
    .update(`baileys-furniture:catalogue-import-v1:${name}`, "utf8")
    .digest()
    .subarray(0, 16);

  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;

  const hex = hash.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function uniqueValues(values) {
  return [...new Set(values)];
}

function duplicates(values) {
  const seen = new Set();
  const duplicateValues = new Set();
  for (const value of values) {
    if (seen.has(value)) duplicateValues.add(value);
    seen.add(value);
  }
  return [...duplicateValues].sort();
}

function sortByCode(rows, field) {
  return [...rows].sort((left, right) => left[field].localeCompare(right[field]));
}

function valueKey(label) {
  return label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function extractDelimitedList(source, label) {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|; )${escapedLabel}: ([^;]+)`).exec(source);
  if (!match) return null;
  return match[1].split("|").map((value) => value.trim()).filter(Boolean);
}

function extractDivanStorageValues(source) {
  const match = /(?:^|; )Storage: (.+?); Mattress:/.exec(source);
  if (!match) return null;

  const clauses = match[1].split(";").map((clause) => clause.trim());
  if (
    clauses.length !== 2 ||
    !clauses[0].startsWith("Single:") ||
    !clauses[1].startsWith("Small Double/Double/King:")
  ) {
    return null;
  }

  return uniqueValues(
    clauses.flatMap((clause) =>
      clause
        .slice(clause.indexOf(":") + 1)
        .split("|")
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  );
}

function arraysEqual(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function indexUnique(rows, field, sourceName) {
  const index = new Map();
  for (const row of rows) {
    const key = row[field];
    if (index.has(key)) {
      throw new Error(`${sourceName} contains duplicate ${field}: ${key}`);
    }
    index.set(key, row);
  }
  return index;
}

function groupBy(rows, field) {
  const groups = new Map();
  for (const row of rows) {
    const key = row[field];
    const values = groups.get(key) ?? [];
    values.push(row);
    groups.set(key, values);
  }
  return groups;
}

async function readCsv(filePath, expectedHeader) {
  const content = await readFile(filePath);
  const rows = parse(content, {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    relax_quotes: false,
    relax_column_count: false,
  });

  const actualHeader = rows.length > 0 ? Object.keys(rows[0]) : [];
  if (!arraysEqual(actualHeader, expectedHeader)) {
    throw new Error(
      `${path.relative(projectRoot, filePath)} headers differ from the expected contract.\n` +
        `Expected: ${expectedHeader.join(" | ")}\n` +
        `Actual: ${actualHeader.join(" | ")}`,
    );
  }

  return { content, rows };
}

function makeOptionValues(option, labels) {
  const keys = labels.map(valueKey);
  if (keys.some((key) => key === "") || duplicates(keys).length > 0) {
    throw new Error(
      `${option["Option Group ID"]}: normalized labels do not produce unique nonblank value keys`,
    );
  }

  return labels.map((label, index) => ({
    id: deterministicUuid(
      `product_option_values:${option["Option Group ID"]}:${keys[index]}`,
    ),
    option_group_id: deterministicUuid(
      `product_options:${option["Option Group ID"]}`,
    ),
    value_key: keys[index],
    label,
    display_order: index + 1,
    is_active: true,
  }));
}

function makeMaterialColourOptionValues(option, materialColours) {
  const keys = materialColours.map(
    ({ materialLabel, colourKey }) => `${valueKey(materialLabel)}_${colourKey}`,
  );
  if (
    keys.some((key) => !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(key)) ||
    duplicates(keys).length > 0
  ) {
    throw new Error(
      `${option["Option Group ID"]}: material/colour mappings do not produce unique valid value keys`,
    );
  }

  return materialColours.map((entry, index) => ({
    id: deterministicUuid(
      `product_option_values:${option["Option Group ID"]}:${keys[index]}`,
    ),
    option_group_id: deterministicUuid(
      `product_options:${option["Option Group ID"]}`,
    ),
    value_key: keys[index],
    label: entry.colourLabel,
    display_order: index + 1,
    is_active: entry.isActive,
  }));
}

function validateUnique(rows, fields, validationId, description) {
  const values = rows.map((row) => fields.map((field) => row[field] ?? "<null>").join("\u001f"));
  const duplicateValues = duplicates(values);
  addValidation(
    validationId,
    description,
    0,
    duplicateValues.length,
    duplicateValues.length === 0,
    duplicateValues.length > 0 ? duplicateValues.slice(0, 20) : undefined,
  );
}

function validateReferences(rows, fields, validIds, validationId, description) {
  const orphaned = [];
  for (const row of rows) {
    for (const field of fields) {
      const value = row[field];
      if (value !== null && !validIds.has(value)) {
        orphaned.push({ id: row.id, field, value });
      }
    }
  }
  addValidation(
    validationId,
    description,
    0,
    orphaned.length,
    orphaned.length === 0,
    orphaned.length > 0 ? orphaned.slice(0, 20) : undefined,
  );
}

function json(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function reportMarkdown(report) {
  const lines = [
    "# Catalogue import v1 dry-run validation",
    "",
    `Result: **${report.result.replaceAll("_", " ")}**`,
    "",
    "This is a local preparation report. The script contains no Supabase client, reads no environment variables, and performs no network or database calls.",
    "",
    "## Candidate prepared row counts",
    "",
    "| Table | Rows |",
    "| --- | ---: |",
    ...Object.entries(report.preparedRowCounts).map(
      ([table, count]) => `| \`${table}\` | ${count} |`,
    ),
    "",
    "## Validation results",
    "",
    "| Status | Check | Expected | Actual |",
    "| --- | --- | --- | --- |",
    ...report.validations.map(
      (validation) =>
        `| ${validation.status === "passed" ? "PASS" : "FAIL"} | ${validation.description.replaceAll("|", "\\|")} | ${JSON.stringify(validation.expected).replaceAll("|", "\\|")} | ${JSON.stringify(validation.actual).replaceAll("|", "\\|")} |`,
    ),
    "",
    "## Option-value normalization",
    "",
    `- Original source option groups: ${report.optionNormalization.sourceGroupCount}`,
    `- Prepared production option groups: ${report.optionNormalization.preparedGroupCount}`,
    `- Original unresolved option groups: ${report.optionNormalization.originalUnresolvedCount}`,
    `- Normalized values: ${report.optionNormalization.normalizedValueCount}`,
    `- Fully normalized option groups: ${report.optionNormalization.normalizedGroupCount}`,
    `- Intentionally value-less \`NONE\` groups: ${report.optionNormalization.noneGroupCount}`,
    `- Final unresolved option groups: ${report.optionNormalization.unresolvedGroups.length}`,
    `- Ambiguous option groups: ${report.optionNormalization.ambiguousGroups.length}`,
    `- Explicitly excluded source groups: ${report.optionNormalization.excludedGroups.length}`,
    "",
  ];

  if (report.optionNormalization.excludedGroups.length > 0) {
    lines.push(
      "### Explicit exclusions",
      "",
      "| Product ID | Option group ID | Action | Reason | Authority |",
      "| --- | --- | --- | --- | --- |",
      ...report.optionNormalization.excludedGroups.map(
        (group) =>
          `| ${group.productId} | ${group.optionGroupId} | ${group.action} | ${group.reason.replaceAll("|", "\\|")} | ${group.authority.replaceAll("|", "\\|")} |`,
      ),
      "",
    );
  }

  if (report.optionNormalization.unresolvedGroups.length > 0) {
    lines.push(
      "| Product ID | Option group ID | Group | Reason |",
      "| --- | --- | --- | --- |",
      ...report.optionNormalization.unresolvedGroups.map(
        (group) =>
          `| ${group.productId} | ${group.optionGroupId} | ${group.groupName} | ${group.reason.replaceAll("|", "\\|")} |`,
      ),
      "",
    );
  }

  lines.push("## Source observations", "");
  if (report.sourceInconsistencies.length === 0) {
    lines.push("No source inconsistencies were found.", "");
  } else {
    lines.push(
      ...report.sourceInconsistencies.map((item) => `- ${item}`),
      "",
    );
  }

  lines.push("## Structural mismatches", "");
  if (report.structuralMismatches.length === 0) {
    lines.push("None.", "");
  } else {
    lines.push(
      ...report.structuralMismatches.map((item) => `- ${item}`),
      "",
    );
  }

  lines.push("## Errors", "");
  if (report.errors.length === 0) {
    lines.push("None.", "");
  } else {
    lines.push(...report.errors.map((error) => `- ${error}`), "");
  }

  lines.push(
    "## Safety confirmation",
    "",
    "- Supabase credentials required: no",
    "- Supabase packages imported: no",
    "- Remote calls performed: no",
    "- Database writes performed: no",
    "- Source CSV writes performed: no",
    "",
  );

  return `${lines.join("\n")}\n`;
}

async function main() {
  const csvInputs = {};
  const sourceFileHashes = {};

  for (const [key, fileName] of Object.entries(sourceFiles)) {
    const filePath = path.join(sourceDirectory, fileName);
    const input = await readCsv(filePath, expectedHeaders[key]);
    csvInputs[key] = input.rows;
    sourceFileHashes[`data/import/v1/${fileName}`] = sha256(input.content);
  }

  const businessRulesInput = await readCsv(
    businessRulesPath,
    expectedHeaders.businessRules,
  );
  csvInputs.businessRules = businessRulesInput.rows;
  sourceFileHashes["data/config/product-business-rules.csv"] = sha256(
    businessRulesInput.content,
  );

  const materialColourValuesInput = await readCsv(
    materialColourValuesPath,
    expectedHeaders.materialColourValues,
  );
  csvInputs.materialColourValues = materialColourValuesInput.rows;
  sourceFileHashes["data/config/material-colour-values.csv"] = sha256(
    materialColourValuesInput.content,
  );

  const optionCorrectionsInput = await readCsv(
    optionCorrectionsPath,
    expectedHeaders.optionCorrections,
  );
  csvInputs.optionCorrections = optionCorrectionsInput.rows;
  sourceFileHashes["data/config/catalogue-option-corrections.csv"] = sha256(
    optionCorrectionsInput.content,
  );

  const [
    readmeContent,
    foundationMigrationSql,
    optionDisplayOrderMigrationSql,
    schemaDocumentation,
  ] = await Promise.all([
    readFile(path.join(sourceDirectory, "README.txt")),
    readFile(foundationMigrationPath, "utf8"),
    readFile(optionDisplayOrderMigrationPath, "utf8"),
    readFile(schemaDocumentationPath),
  ]);
  const migrationSql = `${foundationMigrationSql}\n${optionDisplayOrderMigrationSql}`;
  sourceFileHashes["data/import/v1/README.txt"] = sha256(readmeContent);
  sourceFileHashes[
    "supabase/migrations/202610110001_catalogue_foundation.sql"
  ] = sha256(foundationMigrationSql);
  sourceFileHashes[
    "supabase/migrations/202610110002_allow_none_option_display_order_zero.sql"
  ] = sha256(optionDisplayOrderMigrationSql);
  sourceFileHashes["docs/catalogue-database-schema.md"] = sha256(
    schemaDocumentation,
  );

  for (const [key, expectedCount] of Object.entries(expectedSourceCounts)) {
    addValidation(
      `source-count-${key}`,
      `${key} source row count`,
      expectedCount,
      csvInputs[key].length,
      csvInputs[key].length === expectedCount,
    );
  }

  const manifestExpectedCounts = new Map(
    Object.values(sourceFiles)
      .filter((fileName) => fileName !== sourceFiles.manifest)
      .map((fileName) => [fileName, expectedSourceCounts[
        Object.entries(sourceFiles).find(([, candidate]) => candidate === fileName)[0]
      ]]),
  );
  const manifestMismatches = csvInputs.manifest.filter((row) => {
    const expected = manifestExpectedCounts.get(row.File);
    return expected === undefined || parseInteger(row.Rows, "Rows", row.File) !== expected;
  });
  addValidation(
    "manifest-counts",
    "manifest file names and declared counts match the package contract",
    0,
    manifestMismatches.length,
    manifestMismatches.length === 0 && csvInputs.manifest.length === 9,
  );

  const requiredTables = [
    "categories",
    "products",
    "product_categories",
    "product_options",
    "product_option_values",
    "product_prices",
    "bed_addons",
    "material_price_adjustments",
    "wardrobe_addons",
    "fixed_components",
  ];
  const missingMigrationTables = requiredTables.filter(
    (table) => !migrationSql.includes(`create table public.${table} (`),
  );
  const requiredMigrationFragments = [
    "availability text not null default 'available'",
    "cod_eligible boolean not null",
    "option_group_id uuid not null",
    "price_pence integer not null",
  ];
  const missingMigrationFragments = requiredMigrationFragments.filter(
    (fragment) => !migrationSql.includes(fragment),
  );
  const normalizedOptionDisplayOrderMigration = optionDisplayOrderMigrationSql
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  const requiredOptionDisplayOrderMigrationFragments = [
    "drop constraint product_options_display_order_check",
    "add constraint product_options_display_order_check check ( (option_kind = 'none' and display_order = 0) or (option_kind <> 'none' and display_order > 0) )",
  ];
  const missingOptionDisplayOrderMigrationFragments =
    requiredOptionDisplayOrderMigrationFragments.filter(
      (fragment) => !normalizedOptionDisplayOrderMigration.includes(fragment),
    );
  addValidation(
    "migration-structure",
    "effective migration contract contains all required tables, core columns, and the conditional option display-order rule",
    0,
    missingMigrationTables.length +
      missingMigrationFragments.length +
      missingOptionDisplayOrderMigrationFragments.length,
    missingMigrationTables.length === 0 &&
      missingMigrationFragments.length === 0 &&
      missingOptionDisplayOrderMigrationFragments.length === 0,
    [
      ...missingMigrationTables,
      ...missingMigrationFragments,
      ...missingOptionDisplayOrderMigrationFragments,
    ],
  );

  const categoriesByCode = indexUnique(
    csvInputs.categories,
    "Category ID",
    sourceFiles.categories,
  );
  const productsByCode = indexUnique(
    csvInputs.products,
    "Product ID",
    sourceFiles.products,
  );
  const businessRulesByProductCode = indexUnique(
    csvInputs.businessRules,
    "Product ID",
    "product-business-rules.csv",
  );
  const productOptionsByCode = indexUnique(
    csvInputs.productOptions,
    "Option Group ID",
    sourceFiles.productOptions,
  );
  indexUnique(
    csvInputs.optionCorrections,
    "Option Group ID",
    "catalogue-option-corrections.csv",
  );

  addValidation(
    "material-colour-config-count",
    "authoritative material/colour config row count",
    26,
    csvInputs.materialColourValues.length,
    csvInputs.materialColourValues.length === 26,
  );
  addValidation(
    "option-correction-config-count",
    "explicit option correction row count",
    3,
    csvInputs.optionCorrections.length,
    csvInputs.optionCorrections.length === 3,
  );

  const correctionProblems = [];
  const activeOptionCorrections = [];
  for (const correction of csvInputs.optionCorrections) {
    const option = productOptionsByCode.get(correction["Option Group ID"]);
    let active;
    try {
      active = parseBoolean(
        correction.Active,
        "Active",
        correction["Option Group ID"],
      );
    } catch (error) {
      correctionProblems.push(error.message);
      continue;
    }
    if (
      !option ||
      option["Product ID"] !== correction["Product ID"] ||
      option["Group Name"] !== "Matching Bedroom Furniture"
    ) {
      correctionProblems.push(
        `${correction["Option Group ID"]}: source option identity mismatch`,
      );
    }
    if (correction.Action !== "EXCLUDE_FROM_PRODUCTION_IMPORT") {
      correctionProblems.push(
        `${correction["Option Group ID"]}: unsupported action ${correction.Action}`,
      );
    }
    if (!correction.Reason || !correction["Source / Authority"]) {
      correctionProblems.push(
        `${correction["Option Group ID"]}: correction audit fields must be populated`,
      );
    }
    if (active) activeOptionCorrections.push(correction);
  }
  const expectedExcludedOptionGroupIds = [
    "BF-OG0275",
    "BF-OG0277",
    "BF-OG0279",
  ];
  const actualExcludedOptionGroupIds = activeOptionCorrections
    .map((row) => row["Option Group ID"])
    .sort();
  if (!arraysEqual(actualExcludedOptionGroupIds, expectedExcludedOptionGroupIds)) {
    correctionProblems.push(
      `active exclusions are ${actualExcludedOptionGroupIds.join(", ")}`,
    );
  }
  addValidation(
    "option-correction-contract",
    "Alina inferred add-on exclusions match the supplied authoritative correction set",
    0,
    correctionProblems.length,
    correctionProblems.length === 0,
    correctionProblems,
  );
  const excludedOptionGroupIds = new Set(actualExcludedOptionGroupIds);
  const productionProductOptionRows = csvInputs.productOptions.filter(
    (row) => !excludedOptionGroupIds.has(row["Option Group ID"]),
  );

  const materialColourConfigProblems = [];
  const materialColourPalettes = new Map();
  const paletteGroups = groupBy(csvInputs.materialColourValues, "Material");
  for (const [material, paletteRows] of paletteGroups) {
    const orderedRows = [...paletteRows].sort(
      (left, right) =>
        parseInteger(left["Display Order"], "Display Order", material) -
        parseInteger(right["Display Order"], "Display Order", material),
    );
    const sourceProductIds = uniqueValues(
      orderedRows.map((row) => row["Source Product ID"]),
    );
    const aliases = uniqueValues(
      orderedRows.map((row) => row["Material Aliases"]),
    );
    const sourceAuthorities = uniqueValues(
      orderedRows.map((row) => row["Source / Authority"]),
    );
    if (
      sourceProductIds.length !== 1 ||
      aliases.length !== 1 ||
      sourceAuthorities.length !== 1
    ) {
      materialColourConfigProblems.push(
        `${material}: palette audit metadata is inconsistent`,
      );
      continue;
    }

    const sourceProduct = productsByCode.get(sourceProductIds[0]);
    const authoritativeLabels = sourceProduct
      ? extractDelimitedList(sourceProduct["Raw Variants / Add-ons"], "Colours")
      : null;
    const configuredLabels = orderedRows.map((row) => row["Colour Label"]);
    const configuredKeys = orderedRows.map((row) => row["Colour Value Key"]);
    const configuredOrders = orderedRows.map((row) =>
      parseInteger(row["Display Order"], "Display Order", material),
    );
    if (!sourceProduct || !arraysEqual(configuredLabels, authoritativeLabels ?? [])) {
      materialColourConfigProblems.push(
        `${material}: configured labels do not match ${sourceProductIds[0]} authoritative Colours`,
      );
    }
    if (
      configuredKeys.some(
        (key) => !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(key),
      ) ||
      duplicates(configuredKeys).length > 0 ||
      configuredKeys.some((key, index) => key !== valueKey(configuredLabels[index]))
    ) {
      materialColourConfigProblems.push(
        `${material}: colour keys must be unique normalized label keys`,
      );
    }
    if (
      configuredOrders.some((order, index) => order !== index + 1) ||
      duplicates(configuredOrders).length > 0
    ) {
      materialColourConfigProblems.push(
        `${material}: display orders must be consecutive from 1`,
      );
    }

    const normalizedPalette = orderedRows.map((row) => ({
      colourKey: row["Colour Value Key"],
      colourLabel: row["Colour Label"],
      isActive: parseBoolean(row.Active, "Active", `${material}:${row["Colour Value Key"]}`),
    }));
    const materialNames = [
      material,
      ...aliases[0]
        .split("|")
        .map((alias) => alias.trim())
        .filter(Boolean),
    ];
    for (const materialName of materialNames) {
      if (materialColourPalettes.has(materialName)) {
        materialColourConfigProblems.push(
          `${materialName}: material or alias is defined more than once`,
        );
      } else {
        materialColourPalettes.set(materialName, normalizedPalette);
      }
    }
  }
  addValidation(
    "material-colour-config-contract",
    "material/colour config matches authoritative Baileys product colour lists",
    0,
    materialColourConfigProblems.length,
    materialColourConfigProblems.length === 0,
    materialColourConfigProblems,
  );

  addValidation(
    "unique-product-ids",
    "unique product IDs",
    199,
    productsByCode.size,
    productsByCode.size === 199,
  );
  addValidation(
    "unique-category-ids",
    "unique category IDs",
    56,
    categoriesByCode.size,
    categoriesByCode.size === 56,
  );
  addValidation(
    "business-rule-product-coverage",
    "business rules resolve every product exactly once with no extras",
    199,
    businessRulesByProductCode.size,
    businessRulesByProductCode.size === 199 &&
      [...productsByCode.keys()].every((code) => businessRulesByProductCode.has(code)) &&
      [...businessRulesByProductCode.keys()].every((code) => productsByCode.has(code)),
  );

  const businessIdentityMismatches = csvInputs.businessRules.filter((rule) => {
    const product = productsByCode.get(rule["Product ID"]);
    return (
      !product ||
      rule["Product Name"] !== product["Product Name"] ||
      rule.Category !== product.Category ||
      rule["Subcategory / Collection"] !== product["Subcategory / Collection"]
    );
  });
  addValidation(
    "business-rule-identities",
    "business-rule identity snapshots match products",
    0,
    businessIdentityMismatches.length,
    businessIdentityMismatches.length === 0,
  );

  const categoryParentProblems = [];
  for (const category of csvInputs.categories) {
    const parentCode = category["Parent Category ID"];
    if (parentCode && !categoriesByCode.has(parentCode)) {
      categoryParentProblems.push(`${category["Category ID"]} -> ${parentCode}`);
    }

    const ancestors = new Set([category["Category ID"]]);
    let cursor = parentCode;
    while (cursor) {
      if (ancestors.has(cursor)) {
        categoryParentProblems.push(`${category["Category ID"]}: hierarchy cycle`);
        break;
      }
      ancestors.add(cursor);
      cursor = categoriesByCode.get(cursor)?.["Parent Category ID"] ?? "";
    }
  }
  addValidation(
    "category-hierarchy",
    "category parent references resolve with no cycles",
    0,
    categoryParentProblems.length,
    categoryParentProblems.length === 0,
    categoryParentProblems,
  );

  const preparedCategories = sortByCode(csvInputs.categories, "Category ID").map(
    (row) => ({
      id: deterministicUuid(`categories:${row["Category ID"]}`),
      category_code: row["Category ID"],
      parent_id: row["Parent Category ID"]
        ? deterministicUuid(`categories:${row["Parent Category ID"]}`)
        : null,
      section: row.Section,
      page_level: row["Page Level"],
      label: row.Label,
      slug: row.Slug,
      url_path: row.URL,
      route_status: row["Route Status"],
      launch_indexable: parseBoolean(
        row["Launch Indexable"],
        "Launch Indexable",
        row["Category ID"],
      ),
      include_in_sitemap: parseBoolean(
        row["Include in Sitemap"],
        "Include in Sitemap",
        row["Category ID"],
      ),
      robots_directive: row.Robots,
      product_count: parseInteger(
        row["Product Count"],
        "Product Count",
        row["Category ID"],
      ),
      primary_keyword: row["Primary Keyword"],
      secondary_keywords: row["Secondary Keywords"],
      search_intent: row["Search Intent"],
      seo_title: row["SEO Title"],
      seo_title_length: parseInteger(
        row["Title Len"],
        "Title Len",
        row["Category ID"],
      ),
      meta_description: row["Meta Description"],
      meta_description_length: parseInteger(
        row["Meta Len"],
        "Meta Len",
        row["Category ID"],
      ),
      h1: row.H1,
      intro_copy: row["Intro Copy"],
      below_grid_copy: row["Below-Grid Copy"],
      content_sections: row["Content Sections"],
      internal_links: row["Internal Links"],
      faq: row.FAQ,
      breadcrumb: row.Breadcrumb,
      schema_recommendation: row.Schema,
      canonical_indexation_rule: row["Canonical / Indexation Rule"],
      implementation_notes: row["Implementation Notes"],
      content_status: row["Content Status"],
    }),
  );

  const normalizedPricesByProduct = groupBy(csvInputs.productPrices, "Product ID");
  const preparedProducts = sortByCode(csvInputs.products, "Product ID").map((row) => {
    const rule = businessRulesByProductCode.get(row["Product ID"]);
    if (!rule) throw new Error(`${row["Product ID"]}: missing business rule`);
    if (!["available", "out_of_stock"].includes(rule.Availability)) {
      throw new Error(`${row["Product ID"]}: invalid availability ${rule.Availability}`);
    }

    return {
      id: deterministicUuid(`products:${row["Product ID"]}`),
      product_code: row["Product ID"],
      section: row.Category,
      subcategory_collection: row["Subcategory / Collection"],
      name: row["Product Name"],
      slug: row.Slug,
      canonical_path: row["Canonical Product URL"],
      primary_category_id: deterministicUuid(
        `categories:${row["Primary Category ID"]}`,
      ),
      h1: row.H1,
      primary_keyword: row["Primary Keyword"],
      secondary_keywords: row["Secondary Keywords"],
      seo_title: row["SEO Title"],
      seo_title_length: parseInteger(row["Title Len"], "Title Len", row["Product ID"]),
      meta_description: row["Meta Description"],
      meta_description_length: parseInteger(
        row["Meta Len"],
        "Meta Len",
        row["Product ID"],
      ),
      short_description: row["Short Description"],
      full_description: row["Full Product Description"],
      key_features: row["Key Features"],
      confirmed_specs: row["Confirmed Specs"],
      raw_variants_addons: nullable(row["Raw Variants / Add-ons"]),
      internal_link_targets: row["Internal Link Targets"],
      faq_prompts: row["FAQ Prompts"],
      technical_notes: nullable(row["Technical Notes"]),
      source_url_1: nullable(row["Source URL 1"]),
      source_url_2: nullable(row["Source URL 2"]),
      seo_status: row["SEO Status"],
      content_risk: nullable(row["Content Risk"]),
      pricing_basis: row["Pricing Basis"],
      from_price_pence: parsePence(
        row["From Price (£)"],
        "From Price (£)",
        row["Product ID"],
      ),
      pricing_notes: nullable(row["Pricing Notes"]),
      pricing_source_product_name: row["Pricing Source Product"],
      seo_qa_status: row["SEO QA"],
      import_ready: parseBoolean(row["Import Ready"], "Import Ready", row["Product ID"]),
      availability: rule.Availability,
      cod_eligible: parseBoolean(
        rule["COD Eligible"],
        "COD Eligible",
        row["Product ID"],
        "true",
        "false",
      ),
    };
  });

  const primaryCategoryProblems = csvInputs.products.filter((product) => {
    const category = categoriesByCode.get(product["Primary Category ID"]);
    return !category || category.URL !== product["Primary Category URL"];
  });
  addValidation(
    "product-primary-categories",
    "product primary category references and URL snapshots resolve",
    0,
    primaryCategoryProblems.length,
    primaryCategoryProblems.length === 0,
  );

  validateUnique(
    preparedProducts,
    ["slug"],
    "unique-product-slugs",
    "duplicate product slugs",
  );
  validateUnique(
    preparedProducts,
    ["canonical_path"],
    "unique-canonical-paths",
    "duplicate canonical product paths",
  );
  validateUnique(
    preparedCategories,
    ["url_path"],
    "unique-category-paths",
    "duplicate category paths",
  );
  validateUnique(
    preparedCategories,
    ["slug"],
    "unique-category-slugs",
    "duplicate category slugs",
  );

  const codEligibleCount = preparedProducts.filter((row) => row.cod_eligible).length;
  const advancePaymentCount = preparedProducts.length - codEligibleCount;
  const availableCount = preparedProducts.filter(
    (row) => row.availability === "available",
  ).length;
  addValidation(
    "product-availability-coverage",
    "products with non-null valid availability",
    199,
    availableCount,
    preparedProducts.every((row) =>
      ["available", "out_of_stock"].includes(row.availability),
    ),
  );
  addValidation(
    "product-cod-coverage",
    "products with non-null COD eligibility",
    199,
    preparedProducts.filter((row) => typeof row.cod_eligible === "boolean").length,
    preparedProducts.every((row) => typeof row.cod_eligible === "boolean"),
  );
  addValidation(
    "cod-eligible-count",
    "COD eligible product count",
    136,
    codEligibleCount,
    codEligibleCount === 136,
  );
  addValidation(
    "advance-payment-count",
    "Advance Payment Only product count",
    63,
    advancePaymentCount,
    advancePaymentCount === 63,
  );

  const preparedProductCategories = sortByCode(
    csvInputs.productCategories,
    "Relation ID",
  ).map((row) => {
    const product = productsByCode.get(row["Product ID"]);
    const category = categoriesByCode.get(row["Category ID"]);
    if (
      !product ||
      !category ||
      row.Section !== category.Section ||
      row["Category Label"] !== category.Label ||
      row["Category URL"] !== category.URL
    ) {
      throw new Error(`${row["Relation ID"]}: unresolved or mismatched snapshot reference`);
    }
    return {
      id: deterministicUuid(`product_categories:${row["Relation ID"]}`),
      relation_code: row["Relation ID"],
      product_id: deterministicUuid(`products:${row["Product ID"]}`),
      category_id: deterministicUuid(`categories:${row["Category ID"]}`),
      relation_role: row["Relation Role"],
      show_in_listing: parseBoolean(
        row["Show in Listing"],
        "Show in Listing",
        row["Relation ID"],
      ),
      launch_active: parseBoolean(
        row["Launch Active"],
        "Launch Active",
        row["Relation ID"],
      ),
      notes: nullable(row.Notes),
    };
  });

  addValidation(
    "public-launch-categories",
    "public launch category count",
    52,
    preparedCategories.filter(
      (row) => row.route_status === "ACTIVE" && row.launch_indexable,
    ).length,
    preparedCategories.filter(
      (row) => row.route_status === "ACTIVE" && row.launch_indexable,
    ).length === 52,
  );
  addValidation(
    "future-categories",
    "FUTURE category count",
    4,
    preparedCategories.filter((row) => row.route_status === "FUTURE").length,
    preparedCategories.filter((row) => row.route_status === "FUTURE").length === 4,
  );
  addValidation(
    "public-launch-relationships",
    "public launch product/category relationship count",
    572,
    preparedProductCategories.filter((row) => row.launch_active).length,
    preparedProductCategories.filter((row) => row.launch_active).length === 572,
  );
  addValidation(
    "inactive-relationships",
    "launch-inactive product/category relationship count",
    8,
    preparedProductCategories.filter((row) => !row.launch_active).length,
    preparedProductCategories.filter((row) => !row.launch_active).length === 8,
  );

  const preparedProductOptions = sortByCode(
    productionProductOptionRows,
    "Option Group ID",
  ).map((row) => {
    const product = productsByCode.get(row["Product ID"]);
    if (
      !product ||
      row["Product Name"] !== product["Product Name"] ||
      row.Category !== product.Category ||
      row.Subcategory !== product["Subcategory / Collection"]
    ) {
      throw new Error(`${row["Option Group ID"]}: product snapshot mismatch`);
    }
    return {
      id: deterministicUuid(`product_options:${row["Option Group ID"]}`),
      option_group_code: row["Option Group ID"],
      product_id: deterministicUuid(`products:${row["Product ID"]}`),
      product_model: row["Product Model"],
      option_kind: row["Option Kind"],
      group_name: nullable(row["Group Name"]),
      display_order: parseInteger(
        row["Display Order"],
        "Display Order",
        row["Option Group ID"],
      ),
      creates_separate_url: parseBoolean(
        row["Creates Separate URL"],
        "Creates Separate URL",
        row["Option Group ID"],
      ),
      raw_configuration_source: nullable(row["Raw Configuration Source"]),
      implementation_rule: row["Implementation Rule"],
    };
  });
  const noneOptionRows = preparedProductOptions.filter(
    (row) => row.option_kind === "NONE",
  );
  const noneOptionRowsWithZeroDisplayOrder = noneOptionRows.filter(
    (row) => row.display_order === 0,
  );
  addValidation(
    "none-option-display-order-zero",
    "NONE option groups accepted with display_order 0",
    61,
    noneOptionRowsWithZeroDisplayOrder.length,
    noneOptionRows.length === 61 &&
      noneOptionRowsWithZeroDisplayOrder.length === noneOptionRows.length,
  );

  const preparedProductPrices = sortByCode(csvInputs.productPrices, "Price ID").map(
    (row) => {
      const product = productsByCode.get(row["Product ID"]);
      if (
        !product ||
        row["Product Name"] !== product["Product Name"] ||
        row.Category !== product.Category ||
        row["Pricing Basis"] !== product["Pricing Basis"]
      ) {
        throw new Error(`${row["Price ID"]}: product or pricing snapshot mismatch`);
      }
      return {
        id: deterministicUuid(`product_prices:${row["Price ID"]}`),
        price_code: row["Price ID"],
        product_id: deterministicUuid(`products:${row["Product ID"]}`),
        pricing_basis: row["Pricing Basis"],
        price_key: row["Price Key"],
        price_label: row["Price Label"],
        price_pence: parsePence(row["Price GBP"], "Price GBP", row["Price ID"]),
        from_price_pence: parsePence(
          row["From Price GBP"],
          "From Price GBP",
          row["Price ID"],
        ),
        currency_code: "GBP",
      };
    },
  );

  const priceConsistencyProblems = [];
  for (const product of csvInputs.products) {
    const rows = normalizedPricesByProduct.get(product["Product ID"]) ?? [];
    const normalizedKeys = new Set(rows.map((row) => row["Price Key"]));
    for (const [priceKey, column] of Object.entries(priceColumns)) {
      const wideValue = product[column];
      const normalized = rows.find((row) => row["Price Key"] === priceKey);
      if ((wideValue === "") !== !normalized) {
        priceConsistencyProblems.push(`${product["Product ID"]}:${priceKey}: row presence`);
      } else if (
        normalized &&
        parsePence(wideValue, column, product["Product ID"]) !==
          parsePence(normalized["Price GBP"], "Price GBP", normalized["Price ID"])
      ) {
        priceConsistencyProblems.push(`${product["Product ID"]}:${priceKey}: amount`);
      }
    }

    if (normalizedKeys.size !== rows.length) {
      priceConsistencyProblems.push(`${product["Product ID"]}: duplicate price keys`);
    }

    const fromPrice = parsePence(
      product["From Price (£)"],
      "From Price (£)",
      product["Product ID"],
    );
    const normalizedAmounts = rows.map((row) =>
      parsePence(row["Price GBP"], "Price GBP", row["Price ID"]),
    );
    if (
      normalizedAmounts.length === 0 ||
      Math.min(...normalizedAmounts) !== fromPrice ||
      rows.some(
        (row) =>
          parsePence(row["From Price GBP"], "From Price GBP", row["Price ID"]) !==
          fromPrice,
      )
    ) {
      priceConsistencyProblems.push(`${product["Product ID"]}: from price`);
    }
  }
  addValidation(
    "normalized-product-prices",
    "normalized prices match every populated wide product price and from price",
    0,
    priceConsistencyProblems.length,
    priceConsistencyProblems.length === 0,
    priceConsistencyProblems.slice(0, 20),
  );

  const bfP041 = productsByCode.get("BF-P041");
  const bfP041RawSizes = bfP041
    ? extractDelimitedList(bfP041["Raw Variants / Add-ons"], "Sizes")
    : null;
  const bfP041PriceRows = normalizedPricesByProduct.get("BF-P041") ?? [];
  const bfP041NormalizedSizes = bfP041PriceRows
    .filter((row) => sizePriceKeys.has(row["Price Key"]))
    .map((row) => row["Price Label"]);
  const bfP041KingPrice = bfP041PriceRows.find(
    (row) => row["Price Key"] === "king_size",
  );
  const bfP041PricingPrecedenceValid =
    arraysEqual(bfP041RawSizes ?? [], ["Single", "Small Double", "Double"]) &&
    arraysEqual(bfP041NormalizedSizes, [
      "Single",
      "Small Double",
      "Double",
      "King Size",
    ]) &&
    bfP041?.["King Size (£)"] === "230" &&
    bfP041KingPrice?.["Price Label"] === "King Size" &&
    bfP041KingPrice?.["Price GBP"] === "230";
  addValidation(
    "bf-p041-size-source-precedence",
    "BF-P041 King Size is authorized by matching wide and normalized structured pricing",
    true,
    bfP041PricingPrecedenceValid,
    bfP041PricingPrecedenceValid,
    {
      rawSizes: bfP041RawSizes,
      normalizedSizes: bfP041NormalizedSizes,
      wideKingPriceGbp: bfP041?.["King Size (£)"],
      normalizedKingPriceGbp: bfP041KingPrice?.["Price GBP"],
    },
  );

  const preparedBedAddons = sortByCode(csvInputs.bedAddons, "Add-on Price ID").map(
    (row) => {
      if (
        row["Target Product ID"] &&
        (!productsByCode.has(row["Target Product ID"]) ||
          productsByCode.get(row["Target Product ID"])["Product Name"] !==
            row["Target Product"])
      ) {
        throw new Error(`${row["Add-on Price ID"]}: target product mismatch`);
      }
      if (row["Linked Product ID"] && !productsByCode.has(row["Linked Product ID"])) {
        throw new Error(`${row["Add-on Price ID"]}: linked product does not exist`);
      }
      return {
        id: deterministicUuid(`bed_addons:${row["Add-on Price ID"]}`),
        addon_price_code: row["Add-on Price ID"],
        addon_group: row["Add-on Group"],
        target_product_id: row["Target Product ID"]
          ? deterministicUuid(`products:${row["Target Product ID"]}`)
          : null,
        linked_product_id: row["Linked Product ID"]
          ? deterministicUuid(`products:${row["Linked Product ID"]}`)
          : null,
        option_name: row["Option Name"],
        option_detail: nullable(row["Option Detail"]),
        size: nullable(row.Size),
        price_pence: parsePence(
          row["Price GBP"],
          "Price GBP",
          row["Add-on Price ID"],
        ),
        currency_code: "GBP",
        notes: nullable(row.Notes),
      };
    },
  );

  const preparedMaterialAdjustments = sortByCode(
    csvInputs.materialAdjustments,
    "Material Adjustment ID",
  ).map((row) => {
    const product = productsByCode.get(row["Product ID"]);
    if (!product || product["Product Name"] !== row["Product Name"]) {
      throw new Error(`${row["Material Adjustment ID"]}: product snapshot mismatch`);
    }
    return {
      id: deterministicUuid(
        `material_price_adjustments:${row["Material Adjustment ID"]}`,
      ),
      adjustment_code: row["Material Adjustment ID"],
      product_id: deterministicUuid(`products:${row["Product ID"]}`),
      material: row.Material,
      size: row.Size,
      adjustment_pence: parsePence(
        row["Price Adjustment GBP"],
        "Price Adjustment GBP",
        row["Material Adjustment ID"],
      ),
      currency_code: "GBP",
      notes: row.Notes,
    };
  });

  const preparedWardrobeAddons = sortByCode(
    csvInputs.wardrobeAddons,
    "Wardrobe Add-on ID",
  ).map((row) => {
    const completeSetProduct = productsByCode.get(row["Complete Set Product ID"]);
    const addonProduct = productsByCode.get(row["Add-on Product ID"]);
    if (
      !completeSetProduct ||
      !addonProduct ||
      completeSetProduct["Product Name"] !== row["Complete Set Product"]
    ) {
      throw new Error(`${row["Wardrobe Add-on ID"]}: product reference mismatch`);
    }
    return {
      id: deterministicUuid(`wardrobe_addons:${row["Wardrobe Add-on ID"]}`),
      wardrobe_addon_code: row["Wardrobe Add-on ID"],
      collection: row.Collection,
      complete_set_product_id: deterministicUuid(
        `products:${row["Complete Set Product ID"]}`,
      ),
      addon_product_id: deterministicUuid(`products:${row["Add-on Product ID"]}`),
      addon_item: row["Add-on Item"],
      addon_price_pence: parsePence(
        row["Add-on Price GBP"],
        "Add-on Price GBP",
        row["Wardrobe Add-on ID"],
      ),
      currency_code: "GBP",
      quantity_rule: row["Quantity Rule"],
      finish_rule: row["Finish Rule"],
    };
  });

  const preparedFixedComponents = sortByCode(
    csvInputs.fixedComponents,
    "Fixed Component ID",
  ).map((row) => {
    const product = productsByCode.get(row["Product ID"]);
    if (
      !product ||
      product["Product Name"] !== row["Product Name"] ||
      product.Category !== row.Category
    ) {
      throw new Error(`${row["Fixed Component ID"]}: product snapshot mismatch`);
    }
    return {
      id: deterministicUuid(`fixed_components:${row["Fixed Component ID"]}`),
      fixed_component_code: row["Fixed Component ID"],
      product_id: deterministicUuid(`products:${row["Product ID"]}`),
      component: row.Component,
    };
  });

  const bedAddonsByTarget = groupBy(csvInputs.bedAddons, "Target Product ID");
  const wardrobeAddonsByCompleteSet = groupBy(
    csvInputs.wardrobeAddons,
    "Complete Set Product ID",
  );
  const sharedHeadboardRows = csvInputs.bedAddons.filter(
    (row) => row["Add-on Group"] === "Divan Headboard",
  );
  const sharedHeadboardLabels = uniqueValues(
    sharedHeadboardRows.map(
      (row) => `${row["Option Name"]} — ${row["Option Detail"]}`,
    ),
  );
  const sharedHeadboardCombinationCounts = new Map();
  for (const row of sharedHeadboardRows) {
    const label = `${row["Option Name"]} — ${row["Option Detail"]}`;
    sharedHeadboardCombinationCounts.set(
      label,
      (sharedHeadboardCombinationCounts.get(label) ?? 0) + 1,
    );
  }
  const incompleteHeadboardCombinations = [...sharedHeadboardCombinationCounts].filter(
    ([, count]) => count !== 4,
  );
  addValidation(
    "headboard-structured-values",
    "each structured headboard design/type combination has all four size prices",
    0,
    incompleteHeadboardCombinations.length,
    incompleteHeadboardCombinations.length === 0,
    incompleteHeadboardCombinations,
  );
  const expectedHeadboardCombinations = [
    "Plain|Wooden Strut",
    "Plain|Free Standing",
    "Hampchier|Wooden Strut",
    "Hampchier|Free Standing",
    "Slington|Wooden Strut",
    "Slington|Free Standing",
    "Lopez|Wooden Strut",
    "Lopez|Free Standing",
    "Magestic|Wooden Strut",
    "Magestic|Free Standing",
    "Savoy|Wooden Strut",
    "Savoy|Free Standing",
    "Westminster|Wooden Strut",
    "Westminster|Free Standing",
    "Zara|Wooden Strut",
    "Zara|Free Standing",
    "Lopez Wing|Free Standing",
  ].sort();
  const actualHeadboardCombinations = uniqueValues(
    sharedHeadboardRows.map(
      (row) => `${row["Option Name"]}|${row["Option Detail"]}`,
    ),
  ).sort();
  const lopezWingRows = sharedHeadboardRows.filter(
    (row) => row["Option Name"] === "Lopez Wing",
  );
  const headboardCombinationSetValid =
    sharedHeadboardRows.length === 68 &&
    arraysEqual(actualHeadboardCombinations, expectedHeadboardCombinations) &&
    lopezWingRows.length === 4 &&
    lopezWingRows.every((row) => row["Option Detail"] === "Free Standing") &&
    arraysEqual(
      lopezWingRows.map((row) => row.Size).sort(),
      ["Double", "King Size", "Single", "Small Double"],
    );
  addValidation(
    "headboard-authoritative-combination-set",
    "all 17 headboard combinations match structured pricing and Lopez Wing is Free Standing only",
    true,
    headboardCombinationSetValid,
    headboardCombinationSetValid,
    {
      pricedRows: sharedHeadboardRows.length,
      combinations: actualHeadboardCombinations,
      lopezWingRows: lopezWingRows.map((row) => ({
        type: row["Option Detail"],
        size: row.Size,
      })),
    },
  );

  const preparedProductOptionValues = [];
  const unresolvedGroups = [];
  const ambiguousGroups = [];
  const normalizationConflicts = [];
  const normalizedGroupSources = [];
  let normalizedGroupCount = 0;
  let noneGroupCount = 0;

  const materialLinkedSourceGroups = csvInputs.productOptions.filter(
    (row) => row["Group Name"] === "Material-linked Colour",
  );
  const originalUnresolvedOptionGroupIds = [
    ...materialLinkedSourceGroups.map((row) => row["Option Group ID"]),
    ...actualExcludedOptionGroupIds,
  ].sort();
  addValidation(
    "original-unresolved-option-groups",
    "original unresolved option group count before authoritative corrections",
    26,
    originalUnresolvedOptionGroupIds.length,
    materialLinkedSourceGroups.length === 23 &&
      originalUnresolvedOptionGroupIds.length === 26,
  );
  const sourceOptionsByProduct = groupBy(
    productionProductOptionRows,
    "Product ID",
  );
  const materialAdjustmentsByProduct = groupBy(
    csvInputs.materialAdjustments,
    "Product ID",
  );

  for (const option of sortByCode(
    productionProductOptionRows,
    "Option Group ID",
  )) {
    const groupName = option["Group Name"];
    const source = option["Raw Configuration Source"];
    let labels = null;
    let normalizationSource = null;

    switch (groupName) {
      case "":
        if (option["Option Kind"] !== "NONE") {
          throw new Error(`${option["Option Group ID"]}: blank group is not NONE`);
        }
        noneGroupCount += 1;
        continue;
      case "Size": {
        const priceRows = normalizedPricesByProduct.get(option["Product ID"]) ?? [];
        labels = priceRows
          .filter((row) => sizePriceKeys.has(row["Price Key"]))
          .map((row) => row["Price Label"]);
        normalizationSource = "05_product_prices.csv";
        const rawSizes = extractDelimitedList(source, "Sizes");
        if (rawSizes && !arraysEqual(rawSizes, labels)) {
          normalizationConflicts.push(
            `${option["Option Group ID"]} / ${option["Product ID"]} Size lists ${rawSizes.join(
              ", ",
            )} in Raw Configuration Source but normalized prices list ${labels.join(
              ", ",
            )}; values follow authoritative 05_product_prices.csv.`,
          );
        }
        break;
      }
      case "Colour":
        labels =
          extractDelimitedList(source, "Colours") ??
          extractDelimitedList(source, "Colour");
        normalizationSource = "04_product_options.csv:Raw Configuration Source";
        break;
      case "Corner Side":
        labels = extractDelimitedList(source, "Corner Side");
        normalizationSource = "04_product_options.csv:Raw Configuration Source";
        break;
      case "Material":
        labels = extractDelimitedList(source, "Material");
        normalizationSource = "04_product_options.csv:Raw Configuration Source";
        break;
      case "Material-linked Colour":
        {
          const materialOption = (
            sourceOptionsByProduct.get(option["Product ID"]) ?? []
          ).find((row) => row["Group Name"] === "Material");
          const materialLabels = materialOption
            ? extractDelimitedList(
                materialOption["Raw Configuration Source"],
                "Material",
              )
            : null;
          const materialColours = [];
          if (materialLabels) {
            const adjustmentMaterials = uniqueValues(
              (materialAdjustmentsByProduct.get(option["Product ID"]) ?? []).map(
                (row) => row.Material,
              ),
            );
            if (
              !arraysEqual(
                [...materialLabels].sort(),
                [...adjustmentMaterials].sort(),
              )
            ) {
              ambiguousGroups.push({
                productId: option["Product ID"],
                optionGroupId: option["Option Group ID"],
                groupName,
                reason:
                  "Material option values do not match structured material-adjustment materials.",
                optionMaterials: materialLabels,
                adjustmentMaterials,
              });
              continue;
            }
            for (const materialLabel of materialLabels) {
              const palette = materialColourPalettes.get(materialLabel);
              if (!palette) {
                unresolvedGroups.push({
                  productId: option["Product ID"],
                  optionGroupId: option["Option Group ID"],
                  groupName,
                  reason: `No authoritative colour palette is configured for material ${materialLabel}.`,
                });
                break;
              }
              materialColours.push(
                ...palette.map((colour) => ({
                  materialLabel,
                  ...colour,
                })),
              );
            }
          } else {
            unresolvedGroups.push({
              productId: option["Product ID"],
              optionGroupId: option["Option Group ID"],
              groupName,
              reason: "No authoritative Material option group is available for this product.",
            });
          }
          if (
            unresolvedGroups.some(
              (group) => group.optionGroupId === option["Option Group ID"],
            )
          ) {
            continue;
          }
          preparedProductOptionValues.push(
            ...makeMaterialColourOptionValues(option, materialColours),
          );
          normalizedGroupSources.push({
            productId: option["Product ID"],
            optionGroupId: option["Option Group ID"],
            groupName,
            source:
              "data/config/material-colour-values.csv joined to the product Material option",
            materials: materialLabels,
            valueCount: materialColours.length,
          });
          normalizedGroupCount += 1;
        }
        continue;
      case "Headboard":
        labels = sharedHeadboardLabels;
        normalizationSource = "06_bed_addons.csv:Divan Headboard design/type combinations";
        break;
      case "Divan Storage":
        labels = extractDivanStorageValues(source);
        normalizationSource = "04_product_options.csv:structured size/storage clauses";
        break;
      case "Mattress":
        labels = extractDelimitedList(source, "Mattress");
        normalizationSource = "04_product_options.csv:Raw Configuration Source";
        break;
      case "Bunk Mattress Package":
        labels = uniqueValues(
          (bedAddonsByTarget.get(option["Product ID"]) ?? [])
            .filter((row) => row["Add-on Group"] === "Bunk Mattress Package")
            .map((row) => row["Option Name"]),
        );
        normalizationSource = "06_bed_addons.csv:Bunk Mattress Package target rows";
        break;
      case "Storage":
        labels = extractDelimitedList(source, "Storage");
        normalizationSource = "04_product_options.csv:Raw Configuration Source";
        break;
      case "Chair Count":
        labels = extractDelimitedList(source, "Chair Count");
        normalizationSource = "04_product_options.csv:Raw Configuration Source";
        break;
      case "Chair Colour":
        labels = extractDelimitedList(source, "Chair Colours");
        normalizationSource = "04_product_options.csv:Raw Configuration Source";
        break;
      case "Matching Bedroom Furniture":
        labels = uniqueValues(
          (wardrobeAddonsByCompleteSet.get(option["Product ID"]) ?? []).map(
            (row) => row["Add-on Item"],
          ),
        );
        normalizationSource = "08_wardrobe_addons.csv:complete-set target rows";
        if (labels.length === 0) {
          unresolvedGroups.push({
            productId: option["Product ID"],
            optionGroupId: option["Option Group ID"],
            groupName,
            reason:
              "No wardrobe add-on rows target this product and Raw Configuration Source contains no add-on values.",
          });
          continue;
        }
        break;
      default:
        unresolvedGroups.push({
          productId: option["Product ID"],
          optionGroupId: option["Option Group ID"],
          groupName,
          reason: "No reviewed deterministic normalization rule exists for this group.",
        });
        continue;
    }

    if (!labels || labels.length === 0) {
      unresolvedGroups.push({
        productId: option["Product ID"],
        optionGroupId: option["Option Group ID"],
        groupName,
        reason: "The authoritative normalization source produced no values.",
      });
      continue;
    }

    preparedProductOptionValues.push(...makeOptionValues(option, labels));
    normalizedGroupSources.push({
      productId: option["Product ID"],
      optionGroupId: option["Option Group ID"],
      groupName,
      source: normalizationSource,
      valueCount: labels.length,
    });
    normalizedGroupCount += 1;
  }

  const optionValuesForOutput = preparedProductOptionValues;
  const normalizedMaterialLinkedGroups = normalizedGroupSources.filter(
    (group) => group.groupName === "Material-linked Colour",
  );
  addValidation(
    "material-linked-colour-groups",
    "all material-linked colour groups use authoritative normalized palettes",
    23,
    normalizedMaterialLinkedGroups.length,
    normalizedMaterialLinkedGroups.length === 23,
    normalizedMaterialLinkedGroups,
  );

  addValidation(
    "option-group-accounting",
    "every production option group is normalized, intentionally NONE, unresolved, or ambiguous",
    productionProductOptionRows.length,
    normalizedGroupCount +
      noneGroupCount +
      unresolvedGroups.length +
      ambiguousGroups.length,
    normalizedGroupCount +
      noneGroupCount +
      unresolvedGroups.length +
      ambiguousGroups.length ===
      productionProductOptionRows.length,
  );
  addValidation(
    "option-correction-accounting",
    "source option groups equal prepared, excluded, and unresolved groups",
    csvInputs.productOptions.length,
    productionProductOptionRows.length + activeOptionCorrections.length,
    productionProductOptionRows.length + activeOptionCorrections.length ===
      csvInputs.productOptions.length,
  );
  addValidation(
    "unresolved-option-groups",
    "unresolved production option groups",
    0,
    unresolvedGroups.length,
    unresolvedGroups.length === 0,
    unresolvedGroups,
  );
  addValidation(
    "ambiguous-option-groups",
    "ambiguous production option groups",
    0,
    ambiguousGroups.length,
    ambiguousGroups.length === 0,
    ambiguousGroups,
  );
  validateUnique(
    optionValuesForOutput,
    ["option_group_id", "value_key"],
    "unique-option-value-keys",
    "duplicate option value keys within a group",
  );
  validateUnique(
    optionValuesForOutput,
    ["option_group_id", "display_order"],
    "unique-option-value-order",
    "duplicate option value display orders within a group",
  );

  const allMoneyValues = [
    ...preparedProducts.map((row) => row.from_price_pence),
    ...preparedProductPrices.flatMap((row) => [row.price_pence, row.from_price_pence]),
    ...preparedBedAddons.map((row) => row.price_pence),
    ...preparedMaterialAdjustments.map((row) => row.adjustment_pence),
    ...preparedWardrobeAddons.map((row) => row.addon_price_pence),
  ];
  addValidation(
    "whole-integer-pence",
    "all monetary values convert to whole integer pence",
    0,
    allMoneyValues.filter((value) => !Number.isSafeInteger(value)).length,
    allMoneyValues.every(Number.isSafeInteger),
  );
  addValidation(
    "non-negative-money",
    "negative monetary values",
    0,
    allMoneyValues.filter((value) => value < 0).length,
    allMoneyValues.every((value) => value >= 0),
  );

  const prepared = {
    categories: preparedCategories,
    products: preparedProducts,
    productCategories: preparedProductCategories,
    productOptions: preparedProductOptions,
    productOptionValues: optionValuesForOutput,
    productPrices: preparedProductPrices,
    bedAddons: preparedBedAddons,
    materialPriceAdjustments: preparedMaterialAdjustments,
    wardrobeAddons: preparedWardrobeAddons,
    fixedComponents: preparedFixedComponents,
  };

  validateUnique(
    preparedProductCategories,
    ["product_id", "category_id", "relation_role"],
    "unique-product-category-roles",
    "duplicate product/category/role relationships",
  );
  validateUnique(
    preparedProductOptions.filter((row) => row.group_name !== null),
    ["product_id", "group_name"],
    "unique-product-option-groups",
    "duplicate named option groups within a product",
  );
  validateUnique(
    preparedProductPrices,
    ["product_id", "price_key"],
    "unique-product-price-keys",
    "duplicate normalized price keys within a product",
  );
  validateUnique(
    preparedMaterialAdjustments,
    ["product_id", "material", "size"],
    "unique-material-adjustments",
    "duplicate product/material/size adjustments",
  );
  validateUnique(
    preparedWardrobeAddons,
    ["complete_set_product_id", "addon_product_id"],
    "unique-wardrobe-addon-products",
    "duplicate complete-set/add-on product pairs",
  );
  validateUnique(
    preparedFixedComponents,
    ["product_id", "component"],
    "unique-fixed-components",
    "duplicate fixed components within a product",
  );

  const schemaConstraintProblems = [];
  const recordConstraint = (passed, message) => {
    if (!passed) schemaConstraintProblems.push(message);
  };
  const categorySections = new Set([
    "Beds",
    "Mattresses",
    "Wardrobes",
    "Sofas",
    "Sofa Beds",
    "Dining Tables",
    "Occasional Furniture",
  ]);
  const pageLevels = new Set([
    "Main Category",
    "Subcategory",
    "Type Subcategory",
    "Size Landing Page",
    "Type Landing Page",
    "Collection Page",
    "Filter / Future Landing",
  ]);
  for (const row of preparedCategories) {
    recordConstraint(/^BF-C[0-9]{3}$/.test(row.category_code), `${row.category_code}: code`);
    recordConstraint(categorySections.has(row.section), `${row.category_code}: section`);
    recordConstraint(pageLevels.has(row.page_level), `${row.category_code}: page_level`);
    recordConstraint(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug), `${row.category_code}: slug`);
    recordConstraint(
      /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)+$/.test(row.url_path),
      `${row.category_code}: url_path`,
    );
    recordConstraint(["ACTIVE", "FUTURE"].includes(row.route_status), `${row.category_code}: route_status`);
    recordConstraint(
      ["index,follow", "noindex,follow"].includes(row.robots_directive),
      `${row.category_code}: robots_directive`,
    );
    recordConstraint(!row.include_in_sitemap || row.launch_indexable, `${row.category_code}: sitemap/indexable`);
    recordConstraint(!row.launch_indexable || row.route_status === "ACTIVE", `${row.category_code}: indexable/active`);
    recordConstraint(
      (row.launch_indexable && row.robots_directive === "index,follow") ||
        (!row.launch_indexable && row.robots_directive === "noindex,follow"),
      `${row.category_code}: robots/indexable`,
    );
  }

  const pricingBases = new Set(["Base price", "Size-based", "Set-size based"]);
  for (const row of preparedProducts) {
    recordConstraint(/^BF-P[0-9]{3}$/.test(row.product_code), `${row.product_code}: code`);
    recordConstraint(categorySections.has(row.section), `${row.product_code}: section`);
    recordConstraint(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug), `${row.product_code}: slug`);
    recordConstraint(row.canonical_path === `/products/${row.slug}/`, `${row.product_code}: canonical_path`);
    recordConstraint(pricingBases.has(row.pricing_basis), `${row.product_code}: pricing_basis`);
    recordConstraint(["available", "out_of_stock"].includes(row.availability), `${row.product_code}: availability`);
  }

  const relationshipRoles = new Set([
    "PRIMARY_CATEGORY",
    "SECTION",
    "SIZE_COLLECTION",
    "TYPE_COLLECTION",
    "FUTURE_TYPE_COLLECTION",
  ]);
  for (const row of preparedProductCategories) {
    recordConstraint(/^BF-PC[0-9]{4}$/.test(row.relation_code), `${row.relation_code}: code`);
    recordConstraint(relationshipRoles.has(row.relation_role), `${row.relation_code}: role`);
  }

  const productModels = new Set([
    "Simple product",
    "Variants only",
    "Add-ons only",
    "Variants + Add-ons",
  ]);
  const optionKinds = new Set(["VARIANT", "ADDON", "NONE"]);
  for (const row of preparedProductOptions) {
    recordConstraint(/^BF-OG[0-9]{4}$/.test(row.option_group_code), `${row.option_group_code}: code`);
    recordConstraint(productModels.has(row.product_model), `${row.option_group_code}: model`);
    recordConstraint(optionKinds.has(row.option_kind), `${row.option_group_code}: kind`);
    recordConstraint(
      (row.option_kind === "NONE" && row.group_name === null) ||
        (["VARIANT", "ADDON"].includes(row.option_kind) && row.group_name !== null),
      `${row.option_group_code}: kind/group`,
    );
    recordConstraint(
      (row.option_kind === "NONE" && row.display_order === 0) ||
        (row.option_kind !== "NONE" && row.display_order > 0),
      `${row.option_group_code}: display_order`,
    );
    recordConstraint(!row.creates_separate_url, `${row.option_group_code}: creates_separate_url`);
  }

  for (const row of optionValuesForOutput) {
    recordConstraint(/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(row.value_key), `${row.id}: value_key`);
    recordConstraint(row.label.trim().length > 0, `${row.id}: label`);
    recordConstraint(row.display_order > 0, `${row.id}: display_order`);
  }

  const allowedPriceKeys = new Set(Object.keys(priceColumns));
  for (const row of preparedProductPrices) {
    recordConstraint(/^BF-PR[0-9]{4}$/.test(row.price_code), `${row.price_code}: code`);
    recordConstraint(pricingBases.has(row.pricing_basis), `${row.price_code}: pricing_basis`);
    recordConstraint(allowedPriceKeys.has(row.price_key), `${row.price_code}: price_key`);
    recordConstraint(row.from_price_pence <= row.price_pence, `${row.price_code}: from/price`);
    recordConstraint(row.currency_code === "GBP", `${row.price_code}: currency`);
  }

  const bedAddonGroups = new Set([
    "Standard Mattress Add-on",
    "Divan Storage Upgrade",
    "Divan Headboard",
    "Bunk Mattress Package",
    "Luxury Ottoman Storage",
  ]);
  const bedSizes = new Set(["Single", "Small Double", "Double", "King Size"]);
  for (const row of preparedBedAddons) {
    recordConstraint(/^BF-BA[0-9]{4}$/.test(row.addon_price_code), `${row.addon_price_code}: code`);
    recordConstraint(bedAddonGroups.has(row.addon_group), `${row.addon_price_code}: group`);
    recordConstraint(row.size === null || bedSizes.has(row.size), `${row.addon_price_code}: size`);
    recordConstraint(
      row.target_product_id === null ||
        row.linked_product_id === null ||
        row.target_product_id !== row.linked_product_id,
      `${row.addon_price_code}: product roles`,
    );
    recordConstraint(row.currency_code === "GBP", `${row.addon_price_code}: currency`);
  }

  const materials = new Set([
    "Crush Velvet",
    "Plush Velvet",
    "Linen Fabric",
    "Linen",
    "Suede",
  ]);
  for (const row of preparedMaterialAdjustments) {
    recordConstraint(/^BF-MA[0-9]{4}$/.test(row.adjustment_code), `${row.adjustment_code}: code`);
    recordConstraint(materials.has(row.material), `${row.adjustment_code}: material`);
    recordConstraint(bedSizes.has(row.size), `${row.adjustment_code}: size`);
    recordConstraint(row.currency_code === "GBP", `${row.adjustment_code}: currency`);
  }

  for (const row of preparedWardrobeAddons) {
    recordConstraint(/^BF-WA[0-9]{4}$/.test(row.wardrobe_addon_code), `${row.wardrobe_addon_code}: code`);
    recordConstraint(
      row.complete_set_product_id !== row.addon_product_id,
      `${row.wardrobe_addon_code}: product roles`,
    );
    recordConstraint(row.currency_code === "GBP", `${row.wardrobe_addon_code}: currency`);
  }

  for (const row of preparedFixedComponents) {
    recordConstraint(/^BF-FC[0-9]{4}$/.test(row.fixed_component_code), `${row.fixed_component_code}: code`);
  }

  addValidation(
    "migration-check-constraints",
    "prepared rows satisfy migration CHECK constraints",
    0,
    schemaConstraintProblems.length,
    schemaConstraintProblems.length === 0,
    schemaConstraintProblems,
  );

  for (const key of Object.keys(expectedSourceCounts)) {
    if (key === "businessRules") continue;
    const preparedKey = key === "materialAdjustments" ? "materialPriceAdjustments" : key;
    const expectedPreparedCount = expectedPreparedCounts[key];
    addValidation(
      `prepared-count-${preparedKey}`,
      `${preparedKey} prepared row count matches the corrected production contract`,
      expectedPreparedCount,
      prepared[preparedKey].length,
      prepared[preparedKey].length === expectedPreparedCount,
    );
  }

  const productIds = new Set(preparedProducts.map((row) => row.id));
  const categoryIds = new Set(preparedCategories.map((row) => row.id));
  const optionGroupIds = new Set(preparedProductOptions.map((row) => row.id));
  validateReferences(
    preparedCategories,
    ["parent_id"],
    categoryIds,
    "category-parent-foreign-keys",
    "orphaned prepared category parent references",
  );
  validateReferences(
    preparedProducts,
    ["primary_category_id"],
    categoryIds,
    "product-category-foreign-keys",
    "orphaned prepared product primary-category references",
  );
  validateReferences(
    preparedProductCategories,
    ["product_id"],
    productIds,
    "relationship-product-foreign-keys",
    "orphaned prepared relationship product references",
  );
  validateReferences(
    preparedProductCategories,
    ["category_id"],
    categoryIds,
    "relationship-category-foreign-keys",
    "orphaned prepared relationship category references",
  );
  validateReferences(
    preparedProductOptions,
    ["product_id"],
    productIds,
    "option-product-foreign-keys",
    "orphaned prepared option product references",
  );
  validateReferences(
    optionValuesForOutput,
    ["option_group_id"],
    optionGroupIds,
    "option-value-group-foreign-keys",
    "orphaned prepared option-value group references",
  );
  validateReferences(
    preparedProductPrices,
    ["product_id"],
    productIds,
    "price-product-foreign-keys",
    "orphaned prepared price product references",
  );
  validateReferences(
    preparedBedAddons,
    ["target_product_id", "linked_product_id"],
    productIds,
    "bed-addon-product-foreign-keys",
    "orphaned prepared bed-add-on product references",
  );
  validateReferences(
    preparedMaterialAdjustments,
    ["product_id"],
    productIds,
    "material-product-foreign-keys",
    "orphaned prepared material-adjustment product references",
  );
  validateReferences(
    preparedWardrobeAddons,
    ["complete_set_product_id", "addon_product_id"],
    productIds,
    "wardrobe-product-foreign-keys",
    "orphaned prepared wardrobe-add-on product references",
  );
  validateReferences(
    preparedFixedComponents,
    ["product_id"],
    productIds,
    "fixed-component-product-foreign-keys",
    "orphaned prepared fixed-component product references",
  );

  const genericBedAddonRows = preparedBedAddons.filter(
    (row) => row.target_product_id === null && row.linked_product_id === null,
  ).length;
  addValidation(
    "generic-bed-addons-preserved",
    "shared generic bed add-on rows remain untargeted",
    75,
    genericBedAddonRows,
    genericBedAddonRows === 75,
  );

  const allPreparedRows = Object.values(prepared).flat();
  addValidation(
    "prepared-primary-keys",
    "prepared rows have unique deterministic UUID primary keys",
    allPreparedRows.length,
    new Set(allPreparedRows.map((row) => row.id)).size,
    allPreparedRows.length === new Set(allPreparedRows.map((row) => row.id)).size,
  );

  const sourceInconsistencies = [...normalizationConflicts];
  warnings.push(...sourceInconsistencies);

  const invalidDisplayOrderOptions = preparedProductOptions
    .filter(
      (row) =>
        !(
          (row.option_kind === "NONE" && row.display_order === 0) ||
          (row.option_kind !== "NONE" && row.display_order > 0)
        ),
    )
    .map((row) => row.option_group_code);
  const structuralMismatches = [];
  if (invalidDisplayOrderOptions.length > 0) {
    structuralMismatches.push(
      `${invalidDisplayOrderOptions.length} product_options rows violate the effective conditional display-order constraint (${invalidDisplayOrderOptions.join(
        ", ",
      )}).`,
    );
  }

  const preparedRowCounts = Object.fromEntries(
    Object.entries(prepared).map(([key, rows]) => [
      key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`),
      rows.length,
    ]),
  );

  const report = {
    version: "catalogue-import-v1",
    mode: "local-dry-run",
    result:
      structuralMismatches.length > 0
        ? "failed_structural_mismatch"
        : errors.length === 0
          ? "passed_with_warnings"
          : "failed",
    safety: {
      requiresSupabaseCredentials: false,
      importsSupabasePackages: false,
      performsNetworkCalls: false,
      performsDatabaseWrites: false,
      modifiesSourceCsvFiles: false,
    },
    sourceFileHashes,
    sourceRowCounts: Object.fromEntries(
      [
        ...Object.keys(expectedSourceCounts),
        "materialColourValues",
        "optionCorrections",
      ].map((key) => [key, csvInputs[key].length]),
    ),
    preparedRowCounts,
    optionNormalization: {
      sourceGroupCount: csvInputs.productOptions.length,
      preparedGroupCount: preparedProductOptions.length,
      originalUnresolvedCount: originalUnresolvedOptionGroupIds.length,
      normalizedValueCount: optionValuesForOutput.length,
      normalizedGroupCount,
      noneGroupCount,
      normalizedGroupSources,
      unresolvedGroups,
      ambiguousGroups,
      excludedGroups: activeOptionCorrections.map((correction) => ({
        optionGroupId: correction["Option Group ID"],
        productId: correction["Product ID"],
        action: correction.Action,
        reason: correction.Reason,
        authority: correction["Source / Authority"],
      })),
    },
    validations,
    validationSummary: {
      passed: validations.filter((validation) => validation.status === "passed").length,
      failed: validations.filter((validation) => validation.status === "failed").length,
    },
    sourceInconsistencies,
    structuralMismatches,
    warnings,
    errors,
  };

  await mkdir(outputDirectory, { recursive: true });
  if (errors.length === 0) {
    for (const [key, rows] of Object.entries(prepared)) {
      await writeFile(path.join(outputDirectory, tableOutputNames[key]), json(rows), "utf8");
    }
  } else {
    for (const fileName of Object.values(tableOutputNames)) {
      try {
        await unlink(path.join(outputDirectory, fileName));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  }
  await writeFile(
    path.join(outputDirectory, "validation-report.json"),
    json(report),
    "utf8",
  );
  await writeFile(
    path.join(outputDirectory, "validation-report.md"),
    reportMarkdown(report),
    "utf8",
  );

  process.stdout.write(
    [
      `Catalogue dry run: ${report.result}`,
      `Candidate rows validated: ${Object.values(preparedRowCounts).reduce((sum, count) => sum + count, 0)} across 10 tables.`,
      `Product option groups: ${csvInputs.productOptions.length} source, ${preparedProductOptions.length} prepared, ${activeOptionCorrections.length} explicitly excluded.`,
      `Normalized product option values: ${optionValuesForOutput.length}.`,
      `Validations: ${report.validationSummary.passed} passed, ${report.validationSummary.failed} failed.`,
      `Unresolved option groups: ${unresolvedGroups.length} (reported, not guessed).`,
      `Ambiguous option groups: ${ambiguousGroups.length}.`,
      `Artifacts: ${path.relative(projectRoot, outputDirectory)}`,
      "No Supabase connection or database write was performed.",
      "",
    ].join("\n"),
  );

  if (errors.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  process.stderr.write(`Catalogue dry run failed: ${error.stack ?? error.message}\n`);
  process.exitCode = 1;
});
