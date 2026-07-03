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
