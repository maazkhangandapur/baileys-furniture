import type {
  BedAddonRow,
  CategoryRow,
  FixedComponentRow,
  MaterialPriceAdjustmentRow,
  ProductCategoryRow,
  ProductOptionRow,
  ProductOptionValueRow,
  ProductPriceRow,
  ProductRow,
  WardrobeAddonRow,
} from "@/types/database";

export type ProductOptionWithValues = ProductOptionRow & {
  values: ProductOptionValueRow[];
};

export type CategoryProductListItem = {
  relation: ProductCategoryRow;
  product: ProductRow;
};

export type PublicCategoryRoute = Pick<
  CategoryRow,
  | "id"
  | "category_code"
  | "url_path"
  | "slug"
  | "updated_at"
  | "include_in_sitemap"
>;

export type PublicProductRoute = Pick<
  ProductRow,
  "id" | "product_code" | "slug" | "canonical_path" | "updated_at"
>;

export type ProductDetail = {
  product: ProductRow;
  options: ProductOptionWithValues[];
  prices: ProductPriceRow[];
  materialPriceAdjustments: MaterialPriceAdjustmentRow[];
  applicableBedAddons: BedAddonRow[];
  wardrobeAddons: WardrobeAddonRow[];
  fixedComponents: FixedComponentRow[];
};

