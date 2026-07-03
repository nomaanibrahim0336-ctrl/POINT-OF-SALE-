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
