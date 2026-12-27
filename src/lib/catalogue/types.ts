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

export type ProductGalleryImage = {
  id: string;
  publicUrl: string;
  altText: string;
  sortOrder: number;
  isPrimary: boolean;
  optionValueId: string | null;
};

export type PublicProductWithImage = ProductRow & {
  primaryImageUrl: string | null;
  primaryImageAlt: string | null;
};

export type ProductOptionWithValues = ProductOptionRow & {
  values: ProductOptionValueRow[];
};

export type CategoryProductListItem = {
  relation: ProductCategoryRow;
  product: ProductRow;
  primaryImageUrl: string | null;
  primaryImageAlt: string | null;
  priceTiers?: ProductPriceRow[];
  sizeKeys?: string[];
  chairKeys?: string[];
  colourKeys?: string[];
  materialKeys?: string[];
  resolved_price_pence?: number;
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
  images: ProductGalleryImage[];
  primaryImageUrl: string | null;
  options: ProductOptionWithValues[];
  prices: ProductPriceRow[];
  materialPriceAdjustments: MaterialPriceAdjustmentRow[];
  applicableBedAddons: BedAddonRow[];
  wardrobeAddons: WardrobeAddonRow[];
  fixedComponents: FixedComponentRow[];
};

export type PublicInternalLinkOption = {
  label: string;
  path: string;
  kind: "category" | "product";
};
