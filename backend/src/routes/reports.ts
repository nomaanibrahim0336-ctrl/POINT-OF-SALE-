import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

function parseDateRange(query: { from?: string; to?: string }) {
  const to = query.to ? new Date(query.to) : new Date();
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { from, to };
}

export default async function reportRoutes(fastify: FastifyInstance) {
  fastify.get<{ Querystring: { storeId?: string; from?: string; to?: string } }>(
    "/api/v1/reports/sales-summary",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { storeId, from, to } = request.query;
      if (!storeId) throw new HttpError(400, "bad_request", "storeId query param is required");
      const range = parseDateRange({ from, to });

      const { rows } = await pool.query(
        `SELECT
           COUNT(*) AS order_count,
           COALESCE(SUM(grand_total_cents), 0) AS gross_sales_cents,
           COALESCE(SUM(discount_total_cents), 0) AS discount_total_cents,
           COALESCE(SUM(tax_total_cents), 0) AS tax_total_cents,
           COALESCE(AVG(grand_total_cents), 0) AS average_order_cents
         FROM orders
         WHERE organization_id = $1 AND store_id = $2 AND status = 'paid'
           AND created_at BETWEEN $3 AND $4`,
        [orgId, storeId, range.from, range.to]
      );
      return { range, ...rows[0] };
    }
  );

  fastify.get<{ Querystring: { storeId?: string; from?: string; to?: string } }>(
    "/api/v1/reports/sales-by-product",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { storeId, from, to } = request.query;
      if (!storeId) throw new HttpError(400, "bad_request", "storeId query param is required");
      const range = parseDateRange({ from, to });

      const { rows } = await pool.query(
        `SELECT oli.product_id, oli.name,
                SUM(oli.quantity) AS units_sold,
                SUM(oli.unit_price_cents * oli.quantity) AS gross_cents
         FROM order_line_items oli
         JOIN orders o ON o.id = oli.order_id
         WHERE o.organization_id = $1 AND o.store_id = $2 AND o.status = 'paid'
           AND o.created_at BETWEEN $3 AND $4
         GROUP BY oli.product_id, oli.name
         ORDER BY gross_cents DESC`,
        [orgId, storeId, range.from, range.to]
      );
      return { range, data: rows };
    }
  );

  fastify.get<{ Querystring: { storeId?: string; from?: string; to?: string } }>(
    "/api/v1/reports/payment-methods",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { storeId, from, to } = request.query;
      if (!storeId) throw new HttpError(400, "bad_request", "storeId query param is required");
      const range = parseDateRange({ from, to });

      const { rows } = await pool.query(
        `SELECT p.method, COUNT(*) AS payment_count, SUM(p.amount_cents) AS total_cents
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         WHERE o.organization_id = $1 AND o.store_id = $2 AND p.status = 'completed'
           AND p.created_at BETWEEN $3 AND $4
         GROUP BY p.method`,
        [orgId, storeId, range.from, range.to]
      );
      return { range, data: rows };
    }
  );

  fastify.get<{ Querystring: { storeId?: string } }>(
    "/api/v1/reports/end-of-day",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { storeId } = request.query;
      if (!storeId) throw new HttpError(400, "bad_request", "storeId query param is required");
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const { rows } = await pool.query(
        `SELECT
           COUNT(*) AS order_count,
           COALESCE(SUM(grand_total_cents), 0) AS gross_sales_cents,
           COALESCE(SUM(tax_total_cents), 0) AS tax_total_cents
         FROM orders
         WHERE organization_id = $1 AND store_id = $2 AND status = 'paid' AND created_at >= $3`,
        [orgId, storeId, startOfDay]
      );
      const byMethod = await pool.query(
        `SELECT p.method, SUM(p.amount_cents) AS total_cents
         FROM payments p JOIN orders o ON o.id = p.order_id
         WHERE o.organization_id = $1 AND o.store_id = $2 AND p.created_at >= $3
         GROUP BY p.method`,
        [orgId, storeId, startOfDay]
      );
      return { date: startOfDay, summary: rows[0], byPaymentMethod: byMethod.rows };
    }
  );

  fastify.get("/api/v1/reports/low-stock", { onRequest: [fastify.authenticate] }, async (request) => {
    const orgId = request.authUser!.organizationId;
    const { rows } = await pool.query(
      `SELECT id, name, sku, stock_quantity, low_stock_threshold FROM products
       WHERE organization_id = $1 AND track_inventory = true AND deleted_at IS NULL
         AND stock_quantity <= low_stock_threshold
       ORDER BY stock_quantity ASC`,
      [orgId]
    );
    return { data: rows };
  });
}
