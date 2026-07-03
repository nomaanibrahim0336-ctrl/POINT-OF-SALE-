-- Combined migration for Supabase SQL Editor: run this once, in order.
-- Creates the schema_migrations tracking table so future automated
-- 'npm run migrate' runs (e.g. from Railway) know these are already applied.

CREATE TABLE IF NOT EXISTS schema_migrations (
  filename TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===== 001_init.sql =====
-- OmniPOS Phase 1 schema: organizations, stores, users/roles, customers,
-- product catalog, orders/payments. UUID PKs, soft deletes, org-scoped tenancy.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============ Group 1: Tenant & Organization ============

CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  legal_name TEXT,
  business_type TEXT NOT NULL DEFAULT 'retail'
    CHECK (business_type IN ('retail', 'restaurant', 'salon', 'repair')),
  default_currency TEXT NOT NULL DEFAULT 'USD',
  default_timezone TEXT NOT NULL DEFAULT 'UTC',
  subscription_tier TEXT NOT NULL DEFAULT 'free'
    CHECK (subscription_tier IN ('free', 'professional', 'enterprise')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address JSONB NOT NULL DEFAULT '{}',
  phone TEXT,
  email TEXT,
  default_tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0,
  settings JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (organization_id, code)
);

CREATE INDEX idx_stores_org ON stores(organization_id);

-- ============ Group 2: Users & Permissions ============

CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id), -- NULL = system-wide predefined role
  name TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]',
  is_system_role BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  full_name TEXT NOT NULL,
  display_name TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT,
  pin_hash TEXT,
  role_id UUID REFERENCES roles(id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  failed_pin_attempts INT NOT NULL DEFAULT 0,
  pin_locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (organization_id, email)
);

CREATE INDEX idx_users_org ON users(organization_id);

CREATE TABLE user_store_assignments (
  user_id UUID NOT NULL REFERENCES users(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  PRIMARY KEY (user_id, store_id)
);

CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL,
  device_label TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);

-- ============ Group 3: Customers ============

CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  date_of_birth DATE,
  tags JSONB NOT NULL DEFAULT '[]',
  notes TEXT,
  metadata JSONB NOT NULL DEFAULT '{}', -- segment-specific extended attributes
  loyalty_points INT NOT NULL DEFAULT 0,
  store_credit_cents BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_customers_org ON customers(organization_id);
CREATE INDEX idx_customers_search ON customers(organization_id, full_name, phone, email);

-- ============ Group 4: Product Catalog ============

CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  parent_id UUID REFERENCES categories(id),
  name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_categories_org ON categories(organization_id);

CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  category_id UUID REFERENCES categories(id),
  type TEXT NOT NULL DEFAULT 'physical'
    CHECK (type IN ('physical', 'service', 'bundle', 'gift_card', 'non_inventory')),
  name TEXT NOT NULL,
  sku TEXT,
  barcode TEXT,
  price_cents BIGINT NOT NULL DEFAULT 0,
  cost_cents BIGINT NOT NULL DEFAULT 0,
  track_inventory BOOLEAN NOT NULL DEFAULT true,
  stock_quantity INT NOT NULL DEFAULT 0,
  low_stock_threshold INT NOT NULL DEFAULT 0,
  duration_minutes INT, -- service products
  attributes JSONB NOT NULL DEFAULT '{}', -- segment-specific fields
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_products_org ON products(organization_id);
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_products_barcode ON products(organization_id, barcode);
CREATE INDEX idx_products_sku ON products(organization_id, sku);

CREATE TABLE product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id),
  name TEXT NOT NULL, -- e.g. "Medium / Black"
  sku TEXT,
  barcode TEXT,
  price_cents BIGINT NOT NULL DEFAULT 0,
  stock_quantity INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_variants_product ON product_variants(product_id);
CREATE INDEX idx_variants_barcode ON product_variants(barcode);

CREATE TABLE modifier_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  selection_type TEXT NOT NULL DEFAULT 'single' CHECK (selection_type IN ('single', 'multi')),
  is_required BOOLEAN NOT NULL DEFAULT false,
  min_selections INT NOT NULL DEFAULT 0,
  max_selections INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE modifier_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  modifier_group_id UUID NOT NULL REFERENCES modifier_groups(id),
  name TEXT NOT NULL,
  price_delta_cents BIGINT NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE product_modifier_groups (
  product_id UUID NOT NULL REFERENCES products(id),
  modifier_group_id UUID NOT NULL REFERENCES modifier_groups(id),
  PRIMARY KEY (product_id, modifier_group_id)
);

