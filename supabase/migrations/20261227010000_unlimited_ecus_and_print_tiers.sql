-- Migración 3: Sin límite de ECUs en ningún plan + colores siempre visibles en pantalla
-- y variación de colores / restricciones aplicadas únicamente al imprimir y exportar reportes.

UPDATE subscription_plans
SET
  max_ecus = NULL,
  allow_colors = FALSE,          -- En impresión/reportes: Blanco y Negro (sin colores)
  allow_connectors = FALSE,      -- En impresión/reportes: solo pinout y reporte básico (sin conectores)
  allow_wiring_diagram = FALSE,  -- Sin diagrama de cableado
  allow_export = FALSE,          -- Sin descarga PNG/SVG
  allow_print = TRUE,            -- Puede imprimir reporte básico en Blanco y Negro
  description = '$20/mes por cada ECU elegida (sin límite de cantidad): vista normal completa y reporte básico imprimible en blanco y negro (sin colores en impresión, sin diagrama ni descargas).'
WHERE code = 'starter_20';

UPDATE subscription_plans
SET
  name = 'Plan Profesional Color',
  price_usd = 100.00,
  pricing_mode = 'fixed',
  max_ecus = NULL,               -- Sin límite de ECUs
  allow_colors = TRUE,           -- Impresión de pines y reporte a colores
  allow_connectors = TRUE,       -- Impresión con conectores externos a colores
  allow_wiring_diagram = FALSE,  -- Sin diagrama de cableado
  allow_export = FALSE,          -- Sin descarga PNG/SVG
  allow_print = TRUE,            -- Impresión a colores de pines y conectores
  description = 'Sin límite de ECUs aprobadas: impresión de reportes, conectores y pines a colores (sin diagrama de cableado ni descargas PNG/SVG).'
WHERE code = 'pro_40';

UPDATE subscription_plans
SET
  name = 'Plan Ilimitado',
  price_usd = 200.00,
  pricing_mode = 'fixed',
  max_ecus = NULL,               -- Sin límite de ECUs
  allow_colors = TRUE,
  allow_connectors = TRUE,
  allow_wiring_diagram = TRUE,
  allow_export = TRUE,
  allow_print = TRUE,
  description = 'Sin límite de ECUs aprobadas: todo habilitado — impresión completa a colores, diagrama de cableado interactivo y descarga PNG/SVG.'
WHERE code = 'unlimited_100';
