import * as argon2 from "argon2";
import { pool } from "./pool";

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const org = await client.query(
      `INSERT INTO organizations (name, legal_name, business_type, default_currency)
       VALUES ($1, $2, 'repair', 'USD') RETURNING id`,
      ["OmniPOS Demo Repair Shop", "OmniPOS Demo Repair Shop LLC"]
    );
    const orgId = org.rows[0].id;

    const store = await client.query(
      `INSERT INTO stores (organization_id, name, code, address, phone, email, default_tax_rate)
       VALUES ($1, 'Main Repair Bench', 'REPAIR', $2, '555-040-0000', 'repair@example.com', 0.08) RETURNING id`,
      [orgId, JSON.stringify({ line1: "12 Circuit Row", city: "Springfield", country: "US" })]
    );
    const storeId = store.rows[0].id;

    const ownerRole = await client.query(
      `INSERT INTO roles (organization_id, name, permissions, is_system_role) VALUES ($1, 'Owner', $2, true) RETURNING id`,
      [orgId, JSON.stringify(["*"])]
    );
    const technicianRole = await client.query(
      `INSERT INTO roles (organization_id, name, permissions, is_system_role) VALUES ($1, 'Technician', $2, true) RETURNING id`,
      [orgId, JSON.stringify(["pos.create_order", "inventory.view", "customers.view"])]
    );

    const ownerPasswordHash = await argon2.hash("RepairOwner123!");
    const ownerPinHash = await argon2.hash("1234");
    await client.query(
      `INSERT INTO users (organization_id, full_name, display_name, email, password_hash, pin_hash, role_id)
       VALUES ($1, 'Repair Owner', 'Owner', 'owner@omnipos-repair.demo', $2, $3, $4)`,
      [orgId, ownerPasswordHash, ownerPinHash, ownerRole.rows[0].id]
    );
    const techPasswordHash = await argon2.hash("TechPass123!");
    const techPinHash = await argon2.hash("3001");
    await client.query(
      `INSERT INTO users (organization_id, full_name, display_name, email, password_hash, pin_hash, role_id)
       VALUES ($1, 'Demo Technician', 'Technician', 'tech@omnipos-repair.demo', $2, $3, $4)`,
      [orgId, techPasswordHash, techPinHash, technicianRole.rows[0].id]
    );

    const categoryNames = ["Diagnostics & Labor", "Parts"];
    const categoryIds: Record<string, string> = {};
    for (const name of categoryNames) {
      const res = await client.query(`INSERT INTO categories (organization_id, name) VALUES ($1, $2) RETURNING id`, [
        orgId,
        name,
      ]);
      categoryIds[name] = res.rows[0].id;
    }

    const services: Array<[string, string, number]> = [
      ["Diagnostic Fee", "RPR-DIAG", 2500],
      ["Screen Repair Labor", "RPR-SCRN-LBR", 4000],
      ["Battery Replacement Labor", "RPR-BATT-LBR", 3000],
      ["Water Damage Treatment", "RPR-WATR", 6000],
    ];
    for (const [name, sku, priceCents] of services) {
      await client.query(
        `INSERT INTO products (organization_id, category_id, type, name, sku, price_cents, cost_cents, track_inventory, stock_quantity)
         VALUES ($1, $2, 'service', $3, $4, $5, 0, false, 0)`,
        [orgId, categoryIds["Diagnostics & Labor"], name, sku, priceCents]
      );
    }

    const parts: Array<[string, string, number, number, number]> = [
      ["iPhone Screen (Original)", "RPR-PART-SCRN-O", 12000, 6000, 15],
      ["iPhone Screen (Aftermarket)", "RPR-PART-SCRN-A", 6000, 2500, 25],
      ["Phone Battery", "RPR-PART-BATT", 3500, 1500, 30],
      ["Charging Port Assembly", "RPR-PART-PORT", 2000, 800, 20],
    ];
    for (const [name, sku, priceCents, costCents, stock] of parts) {
      await client.query(
        `INSERT INTO products (organization_id, category_id, type, name, sku, price_cents, cost_cents, track_inventory, stock_quantity, low_stock_threshold)
         VALUES ($1, $2, 'physical', $3, $4, $5, $6, true, $7, 5)`,
        [orgId, categoryIds["Parts"], name, sku, priceCents, costCents, stock]
      );
    }

    const customerRows: Array<[string, string, string]> = [
      ["Dana Kim", "555-0301", "dana@example.com"],
      ["Theo Brooks", "555-0302", "theo@example.com"],
    ];
    for (const [name, phone, email] of customerRows) {
      await client.query(`INSERT INTO customers (organization_id, full_name, phone, email) VALUES ($1, $2, $3, $4)`, [
        orgId,
        name,
        phone,
        email,
      ]);
    }

    await client.query("COMMIT");
    console.log("Repair shop demo seed complete.");
    console.log(`Organization: ${orgId}`);
    console.log(`Store: ${storeId}`);
    console.log("Login: owner@omnipos-repair.demo / RepairOwner123! (PIN 1234)");
    console.log("Login: tech@omnipos-repair.demo / TechPass123! (PIN 3001)");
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