-- ============ Group 6: Orders & Transactions ============

CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  order_number BIGINT NOT NULL,
  customer_id UUID REFERENCES customers(id),
  staff_user_id UUID REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'cart' CHECK (
    status IN ('cart', 'pending', 'in_progress', 'fulfilled', 'paid', 'voided', 'refunded')
  ),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (
    payment_status IN ('unpaid', 'partially_paid', 'paid', 'overpaid', 'refunded')
  ),
  subtotal_cents BIGINT NOT NULL DEFAULT 0,
  discount_total_cents BIGINT NOT NULL DEFAULT 0,
  tax_total_cents BIGINT NOT NULL DEFAULT 0,
  grand_total_cents BIGINT NOT NULL DEFAULT 0,
  amount_paid_cents BIGINT NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (store_id, order_number)
);

CREATE INDEX idx_orders_org ON orders(organization_id);
CREATE INDEX idx_orders_store ON orders(store_id);
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_orders_status ON orders(store_id, status);

CREATE TABLE order_line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id),
  product_id UUID NOT NULL REFERENCES products(id),
  variant_id UUID REFERENCES product_variants(id),
  name TEXT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  unit_price_cents BIGINT NOT NULL,
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_lines_order ON order_line_items(order_id);

CREATE TABLE order_line_modifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_line_item_id UUID NOT NULL REFERENCES order_line_items(id),
  modifier_option_id UUID NOT NULL REFERENCES modifier_options(id),
  name TEXT NOT NULL,
  price_delta_cents BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id),
  method TEXT NOT NULL CHECK (
    method IN ('cash', 'card', 'gift_card', 'store_credit', 'loyalty_points', 'bank_transfer', 'other')
  ),
  amount_cents BIGINT NOT NULL,
  tendered_cents BIGINT,
  change_due_cents BIGINT NOT NULL DEFAULT 0,
  reference TEXT, -- e.g. card auth code
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'refunded', 'voided')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_payments_order ON payments(order_id);

CREATE TABLE inventory_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  product_id UUID NOT NULL REFERENCES products(id),
  variant_id UUID REFERENCES product_variants(id),
  order_id UUID REFERENCES orders(id),
  quantity_delta INT NOT NULL, -- negative for sales, positive for restock/refund
  reason TEXT NOT NULL DEFAULT 'sale' CHECK (
    reason IN ('sale', 'refund', 'adjustment', 'purchase_receipt', 'transfer', 'stock_count')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_inventory_tx_product ON inventory_transactions(product_id);
CREATE INDEX idx_inventory_tx_store ON inventory_transactions(store_id);

INSERT INTO schema_migrations (filename) VALUES ('001_init.sql');

-- ===== 002_loyalty_credit_discounts.sql =====
-- Loyalty points, store credit, discount codes, and receipt delivery logs.

CREATE TABLE loyalty_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  customer_id UUID NOT NULL REFERENCES customers(id),
  order_id UUID REFERENCES orders(id),
  points_delta INT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('earn', 'redeem', 'adjustment', 'expire')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_loyalty_ledger_customer ON loyalty_ledger(customer_id);

CREATE TABLE store_credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  customer_id UUID NOT NULL REFERENCES customers(id),
  order_id UUID REFERENCES orders(id),
  amount_cents_delta BIGINT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('issue', 'redeem', 'adjustment')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_store_credit_ledger_customer ON store_credit_ledger(customer_id);

CREATE TABLE discount_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  code TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'amount')),
  value NUMERIC(10, 2) NOT NULL,
  max_uses INT,
  uses_count INT NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE TABLE receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms')),
  sent_to TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE orders
  ADD COLUMN discount_code_id UUID REFERENCES discount_codes(id),
  ADD COLUMN loyalty_points_redeemed INT NOT NULL DEFAULT 0,
  ADD COLUMN loyalty_points_earned INT NOT NULL DEFAULT 0,
  ADD COLUMN store_credit_applied_cents BIGINT NOT NULL DEFAULT 0;

