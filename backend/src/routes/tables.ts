import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

interface LineInput {
  productId: string;
  variantId?: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  discountPercent?: number;
  note?: string;
  course?: "appetizer" | "main" | "dessert" | "drink";
  modifiers?: Array<{ modifierOptionId: string; name: string; priceDeltaCents: number }>;
}

async function recomputeOrderTotals(client: any, orderId: string, taxRate: number) {
  const lines = await client.query(
    `SELECT oli.*, COALESCE(SUM(olm.price_delta_cents), 0) AS modifier_total
     FROM order_line_items oli
     LEFT JOIN order_line_modifiers olm ON olm.order_line_item_id = oli.id
     WHERE oli.order_id = $1
     GROUP BY oli.id`,
    [orderId]
  );
  let subtotalCents = 0;
  let discountTotalCents = 0;
  for (const line of lines.rows) {
    const gross = (Number(line.unit_price_cents) + Number(line.modifier_total)) * line.quantity;
    const discount = line.discount_percent ? Math.round(gross * (Number(line.discount_percent) / 100)) : 0;
    subtotalCents += gross;
    discountTotalCents += discount;
  }
  const preTax = subtotalCents - discountTotalCents;
  const taxTotalCents = Math.round(preTax * taxRate);
  const grandTotalCents = preTax + taxTotalCents;

  const { rows } = await client.query(
    `UPDATE orders SET subtotal_cents = $1, discount_total_cents = $2, tax_total_cents = $3, grand_total_cents = $4, updated_at = now()
     WHERE id = $5 RETURNING *`,
    [subtotalCents, discountTotalCents, taxTotalCents, grandTotalCents, orderId]
  );
  return rows[0];
}

