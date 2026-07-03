import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

interface OrderLineModifierInput {
  modifierOptionId: string;
  name: string;
  priceDeltaCents: number;
}

interface OrderLineInput {
  productId: string;
  variantId?: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  discountPercent?: number;
  note?: string;
  modifiers?: OrderLineModifierInput[];
}

function lineGrossCents(l: OrderLineInput): number {
  const modifierTotal = (l.modifiers ?? []).reduce((sum, m) => sum + m.priceDeltaCents, 0);
  return (l.unitPriceCents + modifierTotal) * l.quantity;
}

function computeTotals(lines: OrderLineInput[], orderDiscountPercent: number, taxRate: number) {
  const lineTotals = lines.map((l) => {
    const gross = lineGrossCents(l);
    const discount = l.discountPercent ? Math.round(gross * (l.discountPercent / 100)) : 0;
    return gross - discount;
  });
  const subtotal = lines.reduce((sum, l) => sum + lineGrossCents(l), 0);
  const lineDiscountTotal = lines.reduce((sum, l, i) => sum + (lineGrossCents(l) - lineTotals[i]), 0);
  const discountedSubtotal = lineTotals.reduce((a, b) => a + b, 0);
  const orderDiscountAmount = orderDiscountPercent
    ? Math.round(discountedSubtotal * (orderDiscountPercent / 100))
    : 0;
  const afterOrderDiscount = discountedSubtotal - orderDiscountAmount;
  const taxTotalCents = Math.round(afterOrderDiscount * taxRate);
  const grandTotalCents = afterOrderDiscount + taxTotalCents;
  return {
    subtotalCents: subtotal,
    discountTotalCents: lineDiscountTotal + orderDiscountAmount,
    taxTotalCents,
    grandTotalCents,
  };
}

