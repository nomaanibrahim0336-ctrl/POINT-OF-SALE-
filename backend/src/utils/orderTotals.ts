// Recomputes an order's subtotal/discount/tax/total from its current
// order_line_items (+ modifiers) and persists it. Used by any flow that
// builds an order incrementally across multiple calls (table tabs, work
// orders) rather than creating it fully-formed in one request.
export async function recomputeOrderTotals(client: any, orderId: string, taxRate: number) {
  const lines = await client.query(
    `SELECT oli.*, COALESCE(SUM(olm.price_delta_cents), 0) AS modifier_total
     FROM order_line_items oli
     LEFT JOIN order_line_modifiers olm ON olm.order_line_item_id = oli.id
     WHERE oli.order_id = $1
     GROUP BY oli.id`,
    [orderId]
  );
  let subtotalCents = 0;
  let discountTotalCents = 0;
  for (const line of lines.rows) {
    const gross = (Number(line.unit_price_cents) + Number(line.modifier_total)) * line.quantity;
    const discount = line.discount_percent ? Math.round(gross * (Number(line.discount_percent) / 100)) : 0;
    subtotalCents += gross;
    discountTotalCents += discount;
  }
  const preTax = subtotalCents - discountTotalCents;
  const taxTotalCents = Math.round(preTax * taxRate);
  const grandTotalCents = preTax + taxTotalCents;

  const { rows } = await client.query(
    `UPDATE orders SET subtotal_cents = $1, discount_total_cents = $2, tax_total_cents = $3, grand_total_cents = $4, updated_at = now()
     WHERE id = $5 RETURNING *`,
    [subtotalCents, discountTotalCents, taxTotalCents, grandTotalCents, orderId]
  );
  return rows[0];
}
