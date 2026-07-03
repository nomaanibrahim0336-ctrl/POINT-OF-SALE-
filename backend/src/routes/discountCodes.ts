import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

export default async function discountCodeRoutes(fastify: FastifyInstance) {
  fastify.get("/api/v1/discount-codes", { onRequest: [fastify.authenticate] }, async (request) => {
    const { rows } = await pool.query(
      `SELECT * FROM discount_codes WHERE organization_id = $1 ORDER BY created_at DESC`,
      [request.authUser!.organizationId]
    );
    return { data: rows };
  });

  fastify.post<{
    Body: {
      code: string;
      discountType: "percent" | "amount";
      value: number;
      maxUses?: number;
      startsAt?: string;
      endsAt?: string;
    };
  }>("/api/v1/discount-codes", { onRequest: [fastify.authenticate] }, async (request, reply) => {
    const orgId = request.authUser!.organizationId;
    const { code, discountType, value, maxUses, startsAt, endsAt } = request.body;
    if (!code || !discountType || value === undefined) {
      throw new HttpError(400, "bad_request", "code, discountType, and value are required");
    }
    const { rows } = await pool.query(
      `INSERT INTO discount_codes (organization_id, code, discount_type, value, max_uses, starts_at, ends_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [orgId, code.toUpperCase(), discountType, value, maxUses ?? null, startsAt ?? null, endsAt ?? null]
    );
    reply.code(201);
    return rows[0];
  });

  // Read-only validation used by the POS before applying a code to an in-progress cart.
  fastify.get<{ Querystring: { code: string } }>(
    "/api/v1/discount-codes/validate",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { code } = request.query;
      if (!code) throw new HttpError(400, "bad_request", "code query param is required");

      const { rows } = await pool.query(
        `SELECT * FROM discount_codes WHERE organization_id = $1 AND code = $2 AND is_active = true`,
        [orgId, code.toUpperCase()]
      );
      const row = rows[0];
      if (!row) throw new HttpError(404, "not_found", `Discount code "${code}" is not valid`);
      const now = new Date();
      if (row.starts_at && new Date(row.starts_at) > now) {
        throw new HttpError(409, "invalid_state", "Discount code is not active yet");
      }
      if (row.ends_at && new Date(row.ends_at) < now) {
        throw new HttpError(409, "invalid_state", "Discount code has expired");
      }
      if (row.max_uses !== null && row.uses_count >= row.max_uses) {
        throw new HttpError(409, "invalid_state", "Discount code has reached its usage limit");
      }
      return row;
    }
  );

  fastify.put<{ Body: { isActive?: boolean } }>(
    "/api/v1/discount-codes/:id",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { isActive } = request.body;
      const { rows } = await pool.query(
        `UPDATE discount_codes SET is_active = COALESCE($3, is_active) WHERE id = $1 AND organization_id = $2 RETURNING *`,
        [id, request.authUser!.organizationId, isActive]
      );
      if (!rows[0]) throw new HttpError(404, "not_found", "Discount code not found");
      return rows[0];
    }
  );
}
