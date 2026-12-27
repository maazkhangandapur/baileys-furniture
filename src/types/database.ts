/**
 * Database types for the catalogue schema established by the two
 * 2026-10-11 catalogue migrations.
 *
 * This file is intentionally checked in: Phase 1 must compile without a live
 * database connection. Regenerate and review it whenever the production
 * schema changes.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type CatalogueSection =
  | "Beds"
  | "Mattresses"
  | "Wardrobes"
  | "Sofas"
  | "Sofa Beds"
  | "Dining Tables"
  | "Occasional Furniture";

export type CategoryPageLevel =
  | "Main Category"
  | "Subcategory"
  | "Type Subcategory"
  | "Size Landing Page"
  | "Type Landing Page"
  | "Collection Page"
  | "Filter / Future Landing";

export type CategoryRouteStatus = "ACTIVE" | "FUTURE";
export type RobotsDirective = "index,follow" | "noindex,follow";
export type ProductAvailability = "available" | "out_of_stock";
export type PricingBasis = "Base price" | "Size-based" | "Set-size based";
export type ProductContentBlockStyle = "bullets" | "specs" | "prose";
export type ProductContentBlockPlacement = "main" | "aside";
export type ProductContentBlock = {
  id: string;
  title: string;
  style: ProductContentBlockStyle;
  placement: ProductContentBlockPlacement;
  items: string[];
};
export type ProductRelationRole =
  | "PRIMARY_CATEGORY"
  | "SECTION"
  | "SIZE_COLLECTION"
  | "TYPE_COLLECTION"
  | "FUTURE_TYPE_COLLECTION";
export type ProductModel =
  | "Simple product"
  | "Variants only"
  | "Add-ons only"
  | "Variants + Add-ons";
export type OptionKind = "VARIANT" | "ADDON" | "NONE";
export type PriceKey =
  | "base"
  | "single"
  | "small_double"
  | "double"
  | "king_size"
  | "2_seater"
  | "4_seater"
  | "6_seater";
export type BedAddonGroup =
  | "Standard Mattress Add-on"
  | "Divan Storage Upgrade"
  | "Divan Headboard"
  | "Bunk Mattress Package"
  | "Luxury Ottoman Storage";
export type BedSize = "Single" | "Small Double" | "Double" | "King Size";
export type UpholsteryMaterial =
  | "Crush Velvet"
  | "Plush Velvet"
  | "Linen Fabric"
  | "Linen"
  | "Suede";

export type CategoryRow = {
  id: string;
  category_code: string;
  parent_id: string | null;
  section: CatalogueSection;
  page_level: CategoryPageLevel;
  label: string;
  slug: string;
  url_path: string;
  route_status: CategoryRouteStatus;
  launch_indexable: boolean;
  include_in_sitemap: boolean;
  robots_directive: RobotsDirective;
  product_count: number;
  primary_keyword: string;
  secondary_keywords: string;
  search_intent: string;
  seo_title: string;
  seo_title_length: number;
  meta_description: string;
  meta_description_length: number;
  h1: string;
  intro_copy: string;
  below_grid_copy: string;
  content_sections: string;
  internal_links: string;
  faq: string;
  breadcrumb: string;
  schema_recommendation: string;
  canonical_indexation_rule: string;
  implementation_notes: string;
  content_status: string;
  created_at: string;
  updated_at: string;
};

export type ProductRow = {
  id: string;
  product_code: string;
  section: CatalogueSection;
  subcategory_collection: string;
  name: string;
  slug: string;
  canonical_path: string;
  primary_category_id: string;
  h1: string;
  primary_keyword: string;
  secondary_keywords: string;
  seo_title: string;
  seo_title_length: number;
  meta_description: string;
  meta_description_length: number;
  short_description: string;
  full_description: string;
  key_features: string;
  confirmed_specs: string;
  raw_variants_addons: string | null;
  internal_link_targets: string;
  faq_prompts: string;
  technical_notes: string | null;
  source_url_1: string | null;
  source_url_2: string | null;
  seo_status: string;
  content_risk: string | null;
  dimensions: string | null;
  content_blocks?: ProductContentBlock[] | null;
  og_title: string | null;
  og_description: string | null;
  robots_directive: RobotsDirective;
  pricing_basis: PricingBasis;
  from_price_pence: number;
  pricing_notes: string | null;
  pricing_source_product_name: string;
  seo_qa_status: string;
  import_ready: boolean;
  availability: ProductAvailability;
  cod_eligible: boolean;
  created_at: string;
  updated_at: string;
};

export type ProductCategoryRow = {
  id: string;
  relation_code: string;
  product_id: string;
  category_id: string;
  relation_role: ProductRelationRole;
  show_in_listing: boolean;
  launch_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ProductOptionRow = {
  id: string;
  option_group_code: string;
  product_id: string;
  product_model: ProductModel;
  option_kind: OptionKind;
  group_name: string | null;
  display_order: number;
  creates_separate_url: boolean;
  raw_configuration_source: string | null;
  implementation_rule: string;
  created_at: string;
  updated_at: string;
};

export type ProductOptionValueRow = {
  id: string;
  option_group_id: string;
  value_key: string;
  label: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ProductPriceRow = {
  id: string;
  price_code: string;
  product_id: string;
  pricing_basis: PricingBasis;
  price_key: PriceKey;
  price_label: string;
  price_pence: number;
  from_price_pence: number;
  currency_code: "GBP";
  created_at: string;
  updated_at: string;
};

export type BedAddonRow = {
  id: string;
  addon_price_code: string;
  addon_group: BedAddonGroup;
  target_product_id: string | null;
  linked_product_id: string | null;
  option_name: string;
  option_detail: string | null;
  size: BedSize | null;
  price_pence: number;
  currency_code: "GBP";
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type MaterialPriceAdjustmentRow = {
  id: string;
  adjustment_code: string;
  product_id: string;
  material: UpholsteryMaterial;
  size: BedSize;
  adjustment_pence: number;
  currency_code: "GBP";
  notes: string;
  created_at: string;
  updated_at: string;
};

export type WardrobeAddonRow = {
  id: string;
  wardrobe_addon_code: string;
  collection: string;
  complete_set_product_id: string;
  addon_product_id: string;
  addon_item: string;
  addon_price_pence: number;
  currency_code: "GBP";
  quantity_rule: string;
  finish_rule: string;
  created_at: string;
  updated_at: string;
};

export type FixedComponentRow = {
  id: string;
  fixed_component_code: string;
  product_id: string;
  component: string;
  created_at: string;
  updated_at: string;
};

export type DeliveryZoneAdminRow = {
  user_id: string;
  created_at: string;
};

export type DeliveryZoneRuleRow = {
  id: string;
  match_type: "area" | "outward" | "sector" | "full_postcode";
  normalized_pattern: string;
  decision: "allow" | "deny";
  enabled: boolean;
  description: string;
  notes: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
};

export type OrderStatus =
  | "new"
  | "confirmed"
  | "dispatched"
  | "delivered"
  | "cancelled";
export type OrderPaymentRequirement = "cod_eligible" | "advance_payment_required";
export type OrderPaymentMethod = "cash_on_delivery" | "online" | "card";
export type OrderPaymentState =
  | "pending_collection"
  | "pending_gateway"
  | "paid"
  | "failed"
  | "refunded";

export type OrderRow = {
  id: string;
  order_reference: string;
  payment_intent_id?: string | null;
  user_id?: string | null;
  idempotency_key_hash: string;
  request_fingerprint: string;
  status: OrderStatus;
  payment_requirement: OrderPaymentRequirement;
  payment_method: OrderPaymentMethod;
  payment_state: OrderPaymentState;
  currency_code: "GBP";
  customer_full_name: string;
  customer_email: string;
  customer_mobile: string;
  delivery_address_line_1: string;
  delivery_address_line_2: string | null;
  delivery_town_city: string;
  delivery_postcode: string;
  delivery_floor_number: number;
  delivery_has_suitable_working_lift: boolean;
  delivery_instructions: string | null;
  merchandise_subtotal_pence: number;
  delivery_charge_pence: number;
  floor_handling_charge_pence: number;
  order_payment_total_pence: number;
  assembly_total_pence: number;
  snapshot_locked: boolean;
  created_at: string;
  updated_at: string;
};

export type OrderItemRow = {
  id: string;
  order_id: string;
  line_position: number;
  product_id: string;
  product_code: string;
  product_name: string;
  quantity: number;
  cod_eligible_at_order: boolean;
  base_price_source_code: string;
  base_price_label: string;
  base_unit_price_pence: number;
  configured_unit_price_pence: number;
  configured_product_subtotal_pence: number;
  independent_addons_subtotal_pence: number;
  line_total_pence: number;
  created_at: string;
};

export type OrderItemConfigurationRow = {
  id: string;
  order_item_id: string;
  display_order: number;
  option_group_id: string;
  option_group_code: string;
  option_group_label: string;
  option_value_id: string;
  option_value_key: string;
  option_value_label: string;
  selected_quantity: number | null;
  created_at: string;
};

export type OrderItemAdjustmentRow = {
  id: string;
  order_item_id: string;
  adjustment_kind: "material_adjustment" | "bed_addon" | "wardrobe_addon";
  source_code: string;
  label: string;
  scope: "product_unit" | "independent";
  option_value_id: string | null;
  related_product_id: string | null;
  unit_amount_pence: number;
  quantity: number;
  total_amount_pence: number;
  created_at: string;
};

export type OrderItemAssemblyRow = {
  order_item_id: string;
  label: string;
  unit_charge_pence: number;
  quantity: number;
  total_charge_pence: number;
  payment_timing: "pay_technician_after_completion";
  created_at: string;
};

export type OrderStatusEventRow = {
  id: number;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor_user_id: string | null;
  note: string | null;
  created_at: string;
};

export type OrderSubmissionRateLimitRow = {
  key_hash: string;
  window_started_at: string;
  request_count: number;
  updated_at: string;
};

export type ProfileRow = {
  id: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  town_city: string | null;
  postcode: string | null;
  created_at: string;
  updated_at: string;
};

export type ProductImageRow = {
  id: string;
  product_id: string;
  storage_path: string;
  public_url: string;
  alt_text: string;
  sort_order: number;
  is_primary: boolean;
  option_value_id: string | null;
  created_at: string;
};

type InsertShape<Row, Optional extends keyof Row> = Omit<Row, Optional> &
  Partial<Pick<Row, Optional>>;

type Relationship<
  Name extends string,
  Columns extends string[],
  Relation extends string,
  ReferencedColumns extends string[],
> = {
  foreignKeyName: Name;
  columns: Columns;
  isOneToOne: false;
  referencedRelation: Relation;
  referencedColumns: ReferencedColumns;
};

type TableDefinition<
  Row,
  OptionalInsert extends keyof Row,
  Relationships extends readonly unknown[],
> = {
  Row: Row;
  Insert: InsertShape<Row, OptionalInsert>;
  Update: Partial<Row>;
  Relationships: Relationships;
};

export type Database = {
  public: {
    Tables: {
      categories: TableDefinition<
        CategoryRow,
        "id" | "parent_id" | "created_at" | "updated_at",
        [
          Relationship<
            "categories_parent_id_fkey",
            ["parent_id"],
            "categories",
            ["id"]
          >,
        ]
      >;
      products: TableDefinition<
        ProductRow,
        | "id"
        | "raw_variants_addons"
        | "technical_notes"
        | "source_url_1"
        | "source_url_2"
        | "content_risk"
        | "dimensions"
        | "content_blocks"
        | "og_title"
        | "og_description"
        | "robots_directive"
        | "pricing_notes"
        | "availability"
        | "created_at"
        | "updated_at",
        [
          Relationship<
            "products_primary_category_id_fkey",
            ["primary_category_id"],
            "categories",
            ["id"]
          >,
        ]
      >;
      product_categories: TableDefinition<
        ProductCategoryRow,
        "id" | "notes" | "created_at" | "updated_at",
        [
          Relationship<
            "product_categories_category_id_fkey",
            ["category_id"],
            "categories",
            ["id"]
          >,
          Relationship<
            "product_categories_product_id_fkey",
            ["product_id"],
            "products",
            ["id"]
          >,
        ]
      >;
      product_options: TableDefinition<
        ProductOptionRow,
        | "id"
        | "group_name"
        | "raw_configuration_source"
        | "created_at"
        | "updated_at",
        [
          Relationship<
            "product_options_product_id_fkey",
            ["product_id"],
            "products",
            ["id"]
          >,
        ]
      >;
      product_option_values: TableDefinition<
        ProductOptionValueRow,
        "id" | "is_active" | "created_at" | "updated_at",
        [
          Relationship<
            "product_option_values_option_group_id_fkey",
            ["option_group_id"],
            "product_options",
            ["id"]
          >,
        ]
      >;
      product_prices: TableDefinition<
        ProductPriceRow,
        "id" | "currency_code" | "created_at" | "updated_at",
        [
          Relationship<
            "product_prices_product_id_fkey",
            ["product_id"],
            "products",
            ["id"]
          >,
        ]
      >;
      product_images: TableDefinition<
        ProductImageRow,
        "id" | "alt_text" | "sort_order" | "is_primary" | "option_value_id" | "created_at",
        [
          Relationship<
            "product_images_product_id_fkey",
            ["product_id"],
            "products",
            ["id"]
          >,
          Relationship<
            "product_images_option_value_id_fkey",
            ["option_value_id"],
            "product_option_values",
            ["id"]
          >,
        ]
      >;
      bed_addons: TableDefinition<
        BedAddonRow,
        | "id"
        | "target_product_id"
        | "linked_product_id"
        | "option_detail"
        | "size"
        | "currency_code"
        | "notes"
        | "created_at"
        | "updated_at",
        [
          Relationship<
            "bed_addons_linked_product_id_fkey",
            ["linked_product_id"],
            "products",
            ["id"]
          >,
          Relationship<
            "bed_addons_target_product_id_fkey",
            ["target_product_id"],
            "products",
            ["id"]
          >,
        ]
      >;
      material_price_adjustments: TableDefinition<
        MaterialPriceAdjustmentRow,
        "id" | "currency_code" | "created_at" | "updated_at",
        [
          Relationship<
            "material_price_adjustments_product_id_fkey",
            ["product_id"],
            "products",
            ["id"]
          >,
        ]
      >;
      wardrobe_addons: TableDefinition<
        WardrobeAddonRow,
        "id" | "currency_code" | "created_at" | "updated_at",
        [
          Relationship<
            "wardrobe_addons_addon_product_id_fkey",
            ["addon_product_id"],
            "products",
            ["id"]
          >,
          Relationship<
            "wardrobe_addons_complete_set_product_id_fkey",
            ["complete_set_product_id"],
            "products",
            ["id"]
          >,
        ]
      >;
      fixed_components: TableDefinition<
        FixedComponentRow,
        "id" | "created_at" | "updated_at",
        [
          Relationship<
            "fixed_components_product_id_fkey",
            ["product_id"],
            "products",
            ["id"]
          >,
        ]
      >;
      delivery_zone_admins: TableDefinition<
        DeliveryZoneAdminRow,
        "created_at",
        []
      >;
      delivery_zone_rules: TableDefinition<
        DeliveryZoneRuleRow,
        | "id"
        | "enabled"
        | "notes"
        | "created_by"
        | "updated_by"
        | "created_at"
        | "updated_at",
        []
      >;
      orders: TableDefinition<
        OrderRow,
        | "id"
        | "order_reference"
        | "payment_intent_id"
        | "user_id"
        | "status"
        | "currency_code"
        | "delivery_address_line_2"
        | "delivery_instructions"
        | "delivery_charge_pence"
        | "assembly_total_pence"
        | "snapshot_locked"
        | "created_at"
        | "updated_at",
        []
      >;
      order_items: TableDefinition<
        OrderItemRow,
        "id" | "created_at",
        [
          Relationship<
            "order_items_order_id_fkey",
            ["order_id"],
            "orders",
            ["id"]
          >,
          Relationship<
            "order_items_product_id_fkey",
            ["product_id"],
            "products",
            ["id"]
          >,
        ]
      >;
      order_item_configurations: TableDefinition<
        OrderItemConfigurationRow,
        "id" | "selected_quantity" | "created_at",
        [
          Relationship<
            "order_item_configurations_order_item_id_fkey",
            ["order_item_id"],
            "order_items",
            ["id"]
          >,
        ]
      >;
      order_item_adjustments: TableDefinition<
        OrderItemAdjustmentRow,
        | "id"
        | "option_value_id"
        | "related_product_id"
        | "created_at",
        [
          Relationship<
            "order_item_adjustments_order_item_id_fkey",
            ["order_item_id"],
            "order_items",
            ["id"]
          >,
        ]
      >;
      order_item_assembly: TableDefinition<
        OrderItemAssemblyRow,
        "payment_timing" | "created_at",
        [
          Relationship<
            "order_item_assembly_order_item_id_fkey",
            ["order_item_id"],
            "order_items",
            ["id"]
          >,
        ]
      >;
      order_status_events: TableDefinition<
        OrderStatusEventRow,
        "id" | "from_status" | "actor_user_id" | "note" | "created_at",
        [
          Relationship<
            "order_status_events_order_id_fkey",
            ["order_id"],
            "orders",
            ["id"]
          >,
        ]
      >;
      order_submission_rate_limits: TableDefinition<
        OrderSubmissionRateLimitRow,
        never,
        []
      >;
      profiles: TableDefinition<
        ProfileRow,
        | "phone"
        | "address_line_1"
        | "address_line_2"
        | "town_city"
        | "postcode"
        | "created_at"
        | "updated_at",
        [
          Relationship<
            "profiles_id_fkey",
            ["id"],
            "users",
            ["id"]
          >,
        ]
      >;
    };
    Views: Record<never, never>;
    Functions: {
      check_delivery_postcode: {
        Args: { p_normalized_postcode: string };
        Returns: "eligible" | "ineligible" | "unconfigured" | "invalid";
      };
      is_delivery_zone_owner: {
        Args: Record<never, never>;
        Returns: boolean;
      };
      consume_order_submission_rate_limit: {
        Args: {
          p_key_hashes: string[];
          p_max_requests: number;
          p_window_seconds: number;
        };
        Returns: Array<{
          allowed: boolean;
          retry_after_seconds: number;
        }>;
      };
      create_cod_order: {
        Args: {
          p_idempotency_key_hash: string;
          p_request_fingerprint: string;
          p_snapshot: Json;
          p_user_id?: string | null;
        };
        Returns: Array<{
          outcome: string;
          order_reference: string;
          status: string;
          order_payment_total_pence: number;
          assembly_total_pence: number;
        }>;
      };
      create_card_order: {
        Args: {
          p_idempotency_key_hash: string;
          p_request_fingerprint: string;
          p_snapshot: Json;
          p_payment_intent_id: string;
          p_user_id?: string | null;
        };
        Returns: Array<{
          outcome: string;
          order_reference: string;
          status: string;
          order_payment_total_pence: number;
          assembly_total_pence: number;
          order_id: string;
        }>;
      };
      reconcile_stripe_order_payment: {
        Args: {
          p_payment_intent_id: string;
          p_order_reference?: string | null;
        };
        Returns: Array<{
          reconciled: boolean;
          order_id: string;
          order_reference: string;
          status: string;
          payment_state: string;
        }>;
      };
      fail_stripe_order_payment: {
        Args: {
          p_payment_intent_id: string;
          p_order_reference?: string | null;
        };
        Returns: Array<{
          updated: boolean;
          order_id: string;
        }>;
      };
      transition_order_status: {
        Args: {
          p_order_id: string;
          p_next_status: OrderStatus;
        };
        Returns: OrderStatus;
      };
      cancel_and_refund_card_order: {
        Args: {
          p_order_id: string;
        };
        Returns: Array<{
          order_id: string;
          status: string;
          payment_state: string;
        }>;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

export type Tables<
  TableName extends keyof Database["public"]["Tables"],
> = Database["public"]["Tables"][TableName]["Row"];
