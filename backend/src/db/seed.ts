import * as argon2 from "argon2";
import { pool } from "./pool";

const OWNER_PERMISSIONS = ["*"];
const CASHIER_PERMISSIONS = [
  "pos.create_order",
  "pos.apply_discount",
  "pos.void_order",
  "customers.view",
  "customers.create",
];

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const org = await client.query(
      `INSERT INTO organizations (name, legal_name, business_type, default_currency)
       VALUES ($1, $2, 'retail', 'USD') RETURNING id`,
      ["OmniPOS Demo Store", "OmniPOS Demo Store LLC"]
    );
    const orgId = org.rows[0].id;

    const store = await client.query(
      `INSERT INTO stores (organization_id, name, code, address, phone, email, default_tax_rate)
       VALUES ($1, 'Main Street', 'MAIN', $2, '555-010-0000', 'store@example.com', 0.08) RETURNING id`,
      [orgId, JSON.stringify({ line1: "123 Market Street", city: "Springfield", country: "US" })]
    );
    const storeId = store.rows[0].id;

    const ownerRole = await client.query(
      `INSERT INTO roles (organization_id, name, permissions, is_system_role)
       VALUES ($1, 'Owner', $2, true) RETURNING id`,
      [orgId, JSON.stringify(OWNER_PERMISSIONS)]
    );
    const cashierRole = await client.query(
      `INSERT INTO roles (organization_id, name, permissions, is_system_role)
       VALUES ($1, 'Cashier', $2, true) RETURNING id`,
      [orgId, JSON.stringify(CASHIER_PERMISSIONS)]
    );

    const ownerPasswordHash = await argon2.hash("OwnerPass123!");
    const ownerPinHash = await argon2.hash("1234");
    const owner = await client.query(
      `INSERT INTO users (organization_id, full_name, display_name, email, password_hash, pin_hash, role_id)
       VALUES ($1, 'Demo Owner', 'Owner', 'owner@omnipos.demo', $2, $3, $4) RETURNING id`,
      [orgId, ownerPasswordHash, ownerPinHash, ownerRole.rows[0].id]
    );

    const cashierPasswordHash = await argon2.hash("CashierPass123!");
    const cashierPinHash = await argon2.hash("4321");
    const cashier = await client.query(
      `INSERT INTO users (organization_id, full_name, display_name, email, password_hash, pin_hash, role_id)
       VALUES ($1, 'Demo Cashier', 'Cashier', 'cashier@omnipos.demo', $2, $3, $4) RETURNING id`,
      [orgId, cashierPasswordHash, cashierPinHash, cashierRole.rows[0].id]
    );

    await client.query(
      `INSERT INTO user_store_assignments (user_id, store_id) VALUES ($1, $2), ($3, $2)`,
      [owner.rows[0].id, storeId, cashier.rows[0].id]
    );

    const categoryNames = ["Apparel", "Footwear", "Accessories", "Electronics", "Home & Kitchen"];
    const categoryIds: Record<string, string> = {};
    for (const name of categoryNames) {
      const res = await client.query(
        `INSERT INTO categories (organization_id, name) VALUES ($1, $2) RETURNING id`,
        [orgId, name]
      );
      categoryIds[name] = res.rows[0].id;
    }

    const tee = await client.query(
      `INSERT INTO products (organization_id, category_id, type, name, sku, barcode, price_cents, cost_cents, stock_quantity)
       VALUES ($1, $2, 'physical', 'Classic T-Shirt', 'APP-TEE-001', '0001111000010', 1999, 800, 0)
       RETURNING id`,
      [orgId, categoryIds["Apparel"]]
    );
    await client.query(
      `INSERT INTO product_variants (product_id, name, sku, barcode, price_cents, stock_quantity) VALUES
       ($1, 'Small / Black', 'APP-TEE-001-S-BLK', '0001111000011', 1999, 24),
       ($1, 'Medium / Black', 'APP-TEE-001-M-BLK', '0001111000012', 1999, 30),
       ($1, 'Large / Black', 'APP-TEE-001-L-BLK', '0001111000013', 1999, 12),
       ($1, 'Medium / White', 'APP-TEE-001-M-WHT', '0001111000014', 1999, 5)`,
      [tee.rows[0].id]
    );

    const hoodie = await client.query(
      `INSERT INTO products (organization_id, category_id, type, name, sku, barcode, price_cents, cost_cents, stock_quantity)
       VALUES ($1, $2, 'physical', 'Pullover Hoodie', 'APP-HOD-002', '0001111000020', 4499, 2000, 0)
       RETURNING id`,
      [orgId, categoryIds["Apparel"]]
    );
    await client.query(
      `INSERT INTO product_variants (product_id, name, sku, barcode, price_cents, stock_quantity) VALUES
       ($1, 'Medium / Grey', 'APP-HOD-002-M', '0001111000021', 4499, 15),
       ($1, 'Large / Grey', 'APP-HOD-002-L', '0001111000022', 4499, 9)`,
      [hoodie.rows[0].id]
    );

    const simpleProducts: Array<[string, string, string, string, number, number, string]> = [
      ["Baseball Cap", "ACC-CAP-010", "0001111000030", "Accessories", 1450, 600, "40"],
      ["Running Sneaker", "FTW-SNK-100", "0001111000040", "Footwear", 7900, 4000, "0"],
      ["Leather Sandal", "FTW-SND-101", "0001111000050", "Footwear", 3400, 1500, "22"],
      ["Wireless Earbuds", "ELC-EAR-200", "0001111000060", "Electronics", 5999, 3000, "18"],
      ["USB-C Charger 30W", "ELC-CHG-201", "0001111000070", "Electronics", 2499, 1000, "50"],
      ["Ceramic Mug", "HOM-MUG-300", "0001111000080", "Home & Kitchen", 999, 400, "60"],
      ["Scented Candle", "HOM-CND-301", "0001111000090", "Home & Kitchen", 1650, 700, "35"],
      ["Leather Belt", "ACC-BLT-011", "0001111000100", "Accessories", 2700, 1200, "20"],
    ];
    for (const [name, sku, barcode, category, priceCents, costCents, stock] of simpleProducts) {
      await client.query(
        `INSERT INTO products (organization_id, category_id, type, name, sku, barcode, price_cents, cost_cents, stock_quantity)
         VALUES ($1, $2, 'physical', $3, $4, $5, $6, $7, $8)`,
        [orgId, categoryIds[category], name, sku, barcode, priceCents, costCents, Number(stock)]
      );
    }

    const sneaker = await client.query(`SELECT id FROM products WHERE sku = 'FTW-SNK-100'`);
    await client.query(
      `INSERT INTO product_variants (product_id, name, sku, barcode, price_cents, stock_quantity) VALUES
       ($1, 'US 8', 'FTW-SNK-100-8', '0001111000041', 7900, 6),
       ($1, 'US 9', 'FTW-SNK-100-9', '0001111000042', 7900, 8),
       ($1, 'US 10', 'FTW-SNK-100-10', '0001111000043', 7900, 3)`,
      [sneaker.rows[0].id]
    );

    const giftWrapGroup = await client.query(
      `INSERT INTO modifier_groups (organization_id, name, selection_type, is_required, min_selections, max_selections)
       VALUES ($1, 'Gift Wrap', 'single', false, 0, 1) RETURNING id`,
      [orgId]
    );
    const giftWrapOptions = await client.query(
      `INSERT INTO modifier_options (modifier_group_id, name, price_delta_cents, sort_order) VALUES
       ($1, 'None', 0, 0),
       ($1, 'Standard Wrap', 200, 1),
       ($1, 'Premium Wrap', 500, 2)
       RETURNING id`,
      [giftWrapGroup.rows[0].id]
    );
    const mug = await client.query(`SELECT id FROM products WHERE sku = 'HOM-MUG-300'`);
    const candle = await client.query(`SELECT id FROM products WHERE sku = 'HOM-CND-301'`);
    await client.query(
      `INSERT INTO product_modifier_groups (product_id, modifier_group_id) VALUES ($1, $3), ($2, $3)`,
      [mug.rows[0].id, candle.rows[0].id, giftWrapGroup.rows[0].id]
    );

    const customerRows: Array<[string, string, string, number]> = [
      ["Amara Okafor", "555-0101", "amara@example.com", 320],
      ["Liam Chen", "555-0102", "liam@example.com", 45],
      ["Sofia Ramirez", "555-0103", "sofia@example.com", 1120],
      ["Noah Patel", "555-0104", "noah@example.com", 0],
    ];
    for (const [name, phone, email, points] of customerRows) {
      await client.query(
        `INSERT INTO customers (organization_id, full_name, phone, email, loyalty_points)
         VALUES ($1, $2, $3, $4, $5)`,
        [orgId, name, phone, email, points]
      );
    }

    await client.query("COMMIT");
    console.log("Seed complete.");
    console.log(`Organization: ${orgId}`);
    console.log(`Store: ${storeId}`);
    console.log("Login: owner@omnipos.demo / OwnerPass123! (PIN 1234)");
    console.log("Login: cashier@omnipos.demo / CashierPass123! (PIN 4321)");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
