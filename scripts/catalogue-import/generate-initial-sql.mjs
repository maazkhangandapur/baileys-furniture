import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "../..");
const artifactDirectory = path.join(
  projectRoot,
  "data/generated/catalogue-import-v1",
);
const importDirectory = path.join(projectRoot, "supabase/imports");
const importSqlPath = path.join(
  importDirectory,
  "202610110001_initial_catalogue_import.sql",
);
const verificationSqlPath = path.join(
  importDirectory,
  "202610110001_verify_initial_catalogue.sql",
);
const validationReportPath = path.join(
  artifactDirectory,
  "validation-report.json",
);

const tableDefinitions = [
  {
    name: "categories",
    file: "categories.json",
    expectedCount: 56,
    columns: [
      "id",
      "category_code",
      "parent_id",
      "section",
      "page_level",
      "label",
      "slug",
      "url_path",
      "route_status",
      "launch_indexable",
      "include_in_sitemap",
      "robots_directive",
      "product_count",
      "primary_keyword",
      "secondary_keywords",
      "search_intent",
      "seo_title",
      "seo_title_length",
      "meta_description",
      "meta_description_length",
      "h1",
      "intro_copy",
      "below_grid_copy",
      "content_sections",
      "internal_links",
      "faq",
      "breadcrumb",
      "schema_recommendation",
      "canonical_indexation_rule",
      "implementation_notes",
      "content_status",
    ],
    sortFields: ["category_code"],
    uniqueFields: [["id"], ["category_code"], ["slug"], ["url_path"]],
    identityFields: ["category_code"],
  },
  {
    name: "products",
    file: "products.json",
    expectedCount: 199,
    columns: [
      "id",
      "product_code",
      "section",
      "subcategory_collection",
      "name",
      "slug",
      "canonical_path",
      "primary_category_id",
      "h1",
      "primary_keyword",
      "secondary_keywords",
      "seo_title",
      "seo_title_length",
      "meta_description",
      "meta_description_length",
      "short_description",
      "full_description",
      "key_features",
      "confirmed_specs",
      "raw_variants_addons",
      "internal_link_targets",
      "faq_prompts",
      "technical_notes",
      "source_url_1",
      "source_url_2",
      "seo_status",
      "content_risk",
      "pricing_basis",
      "from_price_pence",
      "pricing_notes",
      "pricing_source_product_name",
      "seo_qa_status",
      "import_ready",
      "availability",
      "cod_eligible",
    ],
    sortFields: ["product_code"],
    uniqueFields: [["id"], ["product_code"], ["slug"], ["canonical_path"]],
    identityFields: ["product_code"],
  },
  {
    name: "product_options",
    file: "product_options.json",
    expectedCount: 358,
    columns: [
      "id",
      "option_group_code",
      "product_id",
      "product_model",
      "option_kind",
      "group_name",
      "display_order",
      "creates_separate_url",
      "raw_configuration_source",
      "implementation_rule",
    ],
    sortFields: ["option_group_code"],
    uniqueFields: [["id"], ["option_group_code"], ["product_id", "group_name"]],
    identityFields: ["option_group_code"],
  },
  {
    name: "product_option_values",
    file: "product_option_values.json",
    expectedCount: 1804,
    columns: [
      "id",
      "option_group_id",
      "value_key",
      "label",
      "display_order",
      "is_active",
    ],
    sortFields: ["option_group_id", "display_order", "value_key"],
    uniqueFields: [
      ["id"],
      ["option_group_id", "value_key"],
      ["option_group_id", "display_order"],
    ],
    identityFields: ["option_group_id", "value_key"],
  },
  {
    name: "product_prices",
    file: "product_prices.json",
    expectedCount: 401,
    columns: [
      "id",
      "price_code",
      "product_id",
      "pricing_basis",
      "price_key",
      "price_label",
      "price_pence",
      "from_price_pence",
      "currency_code",
    ],
    sortFields: ["price_code"],
    uniqueFields: [["id"], ["price_code"], ["product_id", "price_key"]],
    identityFields: ["price_code"],
  },
  {
    name: "bed_addons",
    file: "bed_addons.json",
    expectedCount: 183,
    columns: [
      "id",
      "addon_price_code",
      "addon_group",
      "target_product_id",
      "linked_product_id",
      "option_name",
      "option_detail",
      "size",
      "price_pence",
      "currency_code",
      "notes",
    ],
    sortFields: ["addon_price_code"],
    uniqueFields: [["id"], ["addon_price_code"]],
    identityFields: ["addon_price_code"],
  },
  {
    name: "material_price_adjustments",
    file: "material_price_adjustments.json",
    expectedCount: 284,
    columns: [
      "id",
      "adjustment_code",
      "product_id",
      "material",
      "size",
      "adjustment_pence",
      "currency_code",
      "notes",
    ],
    sortFields: ["adjustment_code"],
    uniqueFields: [
      ["id"],
      ["adjustment_code"],
      ["product_id", "material", "size"],
    ],
    identityFields: ["adjustment_code"],
  },
  {
    name: "wardrobe_addons",
    file: "wardrobe_addons.json",
    expectedCount: 52,
    columns: [
      "id",
      "wardrobe_addon_code",
      "collection",
      "complete_set_product_id",
      "addon_product_id",
      "addon_item",
      "addon_price_pence",
      "currency_code",
      "quantity_rule",
      "finish_rule",
    ],
    sortFields: ["wardrobe_addon_code"],
    uniqueFields: [
      ["id"],
      ["wardrobe_addon_code"],
      ["complete_set_product_id", "addon_product_id"],
    ],
    identityFields: ["wardrobe_addon_code"],
  },
  {
    name: "fixed_components",
    file: "fixed_components.json",
    expectedCount: 38,
    columns: ["id", "fixed_component_code", "product_id", "component"],
    sortFields: ["fixed_component_code"],
    uniqueFields: [
      ["id"],
      ["fixed_component_code"],
      ["product_id", "component"],
    ],
    identityFields: ["fixed_component_code"],
  },
  {
    name: "product_categories",
    file: "product_categories.json",
    expectedCount: 580,
    columns: [
      "id",
      "relation_code",
      "product_id",
      "category_id",
      "relation_role",
      "show_in_listing",
      "launch_active",
      "notes",
    ],
    sortFields: ["relation_code"],
    uniqueFields: [
      ["id"],
      ["relation_code"],
      ["product_id", "category_id", "relation_role"],
    ],
    identityFields: ["relation_code"],
  },
];