INSERT INTO schema_migrations (filename) VALUES ('002_loyalty_credit_discounts.sql');

-- ===== 003_restaurant_mode.sql =====
-- Restaurant mode: floor plan, tables, dining sessions, and kitchen order flow.

CREATE TABLE restaurant_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  label TEXT NOT NULL,
  seats INT NOT NULL DEFAULT 2,
  pos_x INT NOT NULL DEFAULT 0,
  pos_y INT NOT NULL DEFAULT 0,
  shape TEXT NOT NULL DEFAULT 'square' CHECK (shape IN ('square', 'round', 'rectangle')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (
    status IN ('available', 'occupied', 'reserved', 'dirty', 'blocked')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_restaurant_tables_store ON restaurant_tables(store_id);

CREATE TABLE table_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id UUID NOT NULL REFERENCES restaurant_tables(id),
  order_id UUID REFERENCES orders(id),
  server_user_id UUID REFERENCES users(id),
  guest_count INT NOT NULL DEFAULT 1,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);

CREATE INDEX idx_table_sessions_table ON table_sessions(table_id);
CREATE INDEX idx_table_sessions_order ON table_sessions(order_id);

ALTER TABLE orders
  ADD COLUMN table_session_id UUID REFERENCES table_sessions(id);

ALTER TABLE order_line_items
  ADD COLUMN course TEXT NOT NULL DEFAULT 'main' CHECK (course IN ('appetizer', 'main', 'dessert', 'drink')),
  ADD COLUMN kitchen_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    kitchen_status IN ('pending', 'sent', 'preparing', 'ready', 'served')
  ),
  ADD COLUMN sent_to_kitchen_at TIMESTAMPTZ;

INSERT INTO schema_migrations (filename) VALUES ('003_restaurant_mode.sql');

-- ===== 004_salon_mode.sql =====
-- Salon/service mode: service providers, appointments, and appointment services.
-- Services themselves are just products with type = 'service' and a duration_minutes value.

CREATE TABLE service_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id UUID NOT NULL REFERENCES users(id),
  title TEXT,
  color TEXT NOT NULL DEFAULT '#4f7cff',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (organization_id, user_id)
);

CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  service_provider_id UUID NOT NULL REFERENCES service_providers(id),
  customer_id UUID REFERENCES customers(id),
  order_id UUID REFERENCES orders(id),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (
    status IN ('booked', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show')
  ),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_appointments_provider_date ON appointments(service_provider_id, start_at);
CREATE INDEX idx_appointments_store_date ON appointments(store_id, start_at);

CREATE TABLE appointment_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES appointments(id),
  product_id UUID NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  duration_minutes INT NOT NULL,
  price_cents BIGINT NOT NULL
);

CREATE INDEX idx_appointment_services_appt ON appointment_services(appointment_id);

ALTER TABLE orders
  ADD COLUMN appointment_id UUID REFERENCES appointments(id);

INSERT INTO schema_migrations (filename) VALUES ('004_salon_mode.sql');

-- ===== 005_repair_mode.sql =====
-- Repair/specialty mode: work orders with device tracking and a status pipeline.

CREATE TABLE work_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  ticket_number BIGINT NOT NULL,
  customer_id UUID REFERENCES customers(id),
  order_id UUID REFERENCES orders(id),
  device_type TEXT NOT NULL,
  brand TEXT,
  model TEXT,
  serial_number TEXT,
  condition_notes TEXT,
  accessories TEXT,
  problem_description TEXT,
  status TEXT NOT NULL DEFAULT 'checked_in' CHECK (
    status IN ('checked_in', 'diagnosing', 'awaiting_parts', 'in_progress', 'ready_for_pickup', 'delivered', 'no_fix')
  ),
  estimated_completion_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (store_id, ticket_number)
);

CREATE INDEX idx_work_orders_store_status ON work_orders(store_id, status);
CREATE INDEX idx_work_orders_customer ON work_orders(customer_id);

CREATE TABLE work_order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id UUID NOT NULL REFERENCES work_orders(id),
  status TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE orders
  ADD COLUMN work_order_id UUID REFERENCES work_orders(id);

INSERT INTO schema_migrations (filename) VALUES ('005_repair_mode.sql');

