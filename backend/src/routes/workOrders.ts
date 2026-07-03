import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";
import { recomputeOrderTotals } from "../utils/orderTotals";

interface LineInput {
  productId: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  note?: string;
}

const STATUSES = [
  "checked_in",
  "diagnosing",
  "awaiting_parts",
  "in_progress",
  "ready_for_pickup",
  "delivered",
  "no_fix",
];

export default async function workOrderRoutes(fastify: FastifyInstance) {
  fastify.get<{ Querystring: { storeId: string; status?: string } }>(
    "/api/v1/work-orders",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { storeId, status } = request.query;
      if (!storeId) throw new HttpError(400, "bad_request", "storeId query param is required");

      const params: any[] = [orgId, storeId];
      let where = "w.organization_id = $1 AND w.store_id = $2";
      if (status) {
        params.push(status);
        where += ` AND w.status = $${params.length}`;
      }
      const { rows } = await pool.query(
        `SELECT w.*, c.full_name AS customer_name, o.grand_total_cents, o.payment_status
         FROM work_orders w
         LEFT JOIN customers c ON c.id = w.customer_id
         LEFT JOIN orders o ON o.id = w.order_id
         WHERE ${where}
         ORDER BY w.created_at DESC`,
        params
      );
      return { data: rows };
    }
  );

  fastify.get("/api/v1/work-orders/:id", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const orgId = request.authUser!.organizationId;

    const woRes = await pool.query(
      `SELECT w.*, c.full_name AS customer_name FROM work_orders w
       LEFT JOIN customers c ON c.id = w.customer_id
       WHERE w.id = $1 AND w.organization_id = $2`,
      [id, orgId]
    );
    const wo = woRes.rows[0];
    if (!wo) throw new HttpError(404, "not_found", "Work order not found");

    const history = await pool.query(
      `SELECT * FROM work_order_status_history WHERE work_order_id = $1 ORDER BY changed_at`,
      [id]
    );

    if (!wo.order_id) return { ...wo, statusHistory: history.rows, order: null };

    const orderRes = await pool.query(`SELECT * FROM orders WHERE id = $1`, [wo.order_id]);
    const lines = await pool.query(`SELECT * FROM order_line_items WHERE order_id = $1 ORDER BY created_at`, [
      wo.order_id,
    ]);
    const payments = await pool.query(`SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at`, [wo.order_id]);
    return {
      ...wo,
      statusHistory: history.rows,
      order: { ...orderRes.rows[0], lines: lines.rows, payments: payments.rows },
    };
  });

  fastify.post<{
    Body: {
      storeId: string;
      customerId?: string;
      deviceType: string;
      brand?: string;
      model?: string;
      serialNumber?: string;
      conditionNotes?: string;
      accessories?: string;
      problemDescription?: string;
      estimatedCompletionAt?: string;
    };
  }>("/api/v1/work-orders", { onRequest: [fastify.authenticate] }, async (request, reply) => {
    const orgId = request.authUser!.organizationId;
    const {
      storeId,
      customerId,
      deviceType,
      brand,
      model,
      serialNumber,
      conditionNotes,
      accessories,
      problemDescription,
      estimatedCompletionAt,
    } = request.body;
    if (!storeId || !deviceType) throw new HttpError(400, "bad_request", "storeId and deviceType are required");

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`wo-${storeId}`]);
      const seqRes = await client.query(
        `SELECT COALESCE(MAX(ticket_number), 5000) + 1 AS next_number FROM work_orders WHERE store_id = $1`,
        [storeId]
      );
      const ticketNumber = seqRes.rows[0].next_number;

      const woRes = await client.query(
        `INSERT INTO work_orders (organization_id, store_id, ticket_number, customer_id, device_type, brand, model,
                                   serial_number, condition_notes, accessories, problem_description, estimated_completion_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
        [
          orgId,
          storeId,
          ticketNumber,
          customerId ?? null,
          deviceType,
          brand ?? null,
          model ?? null,
          serialNumber ?? null,
          conditionNotes ?? null,
          accessories ?? null,
          problemDescription ?? null,
          estimatedCompletionAt ?? null,
        ]
      );
      const wo = woRes.rows[0];
      await client.query(
        `INSERT INTO work_order_status_history (work_order_id, status) VALUES ($1, 'checked_in')`,
        [wo.id]
      );

      await client.query("COMMIT");
      reply.code(201);
      return wo;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  });

  fastify.put<{ Body: { status?: string; estimatedCompletionAt?: string } }>(
    "/api/v1/work-orders/:id",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const orgId = request.authUser!.organizationId;
      const { status, estimatedCompletionAt } = request.body;
      if (status && !STATUSES.includes(status)) {
        throw new HttpError(400, "bad_request", `status must be one of: ${STATUSES.join(", ")}`);
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const { rows } = await client.query(
          `UPDATE work_orders SET
             status = COALESCE($3, status),
             estimated_completion_at = COALESCE($4, estimated_completion_at),
             updated_at = now()
           WHERE id = $1 AND organization_id = $2 RETURNING *`,
          [id, orgId, status, estimatedCompletionAt]
        );
        if (!rows[0]) throw new HttpError(404, "not_found", "Work order not found");
        if (status) {
          await client.query(`INSERT INTO work_order_status_history (work_order_id, status) VALUES ($1, $2)`, [
            id,
            status,
          ]);
        }
        await client.query("COMMIT");
        return rows[0];
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  );

  // Adds parts/labor line items to the work order's bill: creates the order on
  // the first call, appends + recomputes totals on subsequent calls (as
  // diagnosis progresses and parts are identified).
  fastify.post<{ Body: { lines: LineInput[] } }>(
    "/api/v1/work-orders/:id/items",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { lines } = request.body;
      const orgId = request.authUser!.organizationId;
      if (!lines || lines.length === 0) throw new HttpError(400, "bad_request", "At least one line item is required");

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const woRes = await client.query(
          `SELECT * FROM work_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
          [id, orgId]
        );
        const wo = woRes.rows[0];
        if (!wo) throw new HttpError(404, "not_found", "Work order not found");

        const storeRes = await client.query(`SELECT default_tax_rate FROM stores WHERE id = $1`, [wo.store_id]);
        const taxRate = Number(storeRes.rows[0].default_tax_rate);

        let orderId = wo.order_id;
        if (!orderId) {
          await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [wo.store_id]);
          const seqRes = await client.query(
            `SELECT COALESCE(MAX(order_number), 1000) + 1 AS next_number FROM orders WHERE store_id = $1`,
            [wo.store_id]
          );
          const orderRes = await client.query(
            `INSERT INTO orders (organization_id, store_id, order_number, customer_id, staff_user_id, status, work_order_id)
             VALUES ($1, $2, $3, $4, $5, 'pending', $6) RETURNING id`,
            [orgId, wo.store_id, seqRes.rows[0].next_number, wo.customer_id, request.authUser!.userId, id]
          );
          orderId = orderRes.rows[0].id;
          await client.query(`UPDATE work_orders SET order_id = $1 WHERE id = $2`, [orderId, id]);
        }

        for (const line of lines) {
          await client.query(
            `INSERT INTO order_line_items (order_id, product_id, name, quantity, unit_price_cents, note)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [orderId, line.productId, line.name, line.quantity, line.unitPriceCents, line.note ?? null]
          );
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
}
