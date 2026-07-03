export interface ApiCustomer {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  loyalty_points: number;
}

export interface ApiVariant {
  id: string;
  product_id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  price_cents: string;
  stock_quantity: number;
}

export interface ApiModifierOption {
  id: string;
  modifier_group_id: string;
  name: string;
  price_delta_cents: string;
  sort_order: number;
}

export interface ApiModifierGroup {
  id: string;
  name: string;
  selection_type: "single" | "multi";
  is_required: boolean;
  min_selections: number;
  max_selections: number;
  options: ApiModifierOption[];
}

export interface ApiProduct {
  id: string;
  category_id: string | null;
  type: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  price_cents: string;
  stock_quantity: number;
  track_inventory: boolean;
  variants: ApiVariant[];
}

export interface ApiCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface ApiStore {
  id: string;
  organization_id: string;
  name: string;
  code: string;
  default_tax_rate: string;
}
