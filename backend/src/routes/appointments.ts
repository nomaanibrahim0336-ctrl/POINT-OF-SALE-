import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

interface ServiceInput {
  productId: string;
}

export default async function appointmentRoutes(fastify: FastifyInstance) {
  fastify.get<{ Querystring: { storeId?: string } }>(
    "/api/v1/service-providers",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { rows } = await pool.query(
        `SELECT sp.*, u.full_name, u.display_name
         FROM service_providers sp JOIN users u ON u.id = sp.user_id
         WHERE sp.organization_id = $1 AND sp.is_active = true AND sp.deleted_at IS NULL
         ORDER BY u.full_name`,
        [orgId]
      );
      return { data: rows };
    }
  );

  fastify.post<{ Body: { userId: string; title?: string; color?: string } }>(
    "/api/v1/service-providers",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const orgId = request.authUser!.organizationId;
      const { userId, title, color = "#4f7cff" } = request.body;
      if (!userId) throw new HttpError(400, "bad_request", "userId is required");
      const { rows } = await pool.query(
        `INSERT INTO service_providers (organization_id, user_id, title, color) VALUES ($1, $2, $3, $4) RETURNING *`,
        [orgId, userId, title ?? null, color]
      );
      reply.code(201);
      return rows[0];
    }
  );

  fastify.get<{ Querystring: { date: string } }>(
    "/api/v1/service-providers/:id/availability",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { date } = request.query;
      if (!date) throw new HttpError(400, "bad_request", "date query param (YYYY-MM-DD) is required");
      const { rows } = await pool.query(
        `SELECT * FROM appointments
         WHERE service_provider_id = $1 AND status != 'cancelled'
           AND start_at >= $2::date AND start_at < ($2::date + interval '1 day')
         ORDER BY start_at`,
        [id, date]
      );
      return { data: rows };
    }
  );

  fastify.get<{ Querystring: { storeId: string; date: string } }>(
    "/api/v1/appointments",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { storeId, date } = request.query;
      if (!storeId || !date) throw new HttpError(400, "bad_request", "storeId and date query params are required");

      const appts = await pool.query(
        `SELECT a.*, c.full_name AS customer_name
         FROM appointments a LEFT JOIN customers c ON c.id = a.customer_id
         WHERE a.organization_id = $1 AND a.store_id = $2
           AND a.start_at >= $3::date AND a.start_at < ($3::date + interval '1 day')
         ORDER BY a.start_at`,
        [orgId, storeId, date]
      );
      const apptIds = appts.rows.map((a) => a.id);
      let servicesByAppt: Record<string, any[]> = {};
      if (apptIds.length > 0) {
        const services = await pool.query(`SELECT * FROM appointment_services WHERE appointment_id = ANY($1)`, [
          apptIds,
        ]);
        for (const s of services.rows) (servicesByAppt[s.appointment_id] ??= []).push(s);
      }
      return { data: appts.rows.map((a) => ({ ...a, services: servicesByAppt[a.id] ?? [] })) };
    }
  );

  fastify.post<{
    Body: {
      storeId: string;
      serviceProviderId: string;
      customerId?: string;
      startAt: string;
      services: ServiceInput[];
      notes?: string;
    };
  }>("/api/v1/appointments", { onRequest: [fastify.authenticate] }, async (request, reply) => {
    const orgId = request.authUser!.organizationId;
    const { storeId, serviceProviderId, customerId, startAt, services, notes } = request.body;
    if (!storeId || !serviceProviderId || !startAt || !services || services.length === 0) {
      throw new HttpError(400, "bad_request", "storeId, serviceProviderId, startAt, and services are required");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const productIds = services.map((s) => s.productId);
      const productRes = await client.query(
        `SELECT id, name, duration_minutes, price_cents FROM products WHERE id = ANY($1) AND organization_id = $2`,
        [productIds, orgId]
      );
      if (productRes.rows.length !== productIds.length) {
        throw new HttpError(404, "not_found", "One or more services were not found");
      }
      const totalMinutes = productRes.rows.reduce((sum, p) => sum + (p.duration_minutes ?? 30), 0);
      const start = new Date(startAt);
      const end = new Date(start.getTime() + totalMinutes * 60000);

      const conflict = await client.query(
        `SELECT id FROM appointments
         WHERE service_provider_id = $1 AND status != 'cancelled'
           AND start_at < $3 AND end_at > $2`,
        [serviceProviderId, start.toISOString(), end.toISOString()]
      );
      if (conflict.rows.length > 0) {
        throw new HttpError(409, "invalid_state", "This provider already has an appointment in that time slot");
      }

      const apptRes = await client.query(
        `INSERT INTO appointments (organization_id, store_id, service_provider_id, customer_id, start_at, end_at, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [orgId, storeId, serviceProviderId, customerId ?? null, start.toISOString(), end.toISOString(), notes ?? null]
      );
      const appt = apptRes.rows[0];

      for (const p of productRes.rows) {
        await client.query(
          `INSERT INTO appointment_services (appointment_id, product_id, name, duration_minutes, price_cents)
           VALUES ($1, $2, $3, $4, $5)`,
          [appt.id, p.id, p.name, p.duration_minutes ?? 30, p.price_cents]
        );
      }

      await client.query("COMMIT");
      reply.code(201);
      return appt;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  });

  fastify.put<{ Body: { status?: string; notes?: string } }>(
    "/api/v1/appointments/:id",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { status, notes } = request.body;
      const { rows } = await pool.query(
        `UPDATE appointments SET status = COALESCE($3, status), notes = COALESCE($4, notes), updated_at = now()
         WHERE id = $1 AND organization_id = $2 RETURNING *`,
        [id, request.authUser!.organizationId, status, notes]
      );
      if (!rows[0]) throw new HttpError(404, "not_found", "Appointment not found");
      return rows[0];
    }
  );

  fastify.delete("/api/v1/appointments/:id", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const { rows } = await pool.query(
      `UPDATE appointments SET status = 'cancelled', updated_at = now()
       WHERE id = $1 AND organization_id = $2 RETURNING *`,
      [id, request.authUser!.organizationId]
    );
    if (!rows[0]) throw new HttpError(404, "not_found", "Appointment not found");
    return rows[0];
  });
}