export default async function orderRoutes(fastify: FastifyInstance) {
  fastify.get<{ Querystring: { storeId?: string; status?: string } }>(
    "/api/v1/orders",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { storeId, status } = request.query;
      const params: any[] = [orgId];
      let where = "organization_id = $1 AND deleted_at IS NULL";
      if (storeId) {
        params.push(storeId);
        where += ` AND store_id = $${params.length}`;
      }
      if (status) {
        params.push(status);
        where += ` AND status = $${params.length}`;
      }
      const { rows } = await pool.query(`SELECT * FROM orders WHERE ${where} ORDER BY created_at DESC LIMIT 100`, params);
      return { data: rows };
    }
  );

  fastify.get("/api/v1/orders/active", { onRequest: [fastify.authenticate] }, async (request) => {
    const { storeId } = request.query as { storeId: string };
    if (!storeId) throw new HttpError(400, "bad_request", "storeId query param is required");
    const { rows } = await pool.query(
      `SELECT * FROM orders WHERE organization_id = $1 AND store_id = $2
       AND status IN ('cart', 'pending', 'in_progress') AND deleted_at IS NULL ORDER BY created_at`,
      [request.authUser!.organizationId, storeId]
    );
    return { data: rows };
  });

  fastify.get("/api/v1/orders/:id", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const orgId = request.authUser!.organizationId;
    const orderRes = await pool.query(`SELECT * FROM orders WHERE id = $1 AND organization_id = $2`, [id, orgId]);
    if (!orderRes.rows[0]) throw new HttpError(404, "not_found", "Order not found");
    const lines = await pool.query(`SELECT * FROM order_line_items WHERE order_id = $1 ORDER BY created_at`, [id]);
    const lineIds = lines.rows.map((l) => l.id);
    let modifiersByLine: Record<string, any[]> = {};
    if (lineIds.length > 0) {
      const mods = await pool.query(
        `SELECT * FROM order_line_modifiers WHERE order_line_item_id = ANY($1)`,
        [lineIds]
      );
      for (const m of mods.rows) {
        (modifiersByLine[m.order_line_item_id] ??= []).push(m);
      }
    }
    const payments = await pool.query(`SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at`, [id]);
    return {
      ...orderRes.rows[0],
      lines: lines.rows.map((l) => ({ ...l, modifiers: modifiersByLine[l.id] ?? [] })),
      payments: payments.rows,
    };
  });

  fastify.post<{
    Body: {
      storeId: string;
      customerId?: string;
      lines: OrderLineInput[];
      orderDiscountPercent?: number;
      discountCode?: string;
      redeemPoints?: number;
      appointmentId?: string;
    };
  }>("/api/v1/orders", { onRequest: [fastify.authenticate] }, async (request, reply) => {
    const orgId = request.authUser!.organizationId;
    const { storeId, customerId, lines, orderDiscountPercent = 0, discountCode, redeemPoints = 0, appointmentId } =
      request.body;
    if (!storeId || !lines || lines.length === 0) {
      throw new HttpError(400, "bad_request", "storeId and at least one line item are required");
    }
    if (redeemPoints > 0 && !customerId) {
      throw new HttpError(400, "bad_request", "A customer must be assigned to redeem loyalty points");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const storeRes = await client.query(
        `SELECT default_tax_rate FROM stores WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
        [storeId, orgId]
      );
      if (!storeRes.rows[0]) throw new HttpError(404, "not_found", "Store not found");
      const taxRate = Number(storeRes.rows[0].default_tax_rate);

      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [storeId]);
      const seqRes = await client.query(
        `SELECT COALESCE(MAX(order_number), 1000) + 1 AS next_number FROM orders WHERE store_id = $1`,
        [storeId]
      );
      const orderNumber = seqRes.rows[0].next_number;

      // Pre-tax totals from lines + order-level percent discount only.
      const base = computeTotals(lines, orderDiscountPercent, 0);
      let preTaxCents = base.subtotalCents - base.discountTotalCents;

      let discountCodeId: string | null = null;
      let codeDiscountCents = 0;
      if (discountCode) {
        const codeRes = await client.query(
          `SELECT * FROM discount_codes WHERE organization_id = $1 AND code = $2 AND is_active = true FOR UPDATE`,
          [orgId, discountCode]
        );
        const codeRow = codeRes.rows[0];
        if (!codeRow) throw new HttpError(404, "not_found", `Discount code "${discountCode}" is not valid`);
        const now = new Date();
        if (codeRow.starts_at && new Date(codeRow.starts_at) > now) {
          throw new HttpError(409, "invalid_state", "Discount code is not active yet");
        }
        if (codeRow.ends_at && new Date(codeRow.ends_at) < now) {
          throw new HttpError(409, "invalid_state", "Discount code has expired");
        }
        if (codeRow.max_uses !== null && codeRow.uses_count >= codeRow.max_uses) {
          throw new HttpError(409, "invalid_state", "Discount code has reached its usage limit");
        }
        discountCodeId = codeRow.id;
        codeDiscountCents =
          codeRow.discount_type === "percent"
            ? Math.round(preTaxCents * (Number(codeRow.value) / 100))
            : Math.round(Number(codeRow.value) * 100);
        codeDiscountCents = Math.min(codeDiscountCents, preTaxCents);
        preTaxCents -= codeDiscountCents;
      }

      let pointsDiscountCents = 0;
      if (redeemPoints > 0) {
        const customerRes = await client.query(
          `SELECT loyalty_points FROM customers WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
          [customerId, orgId]
        );
        const customerRow = customerRes.rows[0];
        if (!customerRow) throw new HttpError(404, "not_found", "Customer not found");
        if (redeemPoints > customerRow.loyalty_points) {
          throw new HttpError(409, "invalid_state", "Customer does not have enough loyalty points");
        }
        pointsDiscountCents = Math.min(redeemPoints, preTaxCents); // 1 point = 1 cent
        preTaxCents -= pointsDiscountCents;
      }

      const taxTotalCents = Math.round(preTaxCents * taxRate);
      const grandTotalCents = preTaxCents + taxTotalCents;
      const discountTotalCents = base.discountTotalCents + codeDiscountCents + pointsDiscountCents;

      const orderRes = await client.query(
        `INSERT INTO orders (organization_id, store_id, order_number, customer_id, staff_user_id, status,
                              subtotal_cents, discount_total_cents, tax_total_cents, grand_total_cents,
                              discount_code_id, loyalty_points_redeemed, appointment_id)
         VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
        [
          orgId,
          storeId,
          orderNumber,
          customerId ?? null,
          request.authUser!.userId,
          base.subtotalCents,
          discountTotalCents,
          taxTotalCents,
          grandTotalCents,
          discountCodeId,
          redeemPoints,
          appointmentId ?? null,
        ]
      );
      const order = orderRes.rows[0];

      for (const line of lines) {
        const lineRes = await client.query(
          `INSERT INTO order_line_items (order_id, product_id, variant_id, name, quantity, unit_price_cents, discount_percent, note)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
          [
            order.id,
            line.productId,
            line.variantId ?? null,
            line.name,
            line.quantity,
            line.unitPriceCents,
            line.discountPercent ?? 0,
            line.note ?? null,
          ]
        );
        for (const mod of line.modifiers ?? []) {
          await client.query(
            `INSERT INTO order_line_modifiers (order_line_item_id, modifier_option_id, name, price_delta_cents)
             VALUES ($1, $2, $3, $4)`,
            [lineRes.rows[0].id, mod.modifierOptionId, mod.name, mod.priceDeltaCents]
          );
        }
      }

      await client.query("COMMIT");
      reply.code(201);
      return order;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  });

  fastify.post("/api/v1/orders/:id/void", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const { rows } = await pool.query(
      `UPDATE orders SET status = 'voided', updated_at = now()
       WHERE id = $1 AND organization_id = $2 AND status NOT IN ('paid', 'refunded') RETURNING *`,
      [id, request.authUser!.organizationId]
    );
    if (!rows[0]) throw new HttpError(409, "invalid_state", "Order cannot be voided in its current state");
    return rows[0];
  });

  async function applyPayment(
    id: string,
    orgId: string,
    method: string,
    amountCents: number,
    tenderedCents: number | undefined,
    reference: string | undefined
  ) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

        const orderRes = await client.query(
          `SELECT * FROM orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
          [id, orgId]
        );
        const order = orderRes.rows[0];
        if (!order) throw new HttpError(404, "not_found", "Order not found");
        if (order.status === "voided" || order.status === "refunded") {
          throw new HttpError(409, "invalid_state", "Order is not payable in its current state");
        }

        if (method === "store_credit") {
          if (!order.customer_id) {
            throw new HttpError(400, "bad_request", "Store credit requires a customer on the order");
          }
          const customerRes = await client.query(
            `SELECT store_credit_cents FROM customers WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
            [order.customer_id, orgId]
          );
          const customer = customerRes.rows[0];
          if (!customer || Number(customer.store_credit_cents) < amountCents) {
            throw new HttpError(409, "invalid_state", "Customer does not have enough store credit");
          }
          await client.query(`UPDATE customers SET store_credit_cents = store_credit_cents - $1 WHERE id = $2`, [
            amountCents,
            order.customer_id,
          ]);
          await client.query(
            `INSERT INTO store_credit_ledger (organization_id, customer_id, order_id, amount_cents_delta, reason)
             VALUES ($1, $2, $3, $4, 'redeem')`,
            [orgId, order.customer_id, id, -amountCents]
          );
        }

        const changeDueCents = method === "cash" && tenderedCents ? Math.max(0, tenderedCents - amountCents) : 0;

        await client.query(
          `INSERT INTO payments (order_id, method, amount_cents, tendered_cents, change_due_cents, reference)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [id, method, amountCents, tenderedCents ?? null, changeDueCents, reference ?? null]
        );

        const newAmountPaid = Number(order.amount_paid_cents) + amountCents;
        const paymentStatus = newAmountPaid >= Number(order.grand_total_cents) ? "paid" : "partially_paid";
        const orderStatus = paymentStatus === "paid" ? "paid" : order.status;

        const updated = await client.query(
          `UPDATE orders SET amount_paid_cents = $1, payment_status = $2, status = $3, updated_at = now()
           WHERE id = $4 RETURNING *`,
          [newAmountPaid, paymentStatus, orderStatus, id]
        );

        if (paymentStatus === "paid") {
          const lines = await client.query(`SELECT * FROM order_line_items WHERE order_id = $1`, [id]);
          for (const line of lines.rows) {
            if (line.variant_id) {
              await client.query(
                `UPDATE product_variants SET stock_quantity = stock_quantity - $1 WHERE id = $2`,
                [line.quantity, line.variant_id]
              );
            } else {
              await client.query(
                `UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2 AND track_inventory = true`,
                [line.quantity, line.product_id]
              );
            }
            await client.query(
              `INSERT INTO inventory_transactions (organization_id, store_id, product_id, variant_id, order_id, quantity_delta, reason)
               VALUES ($1, $2, $3, $4, $5, $6, 'sale')`,
              [orgId, order.store_id, line.product_id, line.variant_id, id, -line.quantity]
            );
          }

          if (order.discount_code_id) {
            await client.query(`UPDATE discount_codes SET uses_count = uses_count + 1 WHERE id = $1`, [
              order.discount_code_id,
            ]);
          }

          if (order.customer_id) {
            const redeemed = Number(order.loyalty_points_redeemed);
            const earned = Math.floor(Number(order.grand_total_cents) / 100);

            if (redeemed > 0) {
              await client.query(`UPDATE customers SET loyalty_points = loyalty_points - $1 WHERE id = $2`, [
                redeemed,
                order.customer_id,
              ]);
              await client.query(
                `INSERT INTO loyalty_ledger (organization_id, customer_id, order_id, points_delta, reason)
                 VALUES ($1, $2, $3, $4, 'redeem')`,
                [orgId, order.customer_id, id, -redeemed]
              );
            }
            if (earned > 0) {
              await client.query(`UPDATE customers SET loyalty_points = loyalty_points + $1 WHERE id = $2`, [
                earned,
                order.customer_id,
              ]);
              await client.query(
                `INSERT INTO loyalty_ledger (organization_id, customer_id, order_id, points_delta, reason)
                 VALUES ($1, $2, $3, $4, 'earn')`,
                [orgId, order.customer_id, id, earned]
              );
            }
            await client.query(`UPDATE orders SET loyalty_points_earned = $1 WHERE id = $2`, [earned, id]);
          }

          if (order.appointment_id) {
            await client.query(
              `UPDATE appointments SET status = 'completed', order_id = $2, updated_at = now() WHERE id = $1`,
              [order.appointment_id, id]
            );
          }

          if (order.work_order_id) {
            await client.query(
              `UPDATE work_orders SET status = 'delivered', updated_at = now() WHERE id = $1`,
              [order.work_order_id]
            );
            await client.query(
              `INSERT INTO work_order_status_history (work_order_id, status) VALUES ($1, 'delivered')`,
              [order.work_order_id]
            );
          }
        }

        const final = await client.query(`SELECT * FROM orders WHERE id = $1`, [id]);
        await client.query("COMMIT");
        return final.rows[0];
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
  }

  fastify.post<{ Body: { method: string; amountCents: number; tenderedCents?: number; reference?: string } }>(
    "/api/v1/orders/:id/payments",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { method, amountCents, tenderedCents, reference } = request.body;
      const orgId = request.authUser!.organizationId;

      if (!method || amountCents === undefined) {
        throw new HttpError(400, "bad_request", "method and amountCents are required");
      }

      const order = await applyPayment(id, orgId, method, amountCents, tenderedCents, reference);
      reply.code(201);
      return order;
    }
  );

  // Simulates a card terminal authorization (no real payment processor configured).
  // Mirrors the spec's integrated-terminal flow: amount + order reference sent to the
  // terminal, terminal returns an authorization result, POS records the payment.
  fastify.post<{ Body: { amountCents: number; cardLast4?: string } }>(
    "/api/v1/orders/:id/pay-card",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { amountCents, cardLast4 } = request.body;
      const orgId = request.authUser!.organizationId;

      if (amountCents === undefined) {
        throw new HttpError(400, "bad_request", "amountCents is required");
      }

      const authCode = `AUTH-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const reference = cardLast4 ? `${authCode} · card ending ${cardLast4}` : authCode;

      const order = await applyPayment(id, orgId, "card", amountCents, undefined, reference);
      reply.code(201);
      return { ...order, authCode };
    }
  );
}
