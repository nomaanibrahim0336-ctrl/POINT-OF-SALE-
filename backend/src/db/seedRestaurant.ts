import * as argon2 from "argon2";
import { pool } from "./pool";

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const org = await client.query(
      `INSERT INTO organizations (name, legal_name, business_type, default_currency)
       VALUES ($1, $2, 'restaurant', 'USD') RETURNING id`,
      ["OmniPOS Demo Bistro", "OmniPOS Demo Bistro LLC"]
    );
    const orgId = org.rows[0].id;

    const store = await client.query(
      `INSERT INTO stores (organization_id, name, code, address, phone, email, default_tax_rate)
       VALUES ($1, 'Main Dining Room', 'BISTRO', $2, '555-020-0000', 'bistro@example.com', 0.08) RETURNING id`,
      [orgId, JSON.stringify({ line1: "45 Culinary Ave", city: "Springfield", country: "US" })]
    );
    const storeId = store.rows[0].id;

    const ownerRole = await client.query(
      `INSERT INTO roles (organization_id, name, permissions, is_system_role) VALUES ($1, 'Owner', $2, true) RETURNING id`,
      [orgId, JSON.stringify(["*"])]
    );
    const serverRole = await client.query(
      `INSERT INTO roles (organization_id, name, permissions, is_system_role) VALUES ($1, 'Server', $2, true) RETURNING id`,
      [orgId, JSON.stringify(["pos.create_order", "pos.apply_discount", "customers.view"])]
    );

    const ownerPasswordHash = await argon2.hash("BistroOwner123!");
    const ownerPinHash = await argon2.hash("1234");
    await client.query(
      `INSERT INTO users (organization_id, full_name, display_name, email, password_hash, pin_hash, role_id)
       VALUES ($1, 'Bistro Owner', 'Owner', 'owner@omnipos-bistro.demo', $2, $3, $4)`,
      [orgId, ownerPasswordHash, ownerPinHash, ownerRole.rows[0].id]
    );
    const serverPasswordHash = await argon2.hash("BistroServer123!");
    const serverPinHash = await argon2.hash("5678");
    await client.query(
      `INSERT INTO users (organization_id, full_name, display_name, email, password_hash, pin_hash, role_id)
       VALUES ($1, 'Demo Server', 'Server', 'server@omnipos-bistro.demo', $2, $3, $4)`,
      [orgId, serverPasswordHash, serverPinHash, serverRole.rows[0].id]
    );

    const categoryNames = ["Appetizers", "Mains", "Drinks", "Desserts"];
    const categoryIds: Record<string, string> = {};
    for (const name of categoryNames) {
      const res = await client.query(`INSERT INTO categories (organization_id, name) VALUES ($1, $2) RETURNING id`, [
        orgId,
        name,
      ]);
      categoryIds[name] = res.rows[0].id;
    }

    const products: Array<[string, string, string, number]> = [
      ["Calamari", "Appetizers", "APP-CAL", 1200],
      ["Bruschetta", "Appetizers", "APP-BRU", 900],
      ["Grilled Salmon", "Mains", "MAIN-SAL", 2400],
      ["Ribeye Steak", "Mains", "MAIN-RIB", 3200],
      ["Margherita Pizza", "Mains", "MAIN-PIZ", 1600],
      ["House Lemonade", "Drinks", "DRK-LEM", 450],
      ["Espresso", "Drinks", "DRK-ESP", 350],
      ["Tiramisu", "Desserts", "DES-TIR", 850],
    ];
    const productIds: Record<string, string> = {};
    for (const [name, category, sku, priceCents] of products) {
      const res = await client.query(
        `INSERT INTO products (organization_id, category_id, type, name, sku, price_cents, cost_cents, track_inventory, stock_quantity)
         VALUES ($1, $2, 'physical', $3, $4, $5, $6, false, 0) RETURNING id`,
        [orgId, categoryIds[category], name, sku, priceCents, Math.round(priceCents * 0.35)]
      );
      productIds[name] = res.rows[0].id;
    }

    const donenessGroup = await client.query(
      `INSERT INTO modifier_groups (organization_id, name, selection_type, is_required, min_selections, max_selections)
       VALUES ($1, 'Doneness', 'single', true, 1, 1) RETURNING id`,
      [orgId]
    );
    await client.query(
      `INSERT INTO modifier_options (modifier_group_id, name, price_delta_cents, sort_order) VALUES
       ($1, 'Rare', 0, 0), ($1, 'Medium Rare', 0, 1), ($1, 'Medium', 0, 2), ($1, 'Well Done', 0, 3)`,
      [donenessGroup.rows[0].id]
    );
    await client.query(`INSERT INTO product_modifier_groups (product_id, modifier_group_id) VALUES ($1, $2)`, [
      productIds["Ribeye Steak"],
      donenessGroup.rows[0].id,
    ]);

    const sauceGroup = await client.query(
      `INSERT INTO modifier_groups (organization_id, name, selection_type, is_required, min_selections, max_selections)
       VALUES ($1, 'Extra Sauce', 'single', false, 0, 1) RETURNING id`,
      [orgId]
    );
    await client.query(
      `INSERT INTO modifier_options (modifier_group_id, name, price_delta_cents, sort_order) VALUES
       ($1, 'None', 0, 0), ($1, 'Extra Marinara', 150, 1), ($1, 'Extra Pesto', 200, 2)`,
      [sauceGroup.rows[0].id]
    );
    await client.query(`INSERT INTO product_modifier_groups (product_id, modifier_group_id) VALUES ($1, $2)`, [
      productIds["Margherita Pizza"],
      sauceGroup.rows[0].id,
    ]);

    const tableLayout: Array<[string, number, number, number, string]> = [
      ["T1", 2, 40, 40, "round"],
      ["T2", 2, 180, 40, "round"],
      ["T3", 4, 320, 40, "square"],
      ["T4", 4, 40, 180, "square"],
      ["T5", 6, 180, 180, "rectangle"],
      ["T6", 6, 380, 180, "rectangle"],
    ];
    for (const [label, seats, posX, posY, shape] of tableLayout) {
      await client.query(
        `INSERT INTO restaurant_tables (organization_id, store_id, label, seats, pos_x, pos_y, shape)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [orgId, storeId, label, seats, posX, posY, shape]
      );
    }

    await client.query("COMMIT");
    console.log("Restaurant demo seed complete.");
    console.log(`Organization: ${orgId}`);
    console.log(`Store: ${storeId}`);
    console.log("Login: owner@omnipos-bistro.demo / BistroOwner123! (PIN 1234)");
    console.log("Login: server@omnipos-bistro.demo / BistroServer123! (PIN 5678)");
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
