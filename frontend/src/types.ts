export interface Category {
  id: string;
  name: string;
}

export interface VariantOption {
  id: string;
  productId: string;
  name: string; // e.g. "Medium / Blue"
  sku: string;
  barcode: string;
  price: number;
  stock: number;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  price: number;
  categoryId: string;
  imageColor: string; // placeholder swatch color instead of a real image
  stock: number;
  hasVariants: boolean;
  variants?: VariantOption[];
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  loyaltyPoints: number;
}

export interface CartLineModifier {
  modifierOptionId: string;
  name: string;
  priceDeltaCents: number;
}

export interface CartLine {
  lineId: string;
  productId: string;
  variantId?: string;
  name: string;
  unitPrice: number;
  qty: number;
  note?: string;
  discountPercent?: number;
  modifiers?: CartLineModifier[];
}

export type DiscountType = "none" | "percent" | "amount";

export interface CartState {
  lines: CartLine[];
  customer?: Customer;
  orderDiscount: { type: DiscountType; value: number };
  heldNote?: string;
}

export interface HeldOrder {
  id: string;
  createdAt: number;
  cart: CartState;
}

export interface CompletedOrder {
  id: string;
  orderNumber: string;
  createdAt: number;
  cart: CartState;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  amountTendered: number;
  changeDue: number;
  paymentMethod: "cash" | "card" | "store_credit";
  cardAuthCode?: string;
  cardLast4?: string;
}