const expectedExcludedOptionGroups = ["BF-OG0275", "BF-OG0277", "BF-OG0279"];

function compareRows(fields) {
  return (left, right) => {
    for (const field of fields) {
      const result = String(left[field] ?? "").localeCompare(
        String(right[field] ?? ""),
        "en",
      );
      if (result !== 0) return result;
    }
    return 0;
  };
}

function sqlValue(value) {
  if (value === null) return "NULL";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new Error(`Unsafe or non-integer SQL number: ${value}`);
    }
    return String(value);
  }
  if (typeof value !== "string") {
    throw new Error(`Unsupported SQL value type: ${typeof value}`);
  }
  return `E'${value
    .replaceAll("\\", "\\\\")
    .replaceAll("'", "''")
    .replaceAll("\r", "\\r")
    .replaceAll("\n", "\\n")
    .replaceAll("\t", "\\t")}'`;
}

function hash(content) {
  return createHash("sha256").update(content).digest("hex");
}

function keyFor(row, fields) {
  return fields.map((field) => JSON.stringify(row[field])).join("\u001f");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function validateUnique(rows, fields, tableName) {
  const keys = rows.map((row) => keyFor(row, fields));
  assert(
    new Set(keys).size === keys.length,
    `${tableName}: duplicate key (${fields.join(", ")})`,
  );
}

function validateReferences(rows, fields, targets, label) {
  const missing = [];
  for (const row of rows) {
    for (const field of fields) {
      if (row[field] !== null && !targets.has(row[field])) {
        missing.push(`${row.id}:${field}:${row[field]}`);
      }
    }
  }
  assert(missing.length === 0, `${label}: ${missing.slice(0, 10).join(", ")}`);
}

function validatePreparedArtifacts(prepared, report) {
  assert(
    ["passed", "passed_with_warnings"].includes(report.result),
    `Preparation report result is ${report.result}`,
  );
  assert(report.validationSummary?.failed === 0, "Preparation report has failed validations");
  assert(
    report.optionNormalization?.unresolvedGroups?.length === 0,
    "Preparation report has unresolved option groups",
  );
  assert(
    report.optionNormalization?.ambiguousGroups?.length === 0,
    "Preparation report has ambiguous option groups",
  );

  const allIds = [];
  for (const definition of tableDefinitions) {
    const rows = prepared[definition.name];
    assert(
      rows.length === definition.expectedCount,
      `${definition.name}: expected ${definition.expectedCount}, found ${rows.length}`,
    );
    assert(
      definition.columns.every((column) =>
        rows.every((row) => Object.hasOwn(row, column)),
      ),
      `${definition.name}: prepared row is missing a schema column`,
    );
    for (const fields of definition.uniqueFields) {
      const applicableRows = fields.includes("group_name")
        ? rows.filter((row) => row.group_name !== null)
        : rows;
      validateUnique(applicableRows, fields, definition.name);
    }
    allIds.push(...rows.map((row) => row.id));
  }
  assert(
    new Set(allIds).size === allIds.length,
    "Prepared UUID primary keys are not globally unique",
  );

  const categoryIds = new Set(prepared.categories.map((row) => row.id));
  const productIds = new Set(prepared.products.map((row) => row.id));
  const optionIds = new Set(prepared.product_options.map((row) => row.id));
  validateReferences(prepared.categories, ["parent_id"], categoryIds, "category parents");
  validateReferences(
    prepared.products,
    ["primary_category_id"],
    categoryIds,
    "product primary categories",
  );
  validateReferences(
    prepared.product_categories,
    ["product_id"],
    productIds,
    "product-category products",
  );
  validateReferences(
    prepared.product_categories,
    ["category_id"],
    categoryIds,
    "product-category categories",
  );
  validateReferences(prepared.product_options, ["product_id"], productIds, "option products");
  validateReferences(
    prepared.product_option_values,
    ["option_group_id"],
    optionIds,
    "option-value groups",
  );
  validateReferences(prepared.product_prices, ["product_id"], productIds, "price products");
  validateReferences(
    prepared.bed_addons,
    ["target_product_id", "linked_product_id"],
    productIds,
    "bed-add-on products",
  );
  validateReferences(
    prepared.material_price_adjustments,
    ["product_id"],
    productIds,
    "material-adjustment products",
  );
  validateReferences(
    prepared.wardrobe_addons,
    ["complete_set_product_id", "addon_product_id"],
    productIds,
    "wardrobe-add-on products",
  );
  validateReferences(
    prepared.fixed_components,
    ["product_id"],
    productIds,
    "fixed-component products",
  );

  assert(
    prepared.products.every((row) => row.availability === "available"),
    "All 199 initial products must be available",
  );
  assert(
    prepared.products.filter((row) => row.cod_eligible).length === 136 &&
      prepared.products.filter((row) => !row.cod_eligible).length === 63,
    "Prepared COD counts do not equal 136 true and 63 false",
  );
  assert(
    prepared.categories.filter(
      (row) => row.route_status === "ACTIVE" && row.launch_indexable,
    ).length === 52 &&
      prepared.categories.filter((row) => row.route_status === "FUTURE").length === 4,
    "Prepared public/FUTURE category counts do not equal 52/4",
  );
  assert(
    expectedExcludedOptionGroups.every(
      (code) => !prepared.product_options.some((row) => row.option_group_code === code),
    ),
    "An excluded Alina option group is present",
  );

  const bfP041 = prepared.products.find((row) => row.product_code === "BF-P041");
  const bfP041Size = prepared.product_options.find(
    (row) => row.product_id === bfP041?.id && row.group_name === "Size",
  );
  assert(
    prepared.product_option_values.some(
      (row) =>
        row.option_group_id === bfP041Size?.id &&
        row.value_key === "king_size" &&
        row.label === "King Size" &&
        row.is_active,
    ) &&
      prepared.product_prices.some(
        (row) =>
          row.product_id === bfP041?.id &&
          row.price_key === "king_size" &&
          row.price_label === "King Size" &&
          row.price_pence === 23000,
      ),
    "BF-P041 does not have its prepared, price-backed King Size option",
  );

  const invalidLopezRows = prepared.bed_addons.filter(
    (row) =>
      ["lopez wing", "lopez wings"].includes(row.option_name.toLowerCase()) &&
      row.option_detail?.toLowerCase() === "wooden strut",
  );
  const invalidLopezValues = prepared.product_option_values.filter(
    (row) =>
      /^lopez_wings?_wooden_strut$/.test(row.value_key) ||
      /^lopez wings?.*wooden strut$/i.test(row.label),
  );
  assert(
    invalidLopezRows.length + invalidLopezValues.length === 0,
    "Lopez Wing/Wings has an invalid Wooden Strut combination",
  );
  assert(
    prepared.bed_addons.filter(
      (row) => row.option_name === "Lopez Wing" && row.option_detail === "Free Standing",
    ).length === 4,
    "Lopez Wing must have exactly four Free Standing price rows",
  );

  const moneyFields = {
    products: ["from_price_pence"],
    product_prices: ["price_pence", "from_price_pence"],
    bed_addons: ["price_pence"],
    material_price_adjustments: ["adjustment_pence"],
    wardrobe_addons: ["addon_price_pence"],
  };
  for (const [tableName, fields] of Object.entries(moneyFields)) {
    for (const row of prepared[tableName]) {
      for (const field of fields) {
        assert(
          Number.isSafeInteger(row[field]) && row[field] >= 0,
          `${tableName}.${field} is not non-negative integer pence`,
        );
      }
    }
  }
}

async function loadPreparedArtifacts() {
  const prepared = {};
  for (const definition of tableDefinitions) {
    const rows = JSON.parse(
      await readFile(path.join(artifactDirectory, definition.file), "utf8"),
    );
    prepared[definition.name] = [...rows].sort(compareRows(definition.sortFields));
  }
  const report = JSON.parse(await readFile(validationReportPath, "utf8"));
  validatePreparedArtifacts(prepared, report);
  return prepared;
}

function stageTableSql(definition, rows) {
  const stageName = `catalogue_import_${definition.name}`;
  const tuples = rows.map(
    (row) =>
      `  (${definition.columns.map((column) => sqlValue(row[column])).join(", ")})`,
  );
  return [
    `CREATE TEMP TABLE ${stageName}`,
    `  (LIKE public.${definition.name} INCLUDING DEFAULTS INCLUDING CONSTRAINTS)`,
    "  ON COMMIT DROP;",
    "",
    `-- DATA ${definition.name}: ${rows.length} rows`,
    `INSERT INTO pg_temp.${stageName} (${definition.columns.join(", ")})`,
    "VALUES",
    `${tuples.join(",\n")};`,
    `-- END DATA ${definition.name}`,
  ].join("\n");
}

function identityMismatchSql(definition) {
  const stage = `pg_temp.catalogue_import_${definition.name}`;
  const comparisons = definition.identityFields
    .map((field) => `target.${field} IS DISTINCT FROM source.${field}`)
    .join(" OR ");
  return [
    `SELECT E'${definition.name}' AS table_name, source.id`,
    `FROM ${stage} AS source`,
    `LEFT JOIN public.${definition.name} AS target ON target.id = source.id`,
    `WHERE target.id IS NULL OR ${comparisons}`,
  ].join("\n");
}

function preflightSql() {
  const countRows = tableDefinitions.map(
    (definition) =>
      `    (E'${definition.name}', (SELECT count(*) FROM public.${definition.name}), ${definition.expectedCount})`,
  );
  const identityQueries = tableDefinitions.map(identityMismatchSql);
  return [
    "-- Refuse partial or divergent targets. The only accepted states are all-empty",
    "-- (first import) or exact stable identities/counts (safe no-op rerun).",
    "DO $catalogue_preflight$",
    "DECLARE",
    "  populated_table_count integer;",
    "  mismatched_table_count integer;",
    "  identity_mismatch_count bigint;",
    "BEGIN",
    "  SELECT",
    "    count(*) FILTER (WHERE actual_count <> 0),",
    "    count(*) FILTER (WHERE actual_count <> expected_count)",
    "  INTO populated_table_count, mismatched_table_count",
    "  FROM (VALUES",
    countRows.join(",\n"),
    "  ) AS counts(table_name, actual_count, expected_count);",
    "",
    "  IF populated_table_count = 0 THEN",
    "    RETURN;",
    "  END IF;",
    "",
    "  IF mismatched_table_count <> 0 THEN",
    "    RAISE EXCEPTION 'Initial catalogue import refused: target is partially populated or table counts have diverged';",
    "  END IF;",
    "",
    "  SELECT count(*) INTO identity_mismatch_count",
    "  FROM (",
    identityQueries.join("\nUNION ALL\n"),
    "  ) AS identity_mismatches;",
    "",
    "  IF identity_mismatch_count <> 0 THEN",
    "    RAISE EXCEPTION 'Initial catalogue import refused: % stable row identities differ from the prepared import', identity_mismatch_count;",
    "  END IF;",
    "END",
    "$catalogue_preflight$;",
  ].join("\n");
}

function publicInsertSql(definition) {
  const columns = definition.columns.join(", ");
  return [
    `INSERT INTO public.${definition.name} (${columns})`,
    `SELECT ${columns}`,
    `FROM pg_temp.catalogue_import_${definition.name}`,
    `ORDER BY ${definition.sortFields.join(", ")}`,
    "ON CONFLICT (id) DO NOTHING;",
  ].join("\n");
}

function assertionRows(prepared) {
  const bfP041 = prepared.products.find((row) => row.product_code === "BF-P041");
  const bfP041KingPrice = prepared.product_prices.find(
    (row) => row.product_id === bfP041.id && row.price_key === "king_size",
  );
  const rows = tableDefinitions.map((definition) => ({
    name: `${definition.name} count`,
    expected: definition.expectedCount,
    query: `SELECT count(*) FROM public.${definition.name}`,
  }));
  rows.push(
    {
      name: "COD eligible products",
      expected: 136,
      query: "SELECT count(*) FROM public.products WHERE cod_eligible IS TRUE",
    },
    {
      name: "Advance Payment Only products",
      expected: 63,
      query: "SELECT count(*) FROM public.products WHERE cod_eligible IS FALSE",
    },
    {
      name: "products with null availability",
      expected: 0,
      query: "SELECT count(*) FROM public.products WHERE availability IS NULL",
    },
    {
      name: "initial out-of-stock products",
      expected: 0,
      query: "SELECT count(*) FROM public.products WHERE availability = E'out_of_stock'",
    },
    {
      name: "ACTIVE public launch categories",
      expected: 52,
      query:
        "SELECT count(*) FROM public.categories WHERE route_status = E'ACTIVE' AND launch_indexable IS TRUE",
    },
    {
      name: "FUTURE categories",
      expected: 4,
      query: "SELECT count(*) FROM public.categories WHERE route_status = E'FUTURE'",
    },
    {
      name: "orphan category parents",
      expected: 0,
      query:
        "SELECT count(*) FROM public.categories child LEFT JOIN public.categories parent ON parent.id = child.parent_id WHERE child.parent_id IS NOT NULL AND parent.id IS NULL",
    },
    {
      name: "orphan product primary categories",
      expected: 0,
      query:
        "SELECT count(*) FROM public.products child LEFT JOIN public.categories parent ON parent.id = child.primary_category_id WHERE parent.id IS NULL",
    },
    {
      name: "orphan product-category products",
      expected: 0,
      query:
        "SELECT count(*) FROM public.product_categories child LEFT JOIN public.products parent ON parent.id = child.product_id WHERE parent.id IS NULL",
    },
    {
      name: "orphan product-category categories",
      expected: 0,
      query:
        "SELECT count(*) FROM public.product_categories child LEFT JOIN public.categories parent ON parent.id = child.category_id WHERE parent.id IS NULL",
    },
    {
      name: "orphan product-option products",
      expected: 0,
      query:
        "SELECT count(*) FROM public.product_options child LEFT JOIN public.products parent ON parent.id = child.product_id WHERE parent.id IS NULL",
    },
    {
      name: "orphan option-value groups",
      expected: 0,
      query:
        "SELECT count(*) FROM public.product_option_values child LEFT JOIN public.product_options parent ON parent.id = child.option_group_id WHERE parent.id IS NULL",
    },
    {
      name: "orphan product-price products",
      expected: 0,
      query:
        "SELECT count(*) FROM public.product_prices child LEFT JOIN public.products parent ON parent.id = child.product_id WHERE parent.id IS NULL",
    },
    {
      name: "orphan bed-add-on target products",
      expected: 0,
      query:
        "SELECT count(*) FROM public.bed_addons child LEFT JOIN public.products parent ON parent.id = child.target_product_id WHERE child.target_product_id IS NOT NULL AND parent.id IS NULL",
    },
    {
      name: "orphan bed-add-on linked products",
      expected: 0,
      query:
        "SELECT count(*) FROM public.bed_addons child LEFT JOIN public.products parent ON parent.id = child.linked_product_id WHERE child.linked_product_id IS NOT NULL AND parent.id IS NULL",
    },
    {
      name: "orphan material-adjustment products",
      expected: 0,
      query:
        "SELECT count(*) FROM public.material_price_adjustments child LEFT JOIN public.products parent ON parent.id = child.product_id WHERE parent.id IS NULL",
    },
    {
      name: "orphan wardrobe complete-set products",
      expected: 0,
      query:
        "SELECT count(*) FROM public.wardrobe_addons child LEFT JOIN public.products parent ON parent.id = child.complete_set_product_id WHERE parent.id IS NULL",
    },
    {
      name: "orphan wardrobe add-on products",
      expected: 0,
      query:
        "SELECT count(*) FROM public.wardrobe_addons child LEFT JOIN public.products parent ON parent.id = child.addon_product_id WHERE parent.id IS NULL",
    },
    {
      name: "orphan fixed-component products",
      expected: 0,
      query:
        "SELECT count(*) FROM public.fixed_components child LEFT JOIN public.products parent ON parent.id = child.product_id WHERE parent.id IS NULL",
    },
  );
  for (const code of expectedExcludedOptionGroups) {
    rows.push({
      name: `${code} excluded`,
      expected: 0,
      query: `SELECT count(*) FROM public.product_options WHERE option_group_code = E'${code}'`,
    });
  }
  rows.push(
    {
      name: "BF-P041 prepared King Size option",
      expected: 1,
      query: [
        "SELECT count(*)",
        "FROM public.products product",
        "JOIN public.product_options option_group",
        "  ON option_group.product_id = product.id AND option_group.group_name = E'Size'",
        "JOIN public.product_option_values option_value",
        "  ON option_value.option_group_id = option_group.id",
        "  AND option_value.value_key = E'king_size'",
        "  AND option_value.label = E'King Size'",
        "  AND option_value.is_active IS TRUE",
        "JOIN public.product_prices price",
        "  ON price.product_id = product.id",
        "  AND price.price_key = E'king_size'",
        "  AND price.price_label = E'King Size'",
        `  AND price.price_pence = ${bfP041KingPrice.price_pence}`,
        "WHERE product.product_code = E'BF-P041'",
      ].join("\n"),
    },
    {
      name: "invalid Lopez Wing Wooden Strut combinations",
      expected: 0,
      query: [
        "SELECT count(*) FROM (",
        "  SELECT addon.id",
        "  FROM public.bed_addons addon",
        "  WHERE lower(addon.option_name) IN (E'lopez wing', E'lopez wings')",
        "    AND lower(coalesce(addon.option_detail, E'')) = E'wooden strut'",
        "  UNION ALL",
        "  SELECT value.id",
        "  FROM public.product_option_values value",
        "  JOIN public.product_options option_group ON option_group.id = value.option_group_id",
        "  WHERE option_group.group_name = E'Headboard'",
        "    AND (",
        "      lower(value.value_key) IN (E'lopez_wing_wooden_strut', E'lopez_wings_wooden_strut')",
        "      OR lower(value.label) LIKE E'lopez wing%wooden strut%'",
        "      OR lower(value.label) LIKE E'lopez wings%wooden strut%'",
        "    )",
        ") AS invalid_lopez_wing",
      ].join("\n"),
    },
  );
  for (const definition of tableDefinitions) {
    const comparisons = definition.identityFields
      .map((field) => `target.${field} IS DISTINCT FROM source.${field}`)
      .join(" OR ");
    rows.push({
      name: `${definition.name} stable identity mismatches`,
      expected: 0,
      query: [
        "SELECT count(*)",
        `FROM pg_temp.catalogue_import_${definition.name} source`,
        `LEFT JOIN public.${definition.name} target ON target.id = source.id`,
        `WHERE target.id IS NULL OR ${comparisons}`,
      ].join("\n"),
    });
  }
  return rows;
}

function finalAssertionsSql(prepared) {
  const checks = assertionRows(prepared).map(
    ({ name, expected, query }) =>
      `    (${sqlValue(name)}, ${expected}::bigint, (${query}))`,
  );
  return [
    "DO $catalogue_assertions$",
    "DECLARE",
    "  failures text;",
    "BEGIN",
    "  SELECT string_agg(",
    "    format(E'%s expected %s, found %s', check_name, expected_count, actual_count),",
    "    E'; ' ORDER BY check_name",
    "  )",
    "  INTO failures",
    "  FROM (VALUES",
    checks.join(",\n"),
    "  ) AS checks(check_name, expected_count, actual_count)",
    "  WHERE actual_count <> expected_count;",
    "",
    "  IF failures IS NOT NULL THEN",
    "    RAISE EXCEPTION 'Initial catalogue import assertions failed: %', failures;",
    "  END IF;",
    "END",
    "$catalogue_assertions$;",
  ].join("\n");
}

function buildImportSql(prepared) {
  const header = [
    "-- Baileys Furniture initial production catalogue import",
    "-- Generated deterministically from data/generated/catalogue-import-v1.",
    "--",
    "-- Rerun behaviour:",
    "--   * A first run is accepted only when all ten catalogue tables are empty.",
    "--   * A rerun is accepted only when every table still has the expected row",
    "--     count and every prepared UUID maps to the same stable business identity.",
    "--   * Existing rows are never updated: ON CONFLICT (id) DO NOTHING preserves",
    "--     owner-controlled fields and later manual edits.",
    "--   * Partial, expanded, or identity-divergent catalogue state raises an",
    "--     exception. Final initial-state assertions also raise before COMMIT.",
    "--   * This initial import is not a future catalogue synchronizer.",
    "",
    "BEGIN;",
    "",
  ].join("\n");
  const stageBlocks = tableDefinitions.map((definition) =>
    stageTableSql(definition, prepared[definition.name]),
  );
  const publicInsertBlocks = tableDefinitions.map(publicInsertSql);
  return [
    header,
    ...stageBlocks,
    "",
    preflightSql(),
    "",
    "-- Foreign-key-safe production insert order: categories, products, options,",
    "-- option values, prices, add-ons/adjustments/components, relationships.",
    ...publicInsertBlocks,
    "",
    finalAssertionsSql(prepared),
    "",
    "COMMIT;",
    "",
  ].join("\n\n");
}

function buildVerificationSql() {
  const expectedValues = tableDefinitions
    .map(
      (definition) =>
        `    (E'${definition.name}', ${definition.expectedCount}::bigint, (SELECT count(*) FROM public.${definition.name}))`,
    )
    .join(",\n");
  return `-- Baileys Furniture initial catalogue verification (READ ONLY)
-- This script contains SELECT statements only inside a read-only transaction.

BEGIN TRANSACTION READ ONLY;

-- 1. Counts per production table.
SELECT
  table_name,
  expected_count,
  actual_count,
  actual_count = expected_count AS passed
FROM (VALUES
${expectedValues}
) AS counts(table_name, expected_count, actual_count)
ORDER BY table_name;

-- 2. Product count by major category/section.
SELECT section AS major_category, count(*) AS product_count
FROM public.products
GROUP BY section
ORDER BY section;

-- 3. COD eligibility counts.
SELECT
  CASE WHEN cod_eligible THEN E'COD eligible' ELSE E'Advance Payment Only' END AS cod_status,
  count(*) AS product_count
FROM public.products
GROUP BY cod_eligible
ORDER BY cod_eligible DESC;

-- 4. Availability counts (null is surfaced explicitly if schema state is invalid).
SELECT coalesce(availability, E'<NULL>') AS availability, count(*) AS product_count
FROM public.products
GROUP BY availability
ORDER BY availability NULLS FIRST;

-- 5. Public launch and FUTURE category counts.
SELECT
  CASE
    WHEN route_status = E'ACTIVE' AND launch_indexable IS TRUE THEN E'ACTIVE public launch'
    WHEN route_status = E'FUTURE' THEN E'FUTURE'
    ELSE E'other/non-public'
  END AS category_state,
  count(*) AS category_count
FROM public.categories
GROUP BY 1
ORDER BY 1;

-- 6. Option-group/value counts by option kind.
SELECT
  option_group.option_kind,
  count(DISTINCT option_group.id) AS option_group_count,
  count(option_value.id) AS option_value_count
FROM public.product_options option_group
LEFT JOIN public.product_option_values option_value
  ON option_value.option_group_id = option_group.id
GROUP BY option_group.option_kind
ORDER BY option_group.option_kind;

-- 7. Orphan checks. Every orphan_count must be zero.
SELECT check_name, orphan_count, orphan_count = 0 AS passed
FROM (
  SELECT E'category parents' AS check_name, count(*) AS orphan_count
  FROM public.categories child LEFT JOIN public.categories parent ON parent.id = child.parent_id
  WHERE child.parent_id IS NOT NULL AND parent.id IS NULL
  UNION ALL
  SELECT E'product primary categories', count(*)
  FROM public.products child LEFT JOIN public.categories parent ON parent.id = child.primary_category_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'product-category products', count(*)
  FROM public.product_categories child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'product-category categories', count(*)
  FROM public.product_categories child LEFT JOIN public.categories parent ON parent.id = child.category_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'product-option products', count(*)
  FROM public.product_options child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'option-value groups', count(*)
  FROM public.product_option_values child LEFT JOIN public.product_options parent ON parent.id = child.option_group_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'product-price products', count(*)
  FROM public.product_prices child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'bed-add-on target products', count(*)
  FROM public.bed_addons child LEFT JOIN public.products parent ON parent.id = child.target_product_id
  WHERE child.target_product_id IS NOT NULL AND parent.id IS NULL
  UNION ALL
  SELECT E'bed-add-on linked products', count(*)
  FROM public.bed_addons child LEFT JOIN public.products parent ON parent.id = child.linked_product_id
  WHERE child.linked_product_id IS NOT NULL AND parent.id IS NULL
  UNION ALL
  SELECT E'material-adjustment products', count(*)
  FROM public.material_price_adjustments child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'wardrobe complete-set products', count(*)
  FROM public.wardrobe_addons child LEFT JOIN public.products parent ON parent.id = child.complete_set_product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'wardrobe add-on products', count(*)
  FROM public.wardrobe_addons child LEFT JOIN public.products parent ON parent.id = child.addon_product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'fixed-component products', count(*)
  FROM public.fixed_components child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
) AS orphan_checks
ORDER BY check_name;

-- 8. The three excluded Alina option groups must each be absent.
SELECT
  excluded.option_group_code,
  count(option_group.id) AS found_count,
  count(option_group.id) = 0 AS passed
FROM (VALUES (E'BF-OG0275'), (E'BF-OG0277'), (E'BF-OG0279')) AS excluded(option_group_code)
LEFT JOIN public.product_options option_group
  ON option_group.option_group_code = excluded.option_group_code
GROUP BY excluded.option_group_code
ORDER BY excluded.option_group_code;

-- 9. BF-P041 King Size must be an active prepared option backed by its normalized price.
SELECT
  product.product_code,
  option_group.option_group_code,
  option_value.value_key,
  option_value.label,
  option_value.is_active,
  price.price_code,
  price.price_pence,
  (
    option_value.value_key = E'king_size'
    AND option_value.label = E'King Size'
    AND option_value.is_active IS TRUE
    AND price.price_key = E'king_size'
    AND price.price_pence = 23000
  ) AS passed
FROM public.products product
JOIN public.product_options option_group
  ON option_group.product_id = product.id AND option_group.group_name = E'Size'
JOIN public.product_option_values option_value
  ON option_value.option_group_id = option_group.id AND option_value.value_key = E'king_size'
JOIN public.product_prices price
  ON price.product_id = product.id AND price.price_key = E'king_size'
WHERE product.product_code = E'BF-P041';

-- 10. Lopez Wing/Wings must have four Free Standing price rows and no Wooden Strut combination.
WITH invalid_combinations AS (
  SELECT addon.id
  FROM public.bed_addons addon
  WHERE lower(addon.option_name) IN (E'lopez wing', E'lopez wings')
    AND lower(coalesce(addon.option_detail, E'')) = E'wooden strut'
  UNION ALL
  SELECT value.id
  FROM public.product_option_values value
  JOIN public.product_options option_group ON option_group.id = value.option_group_id
  WHERE option_group.group_name = E'Headboard'
    AND (
      lower(value.value_key) IN (E'lopez_wing_wooden_strut', E'lopez_wings_wooden_strut')
      OR lower(value.label) LIKE E'lopez wing%wooden strut%'
      OR lower(value.label) LIKE E'lopez wings%wooden strut%'
    )
), free_standing_prices AS (
  SELECT addon.id
  FROM public.bed_addons addon
  WHERE lower(addon.option_name) IN (E'lopez wing', E'lopez wings')
    AND lower(coalesce(addon.option_detail, E'')) = E'free standing'
)
SELECT
  (SELECT count(*) FROM invalid_combinations) AS invalid_wooden_strut_count,
  (SELECT count(*) FROM free_standing_prices) AS free_standing_price_count,
  (
    (SELECT count(*) FROM invalid_combinations) = 0
    AND (SELECT count(*) FROM free_standing_prices) = 4
  ) AS passed;

COMMIT;
`;
}

function validateGeneratedSql(importSql, verificationSql, prepared) {
  assert(importSql.startsWith("-- Baileys Furniture initial production catalogue import"), "Import SQL header is missing");
  assert(importSql.includes("\nBEGIN;\n"), "Import SQL BEGIN is missing");
  assert(importSql.trimEnd().endsWith("COMMIT;"), "Import SQL COMMIT is missing");
  assert(
    importSql.includes("DO $catalogue_preflight$") &&
      importSql.includes("DO $catalogue_assertions$"),
    "Import SQL database-side preflight/assertion blocks are missing",
  );
  for (const definition of tableDefinitions) {
    const startMarker = `-- DATA ${definition.name}: ${definition.expectedCount} rows\n`;
    const endMarker = `\n-- END DATA ${definition.name}`;
    const start = importSql.indexOf(startMarker);
    const end = importSql.indexOf(endMarker, start);
    assert(start !== -1 && end !== -1, `${definition.name}: SQL data markers missing`);
    const block = importSql.slice(start + startMarker.length, end);
    const tupleCount = block.split("\n").filter((line) => /^  \(/.test(line)).length;
    assert(
      tupleCount === prepared[definition.name].length,
      `${definition.name}: SQL contains ${tupleCount} tuples, expected ${prepared[definition.name].length}`,
    );
    assert(
      importSql.includes(`INSERT INTO public.${definition.name}`) &&
        importSql.includes(`FROM pg_temp.catalogue_import_${definition.name}`),
      `${definition.name}: production insert is missing`,
    );
  }
  assert(
    (importSql.match(/ON CONFLICT \(id\) DO NOTHING;/g) ?? []).length ===
      tableDefinitions.length,
    "Import SQL does not have exactly one guarded public insert per table",
  );
  assert(
    verificationSql.startsWith("-- Baileys Furniture initial catalogue verification (READ ONLY)") &&
      verificationSql.includes("BEGIN TRANSACTION READ ONLY;") &&
      verificationSql.trimEnd().endsWith("COMMIT;"),
    "Verification SQL is not explicitly read-only",
  );
  assert(
    !/\b(insert|update|delete|truncate|merge|alter|create|drop)\b/i.test(
      verificationSql.replace(/^--.*$/gm, ""),
    ),
    "Verification SQL contains a data/schema mutation statement",
  );
}

async function main() {
  const checkOnly = process.argv.includes("--check");
  const prepared = await loadPreparedArtifacts();
  const importSql = buildImportSql(prepared);
  const verificationSql = buildVerificationSql();
  validateGeneratedSql(importSql, verificationSql, prepared);

  if (checkOnly) {
    const [existingImportSql, existingVerificationSql] = await Promise.all([
      readFile(importSqlPath, "utf8"),
      readFile(verificationSqlPath, "utf8"),
    ]);
    assert(existingImportSql === importSql, "Initial import SQL is stale or non-deterministic");
    assert(
      existingVerificationSql === verificationSql,
      "Initial verification SQL is stale or non-deterministic",
    );
  } else {
    await mkdir(importDirectory, { recursive: true });
    await Promise.all([
      writeFile(importSqlPath, importSql, "utf8"),
      writeFile(verificationSqlPath, verificationSql, "utf8"),
    ]);
  }

  process.stdout.write(
    [
      checkOnly ? "Initial catalogue SQL validation passed." : "Initial catalogue SQL generated.",
      ...tableDefinitions.map(
        (definition) => `${definition.name}: ${definition.expectedCount}`,
      ),
      `import_sha256: ${hash(importSql)}`,
      `verification_sha256: ${hash(verificationSql)}`,
      "No environment variables, Supabase clients, network calls, or database connections were used.",
      "",
    ].join("\n"),
  );
}

main().catch((error) => {
  process.stderr.write(`Initial catalogue SQL generation failed: ${error.stack ?? error.message}\n`);
  process.exitCode = 1;
});
