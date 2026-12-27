import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const dataRoot = path.join(
  repositoryRoot,
  "data",
  "generated",
  "catalogue-import-v1",
);

async function readJson(name) {
  return JSON.parse(await readFile(path.join(dataRoot, `${name}.json`), "utf8"));
}

const [
  categories,
  products,
  relationships,
  optionGroups,
  optionValues,
  prices,
  bedAddons,
] = await Promise.all([
  readJson("categories"),
  readJson("products"),
  readJson("product_categories"),
  readJson("product_options"),
  readJson("product_option_values"),
  readJson("product_prices"),
  readJson("bed_addons"),
]);

test("public category contract exposes 52 launch categories and excludes four future routes", () => {
  const publicCategories = categories.filter(
    (category) =>
      category.route_status === "ACTIVE" && category.launch_indexable === true,
  );
  const futureCategories = categories.filter(
    (category) => category.route_status === "FUTURE",
  );

  assert.equal(publicCategories.length, 52);
  assert.equal(futureCategories.length, 4);
  assert.ok(futureCategories.every((category) => !category.launch_indexable));
  assert.deepEqual(
    futureCategories.map((category) => category.url_path).sort(),
    [
      "/sofa-beds/2-seater-sofa-beds/",
      "/sofa-beds/3-seater-sofa-beds/",
      "/sofa-beds/corner-sofa-beds/",
      "/sofa-beds/sofa-bed-sets/",
    ],
  );
});

test("public relationship contract excludes exactly eight inactive relationships", () => {
  const publicCategoryIds = new Set(
    categories
      .filter(
        (category) =>
          category.route_status === "ACTIVE" && category.launch_indexable === true,
      )
      .map((category) => category.id),
  );
  const activeRelationships = relationships.filter(
    (relationship) =>
      relationship.launch_active && publicCategoryIds.has(relationship.category_id),
  );

  assert.equal(relationships.filter((row) => !row.launch_active).length, 8);
  assert.equal(activeRelationships.length, 572);
});

test("Alina inferred matching-furniture option groups remain excluded", () => {
  const excludedCodes = new Set(["BF-OG0275", "BF-OG0277", "BF-OG0279"]);
  assert.equal(
    optionGroups.filter((group) => excludedCodes.has(group.option_group_code)).length,
    0,
  );

  const alinaProductIds = new Set(
    products
      .filter((product) => ["BF-P129", "BF-P130", "BF-P131"].includes(product.product_code))
      .map((product) => product.id),
  );
  const alinaGroups = optionGroups.filter((group) =>
    alinaProductIds.has(group.product_id),
  );

  assert.equal(alinaGroups.length, 3);
  assert.ok(
    alinaGroups.every(
      (group) => group.option_kind === "VARIANT" && group.group_name === "Colour",
    ),
  );
});

test("BF-P041 raw import retains the deferred King Size value and price", () => {
  const product = products.find((row) => row.product_code === "BF-P041");
  assert.ok(product);

  const sizeGroup = optionGroups.find(
    (group) => group.product_id === product.id && group.group_name === "Size",
  );
  assert.ok(sizeGroup);

  assert.ok(
    optionValues.some(
      (value) =>
        value.option_group_id === sizeGroup.id &&
        value.value_key === "king_size" &&
        value.label === "King Size" &&
        value.is_active === true,
    ),
  );
  assert.ok(
    prices.some(
      (price) =>
        price.product_id === product.id &&
        price.price_key === "king_size" &&
        price.price_label === "King Size" &&
        price.price_pence === 23000,
    ),
  );
});

test("Lopez Wing is represented only as a Free Standing headboard", () => {
  const invalidAddonRows = bedAddons.filter(
    (addon) =>
      ["lopez wing", "lopez wings"].includes(addon.option_name.toLowerCase()) &&
      (addon.option_detail ?? "").toLowerCase() === "wooden strut",
  );
  const headboardGroupIds = new Set(
    optionGroups
      .filter((group) => group.group_name === "Headboard")
      .map((group) => group.id),
  );
  const invalidOptionValues = optionValues.filter(
    (value) =>
      headboardGroupIds.has(value.option_group_id) &&
      (/lopez_wings?_wooden_strut/i.test(value.value_key) ||
        /lopez wings?.*wooden strut/i.test(value.label)),
  );
  const lopezWingValues = optionValues.filter(
    (value) =>
      headboardGroupIds.has(value.option_group_id) &&
      value.value_key === "lopez_wing_free_standing",
  );

  assert.equal(invalidAddonRows.length, 0);
  assert.equal(invalidOptionValues.length, 0);
  assert.ok(lopezWingValues.length > 0);
  assert.ok(lopezWingValues.every((value) => /Free Standing/i.test(value.label)));
});

test("repository resolves targeted and reviewed shared bed add-ons", async () => {
  const untargetedAddons = bedAddons.filter(
    (addon) => addon.target_product_id === null,
  );
  assert.equal(untargetedAddons.length, 103);
  assert.equal(
    untargetedAddons.filter((addon) => addon.addon_group === "Divan Headboard")
      .length,
    68,
  );
  assert.equal(
    untargetedAddons.filter(
      (addon) => addon.addon_group === "Divan Storage Upgrade",
    ).length,
    7,
  );
  assert.equal(
    untargetedAddons.filter(
      (addon) => addon.addon_group === "Standard Mattress Add-on",
    ).length,
    28,
  );

  const source = await readFile(
    path.join(repositoryRoot, "src", "lib", "catalogue", "repository.ts"),
    "utf8",
  );

  assert.match(source, /target_product_id\.eq\.\$\{productId\}/);
  assert.match(source, /target_product_id\.is\.null/);
  assert.match(source, /isSharedBedAddonApplicableToProduct/);
});

test("catalogue client and repository remain anonymous, stateless, and read-only", async () => {
  const [clientSource, repositorySource] = await Promise.all([
    readFile(
      path.join(repositoryRoot, "src", "lib", "supabase", "catalogue.ts"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "lib", "catalogue", "repository.ts"),
      "utf8",
    ),
  ]);

  assert.match(clientSource, /persistSession:\s*false/);
  assert.match(clientSource, /autoRefreshToken:\s*false/);
  assert.doesNotMatch(clientSource, /cookies\s*\(/);
  assert.doesNotMatch(clientSource, /service[_-]?role/i);
  assert.doesNotMatch(
    repositorySource,
    /\.(?:insert|update|upsert|delete|rpc)\s*\(/,
  );
});

test("repository applies public flags and Next.js cache contracts", async () => {
  const source = await readFile(
    path.join(repositoryRoot, "src", "lib", "catalogue", "repository.ts"),
    "utf8",
  );

  assert.match(source, /\.eq\("route_status", "ACTIVE"\)/);
  assert.match(source, /\.eq\("launch_indexable", true\)/);
  assert.match(source, /\.eq\("launch_active", true\)/);
  assert.match(source, /\.eq\("show_in_listing", true\)/);
  assert.match(source, /"use cache"/);
  assert.match(source, /cacheLife\("hours"\)/);
  assert.match(source, /cacheTag\(/);
});
