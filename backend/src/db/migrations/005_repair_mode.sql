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
