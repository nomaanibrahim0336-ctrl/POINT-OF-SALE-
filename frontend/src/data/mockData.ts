import type { Category, Customer, Product } from "../types";

export const TAX_RATE = 0.08;

export const categories: Category[] = [
  { id: "cat-apparel", name: "Apparel" },
  { id: "cat-footwear", name: "Footwear" },
  { id: "cat-accessories", name: "Accessories" },
  { id: "cat-electronics", name: "Electronics" },
  { id: "cat-home", name: "Home & Kitchen" },
];

export const products: Product[] = [
  {
    id: "p-tee",
    name: "Classic T-Shirt",
    sku: "APP-TEE-001",
    barcode: "0001111000010",
    price: 19.99,
    categoryId: "cat-apparel",
    imageColor: "#4f7cff",
    stock: 0,
    hasVariants: true,
    variants: [
      { id: "v-tee-s-blk", productId: "p-tee", name: "Small / Black", sku: "APP-TEE-001-S-BLK", barcode: "0001111000011", price: 19.99, stock: 24 },
      { id: "v-tee-m-blk", productId: "p-tee", name: "Medium / Black", sku: "APP-TEE-001-M-BLK", barcode: "0001111000012", price: 19.99, stock: 30 },
      { id: "v-tee-l-blk", productId: "p-tee", name: "Large / Black", sku: "APP-TEE-001-L-BLK", barcode: "0001111000013", price: 19.99, stock: 12 },
      { id: "v-tee-m-wht", productId: "p-tee", name: "Medium / White", sku: "APP-TEE-001-M-WHT", barcode: "0001111000014", price: 19.99, stock: 5 },
    ],
  },
  {
    id: "p-hoodie",
    name: "Pullover Hoodie",
    sku: "APP-HOD-002",
    barcode: "0001111000020",
    price: 44.99,
    categoryId: "cat-apparel",
    imageColor: "#6b5cff",
    stock: 0,
    hasVariants: true,
    variants: [
      { id: "v-hoodie-m", productId: "p-hoodie", name: "Medium / Grey", sku: "APP-HOD-002-M", barcode: "0001111000021", price: 44.99, stock: 15 },
      { id: "v-hoodie-l", productId: "p-hoodie", name: "Large / Grey", sku: "APP-HOD-002-L", barcode: "0001111000022", price: 44.99, stock: 9 },
    ],
  },
  {
    id: "p-cap",
    name: "Baseball Cap",
    sku: "ACC-CAP-010",
    barcode: "0001111000030",
    price: 14.5,
    categoryId: "cat-accessories",
    imageColor: "#ff9d4f",
    stock: 40,
    hasVariants: false,
  },
  {
    id: "p-sneaker",
    name: "Running Sneaker",
    sku: "FTW-SNK-100",
    barcode: "0001111000040",
    price: 79.0,
    categoryId: "cat-footwear",
    imageColor: "#ff5c7a",
    stock: 0,
    hasVariants: true,
    variants: [
      { id: "v-snk-8", productId: "p-sneaker", name: "US 8", sku: "FTW-SNK-100-8", barcode: "0001111000041", price: 79.0, stock: 6 },
      { id: "v-snk-9", productId: "p-sneaker", name: "US 9", sku: "FTW-SNK-100-9", barcode: "0001111000042", price: 79.0, stock: 8 },
      { id: "v-snk-10", productId: "p-sneaker", name: "US 10", sku: "FTW-SNK-100-10", barcode: "0001111000043", price: 79.0, stock: 3 },
    ],
  },
  {
    id: "p-sandal",
    name: "Leather Sandal",
    sku: "FTW-SND-101",
    barcode: "0001111000050",
    price: 34.0,
    categoryId: "cat-footwear",
    imageColor: "#c77b3c",
    stock: 22,
    hasVariants: false,
  },
  {
    id: "p-earbuds",
    name: "Wireless Earbuds",
    sku: "ELC-EAR-200",
    barcode: "0001111000060",
    price: 59.99,
    categoryId: "cat-electronics",
    imageColor: "#2fd3c8",
    stock: 18,
    hasVariants: false,
  },
  {
    id: "p-charger",
    name: "USB-C Charger 30W",
    sku: "ELC-CHG-201",
    barcode: "0001111000070",
    price: 24.99,
    categoryId: "cat-electronics",
    imageColor: "#38b6ff",
    stock: 50,
    hasVariants: false,
  },
  {
    id: "p-mug",
    name: "Ceramic Mug",
    sku: "HOM-MUG-300",
    barcode: "0001111000080",
    price: 9.99,
    categoryId: "cat-home",
    imageColor: "#ffce4f",
    stock: 60,
    hasVariants: false,
  },
  {
    id: "p-candle",
    name: "Scented Candle",
    sku: "HOM-CND-301",
    barcode: "0001111000090",
    price: 16.5,
    categoryId: "cat-home",
    imageColor: "#8ee06a",
    stock: 35,
    hasVariants: false,
  },
  {
    id: "p-belt",
    name: "Leather Belt",
    sku: "ACC-BLT-011",
    barcode: "0001111000100",
    price: 27.0,
    categoryId: "cat-accessories",
    imageColor: "#a35c3c",
    stock: 20,
    hasVariants: false,
  },
];

export const customers: Customer[] = [
  { id: "c-1", name: "Amara Okafor", phone: "555-0101", email: "amara@example.com", loyaltyPoints: 320 },
  { id: "c-2", name: "Liam Chen", phone: "555-0102", email: "liam@example.com", loyaltyPoints: 45 },
  { id: "c-3", name: "Sofia Ramirez", phone: "555-0103", email: "sofia@example.com", loyaltyPoints: 1120 },
  { id: "c-4", name: "Noah Patel", phone: "555-0104", email: "noah@example.com", loyaltyPoints: 0 },
];

export function findProductByBarcode(code: string): { product: Product; variant?: Product["variants"] extends (infer V)[] ? V : never } | null {
  for (const p of products) {
    if (p.barcode === code) return { product: p } as any;
    if (p.variants) {
      const v = p.variants.find((v) => v.barcode === code);
      if (v) return { product: p, variant: v } as any;
    }
  }
  return null;
}
