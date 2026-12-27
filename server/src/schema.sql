CREATE TABLE IF NOT EXISTS subscription_plans (
  id SERIAL PRIMARY KEY,
  code VARCHAR(40) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  price_usd NUMERIC(10, 2) NOT NULL DEFAULT 20.00,
  pricing_mode VARCHAR(20) NOT NULL DEFAULT 'fixed',
  price_per_ecu_usd NUMERIC(10, 2) NOT NULL DEFAULT 20.00,
  max_ecus INTEGER,
  allow_export BOOLEAN DEFAULT FALSE,
  allow_print BOOLEAN DEFAULT FALSE,
  allow_colors BOOLEAN DEFAULT FALSE,
  allow_connectors BOOLEAN DEFAULT FALSE,
  allow_wiring_diagram BOOLEAN DEFAULT FALSE,
  allow_create BOOLEAN DEFAULT FALSE,
  allow_edit BOOLEAN DEFAULT FALSE,
  max_technicians INTEGER DEFAULT 1,
  description TEXT DEFAULT '',
  is_active BOOLEAN DEFAULT TRUE,
  sort_order INTEGER DEFAULT 0
);

ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS pricing_mode VARCHAR(20) NOT NULL DEFAULT 'fixed';
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS price_per_ecu_usd NUMERIC(10, 2) NOT NULL DEFAULT 20.00;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS allow_print BOOLEAN DEFAULT FALSE;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS allow_colors BOOLEAN DEFAULT FALSE;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS allow_connectors BOOLEAN DEFAULT FALSE;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS allow_wiring_diagram BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'subscriber',
  is_active BOOLEAN DEFAULT TRUE,
  plan_id INTEGER REFERENCES subscription_plans(id) ON DELETE SET NULL,
  contracted_ecus INTEGER NOT NULL DEFAULT 1,
  subscription_status VARCHAR(30) DEFAULT 'active',
  subscription_expires_at TIMESTAMPTZ,
  parent_subscriber_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  can_create BOOLEAN DEFAULT FALSE,
  can_edit BOOLEAN DEFAULT FALSE,
  can_export BOOLEAN DEFAULT FALSE,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS contracted_ecus INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS user_sessions (
  token VARCHAR(128) PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicles (
  id SERIAL PRIMARY KEY,
  make VARCHAR(100) NOT NULL,
  model VARCHAR(100) NOT NULL,
  year INTEGER NOT NULL,
  engine VARCHAR(120) DEFAULT '',
  ecu_code VARCHAR(120) DEFAULT '',
  validation_status VARCHAR(30) DEFAULT 'en_progreso',
  notes TEXT DEFAULT '',
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  is_public_catalog BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS is_public_catalog BOOLEAN DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_vehicles_owner ON vehicles(owner_id);
CREATE INDEX IF NOT EXISTS idx_users_parent ON users(parent_subscriber_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);

CREATE TABLE IF NOT EXISTS user_vehicle_access (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  request_notes TEXT DEFAULT '',
  admin_notes TEXT DEFAULT '',
  requested_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (user_id, vehicle_id)
);

CREATE INDEX IF NOT EXISTS idx_uva_user ON user_vehicle_access(user_id);
CREATE INDEX IF NOT EXISTS idx_uva_vehicle ON user_vehicle_access(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_uva_status ON user_vehicle_access(status);

CREATE TABLE IF NOT EXISTS pin_type_definitions (
  id SERIAL PRIMARY KEY,
  key VARCHAR(60) UNIQUE NOT NULL,
  label VARCHAR(100) NOT NULL,
  short_label VARCHAR(20) NOT NULL,
  voltage_hint VARCHAR(60) DEFAULT '',
  color_hex VARCHAR(20) NOT NULL DEFAULT '#3B82F6',
  is_dark_surface BOOLEAN DEFAULT FALSE,
  is_system BOOLEAN DEFAULT FALSE,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS wire_color_definitions (
  id SERIAL PRIMARY KEY,
  code VARCHAR(40) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  primary_hex VARCHAR(20) NOT NULL DEFAULT '#1E293B',
  stripe_hex VARCHAR(20) DEFAULT '',
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS wire_color_translations (
  id SERIAL PRIMARY KEY,
  source_term VARCHAR(80) UNIQUE NOT NULL,
  target_code VARCHAR(40) NOT NULL,
  notes VARCHAR(120) DEFAULT ''
);

CREATE TABLE IF NOT EXISTS ecu_connectors (
  id SERIAL PRIMARY KEY,
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(30) NOT NULL,
  shell_color VARCHAR(30) DEFAULT 'blue',
  rows INTEGER NOT NULL CHECK (rows >= 1 AND rows <= 20),
  cols INTEGER NOT NULL CHECK (cols >= 1 AND cols <= 60),
  numbering_type VARCHAR(20) DEFAULT 'numeric',
  numbering_direction VARCHAR(30) DEFAULT 'row_ltr',
  sort_order INTEGER DEFAULT 0,
  notes TEXT DEFAULT '',
  validated BOOLEAN DEFAULT FALSE
);

ALTER TABLE ecu_connectors ADD COLUMN IF NOT EXISTS validated BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS ecu_pins (
  id SERIAL PRIMARY KEY,
  ecu_connector_id INTEGER NOT NULL REFERENCES ecu_connectors(id) ON DELETE CASCADE,
  row_index INTEGER NOT NULL,
  col_index INTEGER NOT NULL,
  pin_label VARCHAR(20) NOT NULL,
  pin_type VARCHAR(60) DEFAULT 'unused',
  category VARCHAR(80) DEFAULT '',
  subcategory VARCHAR(80) DEFAULT '',
  function_label VARCHAR(160) DEFAULT '',
  wire_color VARCHAR(60) DEFAULT '',
  voltage_note VARCHAR(60) DEFAULT '',
  circuit_code VARCHAR(60) DEFAULT '',
  notes TEXT DEFAULT '',
  validated BOOLEAN DEFAULT FALSE,
  UNIQUE (ecu_connector_id, row_index, col_index)
);

-- Safe idempotent migrations for existing databases
ALTER TABLE ecu_pins ADD COLUMN IF NOT EXISTS category VARCHAR(80) DEFAULT '';
ALTER TABLE ecu_pins ADD COLUMN IF NOT EXISTS subcategory VARCHAR(80) DEFAULT '';
ALTER TABLE ecu_pins ALTER COLUMN pin_type TYPE VARCHAR(60);

CREATE TABLE IF NOT EXISTS component_connectors (
  id SERIAL PRIMARY KEY,
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(30) NOT NULL,
  accent_color VARCHAR(30) DEFAULT '#0EA5E9',
  rows INTEGER NOT NULL DEFAULT 1 CHECK (rows >= 1 AND rows <= 12),
  cols INTEGER NOT NULL DEFAULT 3 CHECK (cols >= 1 AND cols <= 24),
  numbering_type VARCHAR(20) DEFAULT 'alpha',
  notes TEXT DEFAULT '',
  sort_order INTEGER DEFAULT 0,
  validated BOOLEAN DEFAULT FALSE
);

ALTER TABLE component_connectors ADD COLUMN IF NOT EXISTS validated BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS component_pins (
  id SERIAL PRIMARY KEY,
  component_connector_id INTEGER NOT NULL REFERENCES component_connectors(id) ON DELETE CASCADE,
  row_index INTEGER NOT NULL,
  col_index INTEGER NOT NULL,
  pin_label VARCHAR(20) NOT NULL,
  ecu_pin_id INTEGER REFERENCES ecu_pins(id) ON DELETE SET NULL,
  pin_type VARCHAR(60) DEFAULT 'signal',
  function_label VARCHAR(160) DEFAULT '',
  wire_color VARCHAR(60) DEFAULT '',
  voltage_note VARCHAR(60) DEFAULT '',
  notes TEXT DEFAULT '',
  UNIQUE (component_connector_id, row_index, col_index)
);

ALTER TABLE component_pins ALTER COLUMN pin_type TYPE VARCHAR(60);

CREATE INDEX IF NOT EXISTS idx_ecu_connectors_vehicle ON ecu_connectors(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_ecu_pins_connector ON ecu_pins(ecu_connector_id);
CREATE INDEX IF NOT EXISTS idx_ecu_pins_category ON ecu_pins(category);
CREATE INDEX IF NOT EXISTS idx_ecu_pins_circuit ON ecu_pins(circuit_code);
CREATE INDEX IF NOT EXISTS idx_component_connectors_vehicle ON component_connectors(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_component_pins_connector ON component_pins(component_connector_id);
CREATE INDEX IF NOT EXISTS idx_component_pins_ecu_pin ON component_pins(ecu_pin_id);
