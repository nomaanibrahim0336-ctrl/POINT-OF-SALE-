import { FastifyInstance } from "fastify";
import * as argon2 from "argon2";
import { v4 as uuidv4 } from "uuid";
import { pool } from "../db/pool";
import { HttpError } from "../utils/http";

const REFRESH_TOKEN_TTL_DAYS = 7;
const PIN_MAX_ATTEMPTS = 5;
const PIN_LOCKOUT_MINUTES = 15;

async function issueTokens(fastify: FastifyInstance, user: { id: string; organization_id: string; role_id: string | null }, deviceLabel?: string) {
  const accessToken = fastify.jwt.sign({
    userId: user.id,
    organizationId: user.organization_id,
    roleId: user.role_id,
  });

  const refreshToken = uuidv4();
  const refreshTokenHash = await argon2.hash(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, device_label, expires_at) VALUES ($1, $2, $3, $4)`,
    [user.id, refreshTokenHash, deviceLabel ?? null, expiresAt]
  );

  return { accessToken, refreshToken };
}

const VALID_BUSINESS_TYPES = ["retail", "restaurant", "salon", "repair"];
const OWNER_PERMISSIONS = ["*"];

export default async function authRoutes(fastify: FastifyInstance) {
  // Public sign-up: creates a brand-new organization, its first store, an
  // Owner role, and the owner's own account, then logs them straight in.
  fastify.post<{
    Body: {
      organizationName: string;
      businessType: string;
      storeName: string;
      fullName: string;
      email: string;
      password: string;
    };
  }>("/api/v1/auth/register", async (request, reply) => {
    const { organizationName, businessType, storeName, fullName, email, password } = request.body;

    if (!organizationName || !businessType || !storeName || !fullName || !email || !password) {
      throw new HttpError(
        400,
        "bad_request",
        "organizationName, businessType, storeName, fullName, email, and password are required"
      );
    }
    if (!VALID_BUSINESS_TYPES.includes(businessType)) {
      throw new HttpError(400, "bad_request", `businessType must be one of: ${VALID_BUSINESS_TYPES.join(", ")}`);
    }
    if (password.length < 8) {
      throw new HttpError(400, "bad_request", "Password must be at least 8 characters");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const orgRes = await client.query(
        `INSERT INTO organizations (name, business_type, default_currency) VALUES ($1, $2, 'USD') RETURNING id`,
        [organizationName, businessType]
      );
      const orgId = orgRes.rows[0].id;

      const storeRes = await client.query(
        `INSERT INTO stores (organization_id, name, code, default_tax_rate) VALUES ($1, $2, 'MAIN', 0.08) RETURNING id`,
        [orgId, storeName]
      );
      const storeId = storeRes.rows[0].id;

      const roleRes = await client.query(
        `INSERT INTO roles (organization_id, name, permissions, is_system_role) VALUES ($1, 'Owner', $2, true) RETURNING id`,
        [orgId, JSON.stringify(OWNER_PERMISSIONS)]
      );

      const passwordHash = await argon2.hash(password);
      const userRes = await client.query(
        `INSERT INTO users (organization_id, full_name, display_name, email, password_hash, role_id)
         VALUES ($1, $2, $2, $3, $4, $5) RETURNING id, organization_id, role_id`,
        [orgId, fullName, email, passwordHash, roleRes.rows[0].id]
      );
      const user = userRes.rows[0];

      await client.query(`INSERT INTO user_store_assignments (user_id, store_id) VALUES ($1, $2)`, [
        user.id,
        storeId,
      ]);

      await client.query("COMMIT");

      const tokens = await issueTokens(fastify, user);
      reply.code(201);
      return tokens;
    } catch (err: any) {
      await client.query("ROLLBACK");
      if (err.code === "23505") {
        throw new HttpError(409, "email_taken", "An account with that email already exists");
      }
      throw err;
    } finally {
      client.release();
    }
  });

  fastify.post<{ Body: { email: string; password: string } }>("/api/v1/auth/login", async (request) => {
    const { email, password } = request.body;
    if (!email || !password) throw new HttpError(400, "bad_request", "email and password are required");

    const { rows } = await pool.query(
      `SELECT id, organization_id, role_id, password_hash, is_active FROM users WHERE email = $1 AND deleted_at IS NULL`,
      [email]
    );
    const user = rows[0];
    if (!user || !user.password_hash || !user.is_active) {
      throw new HttpError(401, "invalid_credentials", "Invalid email or password");
    }
    const valid = await argon2.verify(user.password_hash, password);
    if (!valid) throw new HttpError(401, "invalid_credentials", "Invalid email or password");

    const tokens = await issueTokens(fastify, user);
    return tokens;
  });

  fastify.post<{ Body: { organizationId: string; userId: string; pin: string } }>(
    "/api/v1/auth/pin-login",
    async (request) => {
      const { organizationId, userId, pin } = request.body;
      if (!organizationId || !userId || !pin) {
        throw new HttpError(400, "bad_request", "organizationId, userId, and pin are required");
      }

      const { rows } = await pool.query(
        `SELECT id, organization_id, role_id, pin_hash, is_active, failed_pin_attempts, pin_locked_until
         FROM users WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
        [userId, organizationId]
      );
      const user = rows[0];
      if (!user || !user.pin_hash || !user.is_active) {
        throw new HttpError(401, "invalid_credentials", "Invalid PIN login");
      }
      if (user.pin_locked_until && new Date(user.pin_locked_until) > new Date()) {
        throw new HttpError(423, "account_locked", "Account temporarily locked due to failed PIN attempts");
      }

      const valid = await argon2.verify(user.pin_hash, pin);
      if (!valid) {
        const attempts = user.failed_pin_attempts + 1;
        const lockUntil =
          attempts >= PIN_MAX_ATTEMPTS ? new Date(Date.now() + PIN_LOCKOUT_MINUTES * 60 * 1000) : null;
        await pool.query(`UPDATE users SET failed_pin_attempts = $1, pin_locked_until = $2 WHERE id = $3`, [
          attempts,
          lockUntil,
          user.id,
        ]);
        throw new HttpError(401, "invalid_credentials", "Invalid PIN login");
      }

      await pool.query(`UPDATE users SET failed_pin_attempts = 0, pin_locked_until = NULL WHERE id = $1`, [user.id]);
      const tokens = await issueTokens(fastify, user, "pos-terminal");
      return tokens;
    }
  );

  fastify.post<{ Body: { refreshToken: string } }>("/api/v1/auth/refresh-token", async (request) => {
    const { refreshToken } = request.body;
    if (!refreshToken) throw new HttpError(400, "bad_request", "refreshToken is required");

    const { rows } = await pool.query(
      `SELECT rt.id, rt.token_hash, rt.user_id, rt.revoked_at, rt.expires_at,
              u.organization_id, u.role_id, u.is_active
       FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id
       WHERE rt.expires_at > now() AND rt.revoked_at IS NULL
       ORDER BY rt.created_at DESC LIMIT 200`
    );

    let match = null;
    for (const row of rows) {
      if (await argon2.verify(row.token_hash, refreshToken)) {
        match = row;
        break;
      }
    }
    if (!match || !match.is_active) throw new HttpError(401, "invalid_token", "Invalid or expired refresh token");

    await pool.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1`, [match.id]);
    const tokens = await issueTokens(fastify, {
      id: match.user_id,
      organization_id: match.organization_id,
      role_id: match.role_id,
    });
    return tokens;
  });

  fastify.post<{ Body: { refreshToken: string } }>("/api/v1/auth/logout", async (request) => {
    const { refreshToken } = request.body;
    if (refreshToken) {
      const { rows } = await pool.query(
        `SELECT id, token_hash FROM refresh_tokens WHERE revoked_at IS NULL`
      );
      for (const row of rows) {
        if (await argon2.verify(row.token_hash, refreshToken)) {
          await pool.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1`, [row.id]);
          break;
        }
      }
    }
    return { success: true };
  });
}
