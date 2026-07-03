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
}
