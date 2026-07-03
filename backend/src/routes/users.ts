import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";

export default async function userRoutes(fastify: FastifyInstance) {
  // Used by the POS login screen to render the staff picker grid before PIN entry.
  fastify.get<{ Querystring: { organizationId: string } }>(
    "/api/v1/users/pin-login-directory",
    async (request) => {
      const { organizationId } = request.query;
      const { rows } = await pool.query(
        `SELECT id, full_name, display_name FROM users
         WHERE organization_id = $1 AND is_active = true AND deleted_at IS NULL ORDER BY full_name`,
        [organizationId]
      );
      return { data: rows };
    }
  );

  fastify.get("/api/v1/users", { onRequest: [fastify.authenticate] }, async (request) => {
    const { rows } = await pool.query(
      `SELECT id, full_name, display_name, email, phone, role_id, is_active FROM users
       WHERE organization_id = $1 AND deleted_at IS NULL ORDER BY full_name`,
      [request.authUser!.organizationId]
    );
    return { data: rows };
  });

  fastify.get("/api/v1/roles", { onRequest: [fastify.authenticate] }, async (request) => {
    const { rows } = await pool.query(
      `SELECT * FROM roles WHERE organization_id = $1 ORDER BY name`,
      [request.authUser!.organizationId]
    );
    return { data: rows };
  });
}
