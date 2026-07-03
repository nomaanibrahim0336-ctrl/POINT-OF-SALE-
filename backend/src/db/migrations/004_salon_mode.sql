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