export default async function tableRoutes(fastify: FastifyInstance) {
  fastify.get<{ Querystring: { storeId: string } }>(
    "/api/v1/tables",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { storeId } = request.query;
      if (!storeId) throw new HttpError(400, "bad_request", "storeId query param is required");

      const tables = await pool.query(
        `SELECT * FROM restaurant_tables WHERE organization_id = $1 AND store_id = $2 AND deleted_at IS NULL ORDER BY label`,
        [orgId, storeId]
      );
      const tableIds = tables.rows.map((t) => t.id);
      let activeSessionByTable: Record<string, any> = {};
      if (tableIds.length > 0) {
        const sessions = await pool.query(
          `SELECT ts.*, o.grand_total_cents, o.status AS order_status, o.order_number
           FROM table_sessions ts LEFT JOIN orders o ON o.id = ts.order_id
           WHERE ts.table_id = ANY($1) AND ts.closed_at IS NULL`,
          [tableIds]
        );
        for (const s of sessions.rows) activeSessionByTable[s.table_id] = s;
      }
      return { data: tables.rows.map((t) => ({ ...t, activeSession: activeSessionByTable[t.id] ?? null })) };
    }
  );

  fastify.post<{ Body: { storeId: string; label: string; seats?: number; posX?: number; posY?: number; shape?: string } }>(
    "/api/v1/tables",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const orgId = request.authUser!.organizationId;
      const { storeId, label, seats = 2, posX = 0, posY = 0, shape = "square" } = request.body;
      if (!storeId || !label) throw new HttpError(400, "bad_request", "storeId and label are required");
      const { rows } = await pool.query(
        `INSERT INTO restaurant_tables (organization_id, store_id, label, seats, pos_x, pos_y, shape)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [orgId, storeId, label, seats, posX, posY, shape]
      );
      reply.code(201);
      return rows[0];
    }
  );

  fastify.put<{ Body: { status: string } }>(
    "/api/v1/tables/:id",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { status } = request.body;
      const { rows } = await pool.query(
        `UPDATE restaurant_tables SET status = $1, updated_at = now()
         WHERE id = $2 AND organization_id = $3 RETURNING *`,
        [status, id, request.authUser!.organizationId]
      );
      if (!rows[0]) throw new HttpError(404, "not_found", "Table not found");
      return rows[0];
    }
  );

  fastify.get("/api/v1/tables/:id/sessions", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const { rows } = await pool.query(
      `SELECT * FROM table_sessions WHERE table_id = $1 ORDER BY opened_at DESC LIMIT 50`,
      [id]
    );
    return { data: rows };
  });

  fastify.post<{ Body: { guestCount?: number } }>(
    "/api/v1/tables/:id/sessions",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { guestCount = 1 } = request.body ?? {};
      const orgId = request.authUser!.organizationId;

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const tableRes = await client.query(
          `SELECT * FROM restaurant_tables WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
          [id, orgId]
        );
        if (!tableRes.rows[0]) throw new HttpError(404, "not_found", "Table not found");
        if (tableRes.rows[0].status === "occupied") {
          throw new HttpError(409, "invalid_state", "Table already has an active session");
        }

        const sessionRes = await client.query(
          `INSERT INTO table_sessions (table_id, server_user_id, guest_count) VALUES ($1, $2, $3) RETURNING *`,
          [id, request.authUser!.userId, guestCount]
        );
        await client.query(`UPDATE restaurant_tables SET status = 'occupied', updated_at = now() WHERE id = $1`, [id]);
        await client.query("COMMIT");
        reply.code(201);
        return sessionRes.rows[0];
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  );

  fastify.post<{ Body: { toTableId: string } }>(
    "/api/v1/tables/:id/transfer",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { toTableId } = request.body;
      const orgId = request.authUser!.organizationId;
      if (!toTableId) throw new HttpError(400, "bad_request", "toTableId is required");

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const targetRes = await client.query(
          `SELECT * FROM restaurant_tables WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
          [toTableId, orgId]
        );
        if (!targetRes.rows[0]) throw new HttpError(404, "not_found", "Destination table not found");
        if (targetRes.rows[0].status !== "available") {
          throw new HttpError(409, "invalid_state", "Destination table is not available");
        }
        const sessionRes = await client.query(
          `SELECT * FROM table_sessions WHERE table_id = $1 AND closed_at IS NULL FOR UPDATE`,
          [id]
        );
        const session = sessionRes.rows[0];
        if (!session) throw new HttpError(404, "not_found", "No active session on this table");

        await client.query(`UPDATE table_sessions SET table_id = $1 WHERE id = $2`, [toTableId, session.id]);
        await client.query(`UPDATE restaurant_tables SET status = 'occupied', updated_at = now() WHERE id = $1`, [
          toTableId,
        ]);
        await client.query(`UPDATE restaurant_tables SET status = 'available', updated_at = now() WHERE id = $1`, [
          id,
        ]);
        await client.query("COMMIT");
        return { success: true };
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  );

  // Adds items to the table's tab: creates the order on first call, appends
  // line items and recomputes totals on subsequent calls (multi-round ordering).
  fastify.post<{ Body: { customerId?: string; lines: LineInput[] } }>(
    "/api/v1/table-sessions/:id/order",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { id: sessionId } = request.params as { id: string };
      const { customerId, lines } = request.body;
      const orgId = request.authUser!.organizationId;
      if (!lines || lines.length === 0) throw new HttpError(400, "bad_request", "At least one line item is required");

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const sessionRes = await client.query(
          `SELECT ts.*, rt.store_id FROM table_sessions ts
           JOIN restaurant_tables rt ON rt.id = ts.table_id
           WHERE ts.id = $1 AND rt.organization_id = $2 FOR UPDATE`,
          [sessionId, orgId]
        );
        const session = sessionRes.rows[0];
        if (!session) throw new HttpError(404, "not_found", "Table session not found");
        if (session.closed_at) throw new HttpError(409, "invalid_state", "This table session is closed");

        const storeRes = await client.query(`SELECT default_tax_rate FROM stores WHERE id = $1`, [session.store_id]);
        const taxRate = Number(storeRes.rows[0].default_tax_rate);

        let orderId = session.order_id;
        if (!orderId) {
          await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [session.store_id]);
          const seqRes = await client.query(
            `SELECT COALESCE(MAX(order_number), 1000) + 1 AS next_number FROM orders WHERE store_id = $1`,
            [session.store_id]
          );
          const orderRes = await client.query(
            `INSERT INTO orders (organization_id, store_id, order_number, customer_id, staff_user_id, status, table_session_id)
             VALUES ($1, $2, $3, $4, $5, 'pending', $6) RETURNING id`,
            [orgId, session.store_id, seqRes.rows[0].next_number, customerId ?? null, request.authUser!.userId, sessionId]
          );
          orderId = orderRes.rows[0].id;
          await client.query(`UPDATE table_sessions SET order_id = $1 WHERE id = $2`, [orderId, sessionId]);
        }

        for (const line of lines) {
          const lineRes = await client.query(
            `INSERT INTO order_line_items (order_id, product_id, variant_id, name, quantity, unit_price_cents, discount_percent, note, course)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
            [
              orderId,
              line.productId,
              line.variantId ?? null,
              line.name,
              line.quantity,
              line.unitPriceCents,
              line.discountPercent ?? 0,
              line.note ?? null,
              line.course ?? "main",
            ]
          );
          for (const mod of line.modifiers ?? []) {
            await client.query(
              `INSERT INTO order_line_modifiers (order_line_item_id, modifier_option_id, name, price_delta_cents)
               VALUES ($1, $2, $3, $4)`,
              [lineRes.rows[0].id, mod.modifierOptionId, mod.name, mod.priceDeltaCents]
            );
          }
        }

        const order = await recomputeOrderTotals(client, orderId, taxRate);
        await client.query("COMMIT");
        reply.code(201);
        return order;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  );

  fastify.get("/api/v1/table-sessions/:id", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const sessionRes = await pool.query(
      `SELECT ts.*, rt.label AS table_label FROM table_sessions ts
       JOIN restaurant_tables rt ON rt.id = ts.table_id WHERE ts.id = $1`,
      [id]
    );
    if (!sessionRes.rows[0]) throw new HttpError(404, "not_found", "Table session not found");
    const session = sessionRes.rows[0];
    if (!session.order_id) return { ...session, order: null };

    const orderRes = await pool.query(`SELECT * FROM orders WHERE id = $1`, [session.order_id]);
    const lines = await pool.query(
      `SELECT * FROM order_line_items WHERE order_id = $1 ORDER BY created_at`,
      [session.order_id]
    );
    const lineIds = lines.rows.map((l) => l.id);
    let modifiersByLine: Record<string, any[]> = {};
    if (lineIds.length > 0) {
      const mods = await pool.query(`SELECT * FROM order_line_modifiers WHERE order_line_item_id = ANY($1)`, [
        lineIds,
      ]);
      for (const m of mods.rows) (modifiersByLine[m.order_line_item_id] ??= []).push(m);
    }
    return {
      ...session,
      order: {
        ...orderRes.rows[0],
        lines: lines.rows.map((l) => ({ ...l, modifiers: modifiersByLine[l.id] ?? [] })),
      },
    };
  });

  fastify.post(
    "/api/v1/table-sessions/:id/send-to-kitchen",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const sessionRes = await pool.query(`SELECT order_id FROM table_sessions WHERE id = $1`, [id]);
      const orderId = sessionRes.rows[0]?.order_id;
      if (!orderId) throw new HttpError(404, "not_found", "No order on this table session yet");

      const { rows } = await pool.query(
        `UPDATE order_line_items SET kitchen_status = 'sent', sent_to_kitchen_at = now()
         WHERE order_id = $1 AND kitchen_status = 'pending' RETURNING *`,
        [orderId]
      );
      return { data: rows };
    }
  );

  fastify.post<{ Body: { closeTable?: boolean } }>(
    "/api/v1/table-sessions/:id/close",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const orgId = request.authUser!.organizationId;

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const sessionRes = await client.query(
          `SELECT ts.*, rt.organization_id FROM table_sessions ts
           JOIN restaurant_tables rt ON rt.id = ts.table_id WHERE ts.id = $1 FOR UPDATE`,
          [id]
        );
        const session = sessionRes.rows[0];
        if (!session || session.organization_id !== orgId) throw new HttpError(404, "not_found", "Session not found");

        if (session.order_id) {
          const orderRes = await client.query(`SELECT payment_status FROM orders WHERE id = $1`, [session.order_id]);
          if (orderRes.rows[0].payment_status !== "paid") {
            throw new HttpError(409, "invalid_state", "Order must be fully paid before closing the table");
          }
        }

        await client.query(`UPDATE table_sessions SET closed_at = now() WHERE id = $1`, [id]);
        await client.query(`UPDATE restaurant_tables SET status = 'dirty', updated_at = now() WHERE id = $1`, [
          session.table_id,
        ]);
        await client.query("COMMIT");
        return { success: true };
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  );

  // Kitchen Display System feed: all not-yet-served items sent to the kitchen, grouped by order/table.
  fastify.get<{ Querystring: { storeId: string } }>(
    "/api/v1/kitchen/orders",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { storeId } = request.query;
      if (!storeId) throw new HttpError(400, "bad_request", "storeId query param is required");

      const { rows } = await pool.query(
        `SELECT oli.id, oli.order_id, oli.name, oli.quantity, oli.course, oli.kitchen_status, oli.sent_to_kitchen_at, oli.note,
                o.order_number, rt.label AS table_label
         FROM order_line_items oli
         JOIN orders o ON o.id = oli.order_id
         LEFT JOIN table_sessions ts ON ts.id = o.table_session_id
         LEFT JOIN restaurant_tables rt ON rt.id = ts.table_id
         WHERE o.organization_id = $1 AND o.store_id = $2 AND oli.kitchen_status IN ('sent', 'preparing', 'ready')
         ORDER BY oli.sent_to_kitchen_at ASC`,
        [orgId, storeId]
      );
      return { data: rows };
    }
  );

  fastify.put<{ Body: { status: string } }>(
    "/api/v1/order-line-items/:id/kitchen-status",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { status } = request.body;
      if (!["preparing", "ready", "served"].includes(status)) {
        throw new HttpError(400, "bad_request", "status must be preparing, ready, or served");
      }
      const { rows } = await pool.query(
        `UPDATE order_line_items SET kitchen_status = $1 WHERE id = $2 RETURNING *`,
        [status, id]
      );
      if (!rows[0]) throw new HttpError(404, "not_found", "Line item not found");
      return rows[0];
    }
  );
}
