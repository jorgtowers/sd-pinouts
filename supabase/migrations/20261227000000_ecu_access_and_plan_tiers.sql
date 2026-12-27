-- Migración 2: Relación de ECUs aprobadas por suscriptor (user_vehicle_access)
-- y nuevos niveles de planes ($20/ECU Inicial B/N, $100 Profesional Color, $200 Ilimitado Completo)

ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS pricing_mode VARCHAR(20) NOT NULL DEFAULT 'fixed';
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS price_per_ecu_usd NUMERIC(10, 2) NOT NULL DEFAULT 20.00;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS allow_print BOOLEAN DEFAULT FALSE;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS allow_colors BOOLEAN DEFAULT FALSE;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS allow_connectors BOOLEAN DEFAULT FALSE;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS allow_wiring_diagram BOOLEAN DEFAULT FALSE;

ALTER TABLE users ADD COLUMN IF NOT EXISTS contracted_ecus INTEGER NOT NULL DEFAULT 1;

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

-- Actualizar los 3 planes base con las nuevas reglas de negocio
UPDATE subscription_plans
SET
  name = 'Plan Inicial',
  price_usd = 20.00,
  pricing_mode = 'per_ecu',
  price_per_ecu_usd = 20.00,
  max_ecus = 10,
  allow_colors = FALSE,
  allow_connectors = FALSE,
  allow_wiring_diagram = FALSE,
  allow_export = FALSE,
  allow_print = FALSE,
  allow_create = FALSE,
  allow_edit = FALSE,
  max_technicians = 1,
  description = '$20/mes por cada ECU seleccionada: consulta de pinout y reporte básico en blanco y negro (sin colores, sin conectores, sin diagrama ni descargas).',
  sort_order = 1
WHERE code = 'starter_20';

UPDATE subscription_plans
SET
  name = 'Plan Profesional Color',
  price_usd = 100.00,
  pricing_mode = 'fixed',
  price_per_ecu_usd = 20.00,
  max_ecus = 5,
  allow_colors = TRUE,
  allow_connectors = TRUE,
  allow_wiring_diagram = FALSE,
  allow_export = FALSE,
  allow_print = FALSE,
  allow_create = FALSE,
  allow_edit = FALSE,
  max_technicians = 5,
  description = 'Hasta 5 ECUs aprobadas con vista completa de conectores externos y pines a colores en pantalla (sin diagrama de cableado ni descargas).',
  sort_order = 2
WHERE code = 'pro_40';

UPDATE subscription_plans
SET
  name = 'Plan Ilimitado',
  price_usd = 200.00,
  pricing_mode = 'fixed',
  price_per_ecu_usd = 20.00,
  max_ecus = NULL,
  allow_colors = TRUE,
  allow_connectors = TRUE,
  allow_wiring_diagram = TRUE,
  allow_export = TRUE,
  allow_print = TRUE,
  allow_create = FALSE,
  allow_edit = FALSE,
  max_technicians = NULL,
  description = 'ECUs aprobadas ilimitadas con conectores, pines a colores, diagrama de cableado interactivo, impresión y descarga completa (PNG/SVG).',
  sort_order = 3
WHERE code = 'unlimited_100';

-- Los suscriptores no crean/editan ECUs directamente (solo el Admin)
UPDATE users
SET can_create = FALSE, can_edit = FALSE
WHERE role <> 'admin';
