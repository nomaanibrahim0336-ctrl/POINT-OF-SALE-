import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

export default async function customerRoutes(fastify: FastifyInstance) {
  fastify.get<{ Querystring: { search?: string; limit?: string; offset?: string } }>(
    "/api/v1/customers",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { search, limit = "50", offset = "0" } = request.query;
      const params: any[] = [orgId];
      let where = "organization_id = $1 AND deleted_at IS NULL";
      if (search) {
        params.push(`%${search}%`);
        where += ` AND (full_name ILIKE $${params.length} OR phone ILIKE $${params.length} OR email ILIKE $${params.length})`;
      }
      params.push(Number(limit), Number(offset));
      const { rows } = await pool.query(
        `SELECT * FROM customers WHERE ${where} ORDER BY full_name LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );
      return { data: rows };
    }
  );

  fastify.post<{ Body: { fullName: string; email?: string; phone?: string } }>(
    "/api/v1/customers",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const orgId = request.authUser!.organizationId;
      const { fullName, email, phone } = request.body;
      if (!fullName) throw new HttpError(400, "bad_request", "fullName is required");
      const { rows } = await pool.query(
        `INSERT INTO customers (organization_id, full_name, email, phone) VALUES ($1, $2, $3, $4) RETURNING *`,
        [orgId, fullName, email ?? null, phone ?? null]
      );
      reply.code(201);
      return rows[0];
    }
  );

  fastify.get("/api/v1/customers/:id", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const { rows } = await pool.query(
      `SELECT * FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
      [id, request.authUser!.organizationId]
    );
    if (!rows[0]) throw new HttpError(404, "not_found", "Customer not found");
    return rows[0];
  });

  fastify.put<{ Body: Partial<{ fullName: string; email: string; phone: string }> }>(
    "/api/v1/customers/:id",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { fullName, email, phone } = request.body;
      const { rows } = await pool.query(
        `UPDATE customers SET
           full_name = COALESCE($3, full_name),
           email = COALESCE($4, email),
           phone = COALESCE($5, phone),
           updated_at = now()
         WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING *`,
        [id, request.authUser!.organizationId, fullName, email, phone]
      );
      if (!rows[0]) throw new HttpError(404, "not_found", "Customer not found");
      return rows[0];
    }
  );

  fastify.get("/api/v1/customers/:id/orders", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const { rows } = await pool.query(
      `SELECT * FROM orders WHERE customer_id = $1 AND organization_id = $2 AND deleted_at IS NULL ORDER BY created_at DESC`,
      [id, request.authUser!.organizationId]
    );
    return { data: rows };
  });

  fastify.get("/api/v1/customers/:id/loyalty", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const orgId = request.authUser!.organizationId;
    const customerRes = await pool.query(
      `SELECT loyalty_points FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
      [id, orgId]
    );
    if (!customerRes.rows[0]) throw new HttpError(404, "not_found", "Customer not found");
    const ledger = await pool.query(
      `SELECT * FROM loyalty_ledger WHERE customer_id = $1 AND organization_id = $2 ORDER BY created_at DESC LIMIT 100`,
      [id, orgId]
    );
    return { balance: customerRes.rows[0].loyalty_points, ledger: ledger.rows };
  });

  fastify.post<{ Body: { points: number; reason?: string } }>(
    "/api/v1/customers/:id/loyalty/adjust",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const orgId = request.authUser!.organizationId;
      const { points } = request.body;
      if (!points) throw new HttpError(400, "bad_request", "points is required (positive or negative)");

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const customerRes = await client.query(
          `SELECT loyalty_points FROM customers WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
          [id, orgId]
        );
        if (!customerRes.rows[0]) throw new HttpError(404, "not_found", "Customer not found");
        const newBalance = customerRes.rows[0].loyalty_points + points;
        if (newBalance < 0) throw new HttpError(409, "invalid_state", "Adjustment would result in negative points");

        await client.query(`UPDATE customers SET loyalty_points = $1 WHERE id = $2`, [newBalance, id]);
        await client.query(
          `INSERT INTO loyalty_ledger (organization_id, customer_id, points_delta, reason) VALUES ($1, $2, $3, 'adjustment')`,
          [orgId, id, points]
        );
        await client.query("COMMIT");
        return { balance: newBalance };
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  );

  fastify.get("/api/v1/customers/:id/store-credit", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const orgId = request.authUser!.organizationId;
    const customerRes = await pool.query(
      `SELECT store_credit_cents FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
      [id, orgId]
    );
    if (!customerRes.rows[0]) throw new HttpError(404, "not_found", "Customer not found");
    const ledger = await pool.query(
      `SELECT * FROM store_credit_ledger WHERE customer_id = $1 AND organization_id = $2 ORDER BY created_at DESC LIMIT 100`,
      [id, orgId]
    );
    return { balanceCents: customerRes.rows[0].store_credit_cents, ledger: ledger.rows };
  });

  fastify.post<{ Body: { amountCents: number; reason?: string } }>(
    "/api/v1/customers/:id/store-credit/adjust",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const orgId = request.authUser!.organizationId;
      const { amountCents } = request.body;
      if (!amountCents) throw new HttpError(400, "bad_request", "amountCents is required (positive or negative)");

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const customerRes = await client.query(
          `SELECT store_credit_cents FROM customers WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
          [id, orgId]
        );
        if (!customerRes.rows[0]) throw new HttpError(404, "not_found", "Customer not found");
        const newBalance = Number(customerRes.rows[0].store_credit_cents) + amountCents;
        if (newBalance < 0) throw new HttpError(409, "invalid_state", "Adjustment would result in negative store credit");

        await client.query(`UPDATE customers SET store_credit_cents = $1 WHERE id = $2`, [newBalance, id]);
        await client.query(
          `INSERT INTO store_credit_ledger (organization_id, customer_id, amount_cents_delta, reason)
           VALUES ($1, $2, $3, $4)`,
          [orgId, id, amountCents, amountCents > 0 ? "issue" : "adjustment"]
        );
        await client.query("COMMIT");
        return { balanceCents: newBalance };
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  );
}
