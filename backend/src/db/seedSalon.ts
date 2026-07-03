import * as argon2 from "argon2";
import { pool } from "./pool";

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const org = await client.query(
      `INSERT INTO organizations (name, legal_name, business_type, default_currency)
       VALUES ($1, $2, 'salon', 'USD') RETURNING id`,
      ["OmniPOS Demo Salon", "OmniPOS Demo Salon LLC"]
    );
    const orgId = org.rows[0].id;

    const store = await client.query(
      `INSERT INTO stores (organization_id, name, code, address, phone, email, default_tax_rate)
       VALUES ($1, 'Main Salon', 'SALON', $2, '555-030-0000', 'salon@example.com', 0.08) RETURNING id`,
      [orgId, JSON.stringify({ line1: "88 Style Lane", city: "Springfield", country: "US" })]
    );
    const storeId = store.rows[0].id;

    const ownerRole = await client.query(
      `INSERT INTO roles (organization_id, name, permissions, is_system_role) VALUES ($1, 'Owner', $2, true) RETURNING id`,
      [orgId, JSON.stringify(["*"])]
    );
    const stylistRole = await client.query(
      `INSERT INTO roles (organization_id, name, permissions, is_system_role) VALUES ($1, 'Stylist', $2, true) RETURNING id`,
      [orgId, JSON.stringify(["pos.create_order", "customers.view", "customers.edit"])]
    );

    const ownerPasswordHash = await argon2.hash("SalonOwner123!");
    const ownerPinHash = await argon2.hash("1234");
    const ownerRes = await client.query(
      `INSERT INTO users (organization_id, full_name, display_name, email, password_hash, pin_hash, role_id)
       VALUES ($1, 'Salon Owner', 'Owner', 'owner@omnipos-salon.demo', $2, $3, $4) RETURNING id`,
      [orgId, ownerPasswordHash, ownerPinHash, ownerRole.rows[0].id]
    );

    const stylistNames = ["Jamie Rivera", "Priya Nair"];
    const stylistUserIds: string[] = [];
    for (let i = 0; i < stylistNames.length; i++) {
      const passwordHash = await argon2.hash(`Stylist${i + 1}Pass!`);
      const pinHash = await argon2.hash(`200${i + 1}`);
      const res = await client.query(
        `INSERT INTO users (organization_id, full_name, display_name, email, password_hash, pin_hash, role_id)
         VALUES ($1, $2, $2, $3, $4, $5, $6) RETURNING id`,
        [
          orgId,
          stylistNames[i],
          `stylist${i + 1}@omnipos-salon.demo`,
          passwordHash,
          pinHash,
          stylistRole.rows[0].id,
        ]
      );
      stylistUserIds.push(res.rows[0].id);
    }

    await client.query(
      `INSERT INTO user_store_assignments (user_id, store_id) VALUES ($1, $2), ($3, $2), ($4, $2)`,
      [ownerRes.rows[0].id, storeId, stylistUserIds[0], stylistUserIds[1]]
    );

    const providerColors = ["#ff5c7a", "#2fd3c8"];
    const providerIds: string[] = [];
    for (let i = 0; i < stylistUserIds.length; i++) {
      const res = await client.query(
        `INSERT INTO service_providers (organization_id, user_id, title, color) VALUES ($1, $2, 'Stylist', $3) RETURNING id`,
        [orgId, stylistUserIds[i], providerColors[i]]
      );
      providerIds.push(res.rows[0].id);
    }

    const categoryNames = ["Hair Services", "Color Services", "Retail Products"];
    const categoryIds: Record<string, string> = {};
    for (const name of categoryNames) {
      const res = await client.query(`INSERT INTO categories (organization_id, name) VALUES ($1, $2) RETURNING id`, [
        orgId,
        name,
      ]);
      categoryIds[name] = res.rows[0].id;
    }

    const services: Array<[string, string, string, number, number]> = [
      ["Haircut & Style", "Hair Services", "SVC-CUT", 4500, 45],
      ["Blowout", "Hair Services", "SVC-BLW", 3000, 30],
      ["Root Touch-Up", "Color Services", "SVC-ROOT", 6500, 60],
      ["Full Color", "Color Services", "SVC-FULL", 9500, 90],
      ["Balayage", "Color Services", "SVC-BAL", 15000, 120],
    ];
    for (const [name, category, sku, priceCents, durationMinutes] of services) {
      await client.query(
        `INSERT INTO products (organization_id, category_id, type, name, sku, price_cents, cost_cents, track_inventory, stock_quantity, duration_minutes)
         VALUES ($1, $2, 'service', $3, $4, $5, 0, false, 0, $6)`,
        [orgId, categoryIds[category], name, sku, priceCents, durationMinutes]
      );
    }

    const retailProducts: Array<[string, string, number, number]> = [
      ["Shampoo", "SVC-SHMP", 2200, 25],
      ["Conditioner", "SVC-COND", 2400, 30],
      ["Styling Gel", "SVC-GEL", 1800, 20],
    ];
    for (const [name, sku, priceCents, stock] of retailProducts) {
      await client.query(
        `INSERT INTO products (organization_id, category_id, type, name, sku, price_cents, cost_cents, track_inventory, stock_quantity)
         VALUES ($1, $2, 'physical', $3, $4, $5, $6, true, $7)`,
        [orgId, categoryIds["Retail Products"], name, sku, priceCents, Math.round(priceCents * 0.4), stock]
      );
    }

    const customerRows: Array<[string, string, string, number]> = [
      ["Elena Cruz", "555-0201", "elena@example.com", 200],
      ["Marcus Webb", "555-0202", "marcus@example.com", 0],
    ];
    for (const [name, phone, email, points] of customerRows) {
      await client.query(
        `INSERT INTO customers (organization_id, full_name, phone, email, loyalty_points) VALUES ($1, $2, $3, $4, $5)`,
        [orgId, name, phone, email, points]
      );
    }

    await client.query("COMMIT");
    console.log("Salon demo seed complete.");
    console.log(`Organization: ${orgId}`);
    console.log(`Store: ${storeId}`);
    console.log("Login: owner@omnipos-salon.demo / SalonOwner123! (PIN 1234)");
    console.log("Login: stylist1@omnipos-salon.demo / Stylist1Pass! (PIN 2001)");
    console.log("Login: stylist2@omnipos-salon.demo / Stylist2Pass! (PIN 2002)");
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
