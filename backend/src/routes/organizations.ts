import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

export default async function organizationRoutes(fastify: FastifyInstance) {
  fastify.get("/api/v1/organizations/:id", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    if (id !== request.authUser!.organizationId) throw new HttpError(403, "forbidden", "Cross-tenant access denied");
    const { rows } = await pool.query(`SELECT * FROM organizations WHERE id = $1 AND deleted_at IS NULL`, [id]);
    if (!rows[0]) throw new HttpError(404, "not_found", "Organization not found");
    return rows[0];
  });

  fastify.get("/api/v1/organizations/:id/stores", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    if (id !== request.authUser!.organizationId) throw new HttpError(403, "forbidden", "Cross-tenant access denied");
    const { rows } = await pool.query(
      `SELECT * FROM stores WHERE organization_id = $1 AND deleted_at IS NULL ORDER BY name`,
      [id]
    );
    return { data: rows };
  });

  fastify.get("/api/v1/stores/:id", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const { rows } = await pool.query(
      `SELECT * FROM stores WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
      [id, request.authUser!.organizationId]
    );
    if (!rows[0]) throw new HttpError(404, "not_found", "Store not found");
    return rows[0];
  });
}
