import { FastifyInstance } from "fastify";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

export default async function productRoutes(fastify: FastifyInstance) {
  fastify.get("/api/v1/categories", { onRequest: [fastify.authenticate] }, async (request) => {
    const { rows } = await pool.query(
      `SELECT * FROM categories WHERE organization_id = $1 AND deleted_at IS NULL ORDER BY sort_order, name`,
      [request.authUser!.organizationId]
    );
    return { data: rows };
  });

  fastify.post<{ Body: { name: string; parentId?: string } }>(
    "/api/v1/categories",
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const { name, parentId } = request.body;
      if (!name) throw new HttpError(400, "bad_request", "name is required");
      const { rows } = await pool.query(
        `INSERT INTO categories (organization_id, name, parent_id) VALUES ($1, $2, $3) RETURNING *`,
        [request.authUser!.organizationId, name, parentId ?? null]
      );
      reply.code(201);
      return rows[0];
    }
  );

  fastify.get<{ Querystring: { categoryId?: string; search?: string; limit?: string; offset?: string } }>(
    "/api/v1/products",
    { onRequest: [fastify.authenticate] },
    async (request) => {
      const orgId = request.authUser!.organizationId;
      const { categoryId, search, limit = "100", offset = "0" } = request.query;
      const params: any[] = [orgId];
      let where = "p.organization_id = $1 AND p.deleted_at IS NULL";
      if (categoryId) {
        params.push(categoryId);
        where += ` AND p.category_id = $${params.length}`;
      }
      if (search) {
        params.push(`%${search}%`);
        where += ` AND (p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`;
      }
      params.push(Number(limit), Number(offset));
      const { rows } = await pool.query(
        `SELECT p.* FROM products p WHERE ${where} ORDER BY p.name LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );

      const productIds = rows.map((r) => r.id);
      let variantsByProduct: Record<string, any[]> = {};
      if (productIds.length > 0) {
        const variantRes = await pool.query(
          `SELECT * FROM product_variants WHERE product_id = ANY($1) AND deleted_at IS NULL ORDER BY name`,
          [productIds]
        );
        for (const v of variantRes.rows) {
          (variantsByProduct[v.product_id] ??= []).push(v);
        }
      }
      const data = rows.map((p) => ({ ...p, variants: variantsByProduct[p.id] ?? [] }));
      return { data };
    }
  );

  fastify.get("/api/v1/products/lookup/:barcode", { onRequest: [fastify.authenticate] }, async (request) => {
    const { barcode } = request.params as { barcode: string };
    const orgId = request.authUser!.organizationId;

    const productMatch = await pool.query(
      `SELECT * FROM products WHERE organization_id = $1 AND barcode = $2 AND deleted_at IS NULL`,
      [orgId, barcode]
    );
    if (productMatch.rows[0]) return { product: productMatch.rows[0], variant: null };

    const variantMatch = await pool.query(
      `SELECT v.*, p.organization_id FROM product_variants v
       JOIN products p ON p.id = v.product_id
       WHERE p.organization_id = $1 AND v.barcode = $2 AND v.deleted_at IS NULL`,
      [orgId, barcode]
    );
    if (variantMatch.rows[0]) {
      const productRes = await pool.query(`SELECT * FROM products WHERE id = $1`, [variantMatch.rows[0].product_id]);
      return { product: productRes.rows[0], variant: variantMatch.rows[0] };
    }

    throw new HttpError(404, "not_found", `No product found for barcode ${barcode}`);
  });

  fastify.get("/api/v1/products/:id", { onRequest: [fastify.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const { rows } = await pool.query(
      `SELECT * FROM products WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
      [id, request.authUser!.organizationId]
    );
    if (!rows[0]) throw new HttpError(404, "not_found", "Product not found");
    const variants = await pool.query(
      `SELECT * FROM product_variants WHERE product_id = $1 AND deleted_at IS NULL ORDER BY name`,
      [id]
    );
    return { ...rows[0], variants: variants.rows };
  });

  fastify.post<{
    Body: {
      name: string;
      categoryId?: string;
      type?: string;
      sku?: string;
      barcode?: string;
      priceCents: number;
      costCents?: number;
      stockQuantity?: number;
    };
  }>("/api/v1/products", { onRequest: [fastify.authenticate] }, async (request, reply) => {
    const orgId = request.authUser!.organizationId;
    const { name, categoryId, type = "physical", sku, barcode, priceCents, costCents = 0, stockQuantity = 0 } =
      request.body;
    if (!name || priceCents === undefined) throw new HttpError(400, "bad_request", "name and priceCents are required");
    const { rows } = await pool.query(
      `INSERT INTO products (organization_id, category_id, type, name, sku, barcode, price_cents, cost_cents, stock_quantity)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [orgId, categoryId ?? null, type, name, sku ?? null, barcode ?? null, priceCents, costCents, stockQuantity]
    );
    reply.code(201);
    return rows[0];
  });
}
