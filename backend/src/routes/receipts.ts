import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

// No real email/SMS provider is configured. This simulates the spec's digital
// receipt delivery: it validates the order, logs a receipt record, and returns
// a confirmation — swap the body of this handler for a real provider call later.
export default async function receiptRoutes(fastify: FastifyInstance) {
  fastify.post<{ Body: { channel: "email" | "sms"; sentTo: string } }>(
    "/api/v1/orders/:id/send-receipt",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { channel, sentTo } = request.body;
      const orgId = request.authUser!.organizationId;

      if (!channel || !sentTo) throw new HttpError(400, "bad_request", "channel and sentTo are required");

      const orderRes = await pool.query(`SELECT id FROM orders WHERE id = $1 AND organization_id = $2`, [id, orgId]);
      if (!orderRes.rows[0]) throw new HttpError(404, "not_found", "Order not found");

      const { rows } = await pool.query(
        `INSERT INTO receipts (order_id, channel, sent_to) VALUES ($1, $2, $3) RETURNING *`,
        [id, channel, sentTo]
      );
      fastify.log.info({ orderId: id, channel, sentTo }, "simulated receipt delivery");
      reply.code(201);
      return { ...rows[0], simulated: true };
    }
  );

  fastify.get("/api/v1/orders/:id/receipts", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const { rows } = await pool.query(`SELECT * FROM receipts WHERE order_id = $1 ORDER BY sent_at DESC`, [id]);
    return { data: rows };
  });
}
