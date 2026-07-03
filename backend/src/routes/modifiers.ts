import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

export default async function modifierRoutes(fastify: FastifyInstance) {
  fastify.get("/api/v1/modifier-groups", { onRequest: [fastify.authenticate] }, async (request) => {
    const orgId = request.authUser!.organizationId;
    const groups = await pool.query(`SELECT * FROM modifier_groups WHERE organization_id = $1 ORDER BY name`, [orgId]);
    const groupIds = groups.rows.map((g) => g.id);
    let optionsByGroup: Record<string, any[]> = {};
    if (groupIds.length > 0) {
      const options = await pool.query(
        `SELECT * FROM modifier_options WHERE modifier_group_id = ANY($1) AND is_active = true ORDER BY sort_order`,
        [groupIds]
      );
      for (const o of options.rows) {
        (optionsByGroup[o.modifier_group_id] ??= []).push(o);
      }
    }
    return { data: groups.rows.map((g) => ({ ...g, options: optionsByGroup[g.id] ?? [] })) };
  });

  fastify.post<{
    Body: { name: string; selectionType?: "single" | "multi"; isRequired?: boolean; minSelections?: number; maxSelections?: number };
  }>("/api/v1/modifier-groups", { onRequest: [fastify.authenticate] }, async (request, reply) => {
    const orgId = request.authUser!.organizationId;
    const { name, selectionType = "single", isRequired = false, minSelections = 0, maxSelections = 1 } = request.body;
    if (!name) throw new HttpError(400, "bad_request", "name is required");
    const { rows } = await pool.query(
      `INSERT INTO modifier_groups (organization_id, name, selection_type, is_required, min_selections, max_selections)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [orgId, name, selectionType, isRequired, minSelections, maxSelections]
    );
    reply.code(201);
    return rows[0];
  });

  fastify.get("/api/v1/modifier-groups/:id/options", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const { rows } = await pool.query(
      `SELECT * FROM modifier_options WHERE modifier_group_id = $1 AND is_active = true ORDER BY sort_order`,
      [id]
    );
    return { data: rows };
  });

  fastify.post<{ Body: { name: string; priceDeltaCents?: number; sortOrder?: number } }>(
    "/api/v1/modifier-groups/:id/options",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { name, priceDeltaCents = 0, sortOrder = 0 } = request.body;
      if (!name) throw new HttpError(400, "bad_request", "name is required");
      const { rows } = await pool.query(
        `INSERT INTO modifier_options (modifier_group_id, name, price_delta_cents, sort_order)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [id, name, priceDeltaCents, sortOrder]
      );
      reply.code(201);
      return rows[0];
    }
  );

  fastify.post("/api/v1/products/:id/modifier-groups", { onRequest: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { modifierGroupId } = request.body as { modifierGroupId: string };
    if (!modifierGroupId) throw new HttpError(400, "bad_request", "modifierGroupId is required");
    await pool.query(
      `INSERT INTO product_modifier_groups (product_id, modifier_group_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [id, modifierGroupId]
    );
    reply.code(201);
    return { success: true };
  });

  fastify.get("/api/v1/products/:id/modifier-groups", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const groups = await pool.query(
      `SELECT mg.* FROM modifier_groups mg
       JOIN product_modifier_groups pmg ON pmg.modifier_group_id = mg.id
       WHERE pmg.product_id = $1 ORDER BY mg.name`,
      [id]
    );
    const groupIds = groups.rows.map((g) => g.id);
    let optionsByGroup: Record<string, any[]> = {};
    if (groupIds.length > 0) {
      const options = await pool.query(
        `SELECT * FROM modifier_options WHERE modifier_group_id = ANY($1) AND is_active = true ORDER BY sort_order`,
        [groupIds]
      );
      for (const o of options.rows) {
        (optionsByGroup[o.modifier_group_id] ??= []).push(o);
      }
    }
    return { data: groups.rows.map((g) => ({ ...g, options: optionsByGroup[g.id] ?? [] })) };
  });
}
