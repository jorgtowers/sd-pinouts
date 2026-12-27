-- Migración 4: Plan Profesional Color ($100) habilita descargas PNG/SVG (todo menos el Diagrama Interactivo).
-- El Diagrama de Cableado Interactivo queda como función premium exclusiva del Plan Ilimitado.

UPDATE subscription_plans
SET
  allow_export = TRUE,
  allow_print = TRUE,
  allow_colors = TRUE,
  allow_connectors = TRUE,
  allow_wiring_diagram = FALSE,
  description = 'Sin límite de ECUs aprobadas: impresión y descarga completa (PNG/SVG) de reportes, conectores y pines a colores (sin diagrama interactivo de cableado).'
WHERE code = 'pro_40';

UPDATE subscription_plans
SET
  description = 'Sin límite de ECUs aprobadas: nivel premium total — incluye Diagrama de Cableado Interactivo + impresión y descarga completa (PNG/SVG) a colores.'
WHERE code = 'unlimited_100';
