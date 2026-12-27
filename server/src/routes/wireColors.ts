import { Router } from 'express';
import { pool } from '../db.js';

export const wireColorsRouter = Router();

// List all wire colors
wireColorsRouter.get('/', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM wire_color_definitions ORDER BY sort_order ASC, id ASC'
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener colores de cables' });
  }
});

// Create custom wire color (solid or two-tone with stripe)
wireColorsRouter.post('/', async (req, res) => {
  try {
    if (!req.authUser?.permissions.can_manage_colors) {
      res.status(403).json({ error: 'No tienes permiso para gestionar colores de cables.' });
      return;
    }
    const { code, name, primary_hex = '#1E293B', stripe_hex = '' } = req.body;

    if (!code || !String(code).trim()) {
      res.status(400).json({ error: 'El código del cable es obligatorio (ej. RED, BLK/WHT)' });
      return;
    }

    const cleanCode = String(code).trim().toUpperCase();
    const cleanName = String(name || cleanCode).trim();

    const exists = await pool.query(
      'SELECT 1 FROM wire_color_definitions WHERE code = $1',
      [cleanCode]
    );
    if (exists.rows.length > 0) {
      res.status(409).json({ error: `Ya existe un color de cable con el código "${cleanCode}"` });
      return;
    }

    const orderRes = await pool.query(
      'SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS next_order FROM wire_color_definitions'
    );

    const { rows } = await pool.query(
      `INSERT INTO wire_color_definitions (code, name, primary_hex, stripe_hex, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [cleanCode, cleanName, primary_hex, stripe_hex || '', orderRes.rows[0].next_order]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear color de cable' });
  }
});

// Update wire color
wireColorsRouter.put('/:id', async (req, res) => {
  try {
    if (!req.authUser?.permissions.can_manage_colors) {
      res.status(403).json({ error: 'No tienes permiso para gestionar colores de cables.' });
      return;
    }
    const id = Number(req.params.id);
    const { code, name, primary_hex, stripe_hex } = req.body;

    const cleanCode = code ? String(code).trim().toUpperCase() : null;
    const cleanName = name ? String(name).trim() : null;

    const { rows } = await pool.query(
      `UPDATE wire_color_definitions
       SET code = COALESCE($1, code),
           name = COALESCE($2, name),
           primary_hex = COALESCE($3, primary_hex),
           stripe_hex = COALESCE($4, stripe_hex)
       WHERE id = $5
       RETURNING *`,
      [cleanCode, cleanName, primary_hex, stripe_hex, id]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: 'Color de cable no encontrado' });
      return;
    }

    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar color de cable' });
  }
});

// Delete wire color
wireColorsRouter.delete('/:id', async (req, res) => {
  try {
    if (!req.authUser?.permissions.can_manage_colors) {
      res.status(403).json({ error: 'No tienes permiso para gestionar colores de cables.' });
      return;
    }
    const id = Number(req.params.id);
    await pool.query('DELETE FROM wire_color_definitions WHERE id = $1', [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar color de cable' });
  }
});

// ---- Wire Color Translations (Spanish / Manufacturer terms -> Standard Wire Codes) ----

function normalizeTerm(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

wireColorsRouter.get('/translations', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM wire_color_translations ORDER BY source_term ASC'
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener traducciones de colores' });
  }
});

wireColorsRouter.post('/translations', async (req, res) => {
  try {
    if (!req.authUser?.permissions.can_manage_colors) {
      res.status(403).json({ error: 'No tienes permiso para gestionar traducciones de colores.' });
      return;
    }
    const { source_term, target_code, notes = '' } = req.body;
    if (!source_term || !target_code) {
      res.status(400).json({ error: 'El texto en español/origen y el código destino son obligatorios.' });
      return;
    }

    const cleanSource = normalizeTerm(String(source_term));
    const cleanTarget = String(target_code).trim().toUpperCase();

    const { rows } = await pool.query(
      `INSERT INTO wire_color_translations (source_term, target_code, notes)
       VALUES ($1, $2, $3)
       ON CONFLICT (source_term)
       DO UPDATE SET target_code = EXCLUDED.target_code, notes = EXCLUDED.notes
       RETURNING *`,
      [cleanSource, cleanTarget, String(notes || '').trim()]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al guardar traducción de color' });
  }
});

wireColorsRouter.put('/translations/:id', async (req, res) => {
  try {
    if (!req.authUser?.permissions.can_manage_colors) {
      res.status(403).json({ error: 'No tienes permiso para gestionar traducciones de colores.' });
      return;
    }
    const id = Number(req.params.id);
    const { source_term, target_code, notes } = req.body;
    const cleanSource = source_term ? normalizeTerm(String(source_term)) : null;
    const cleanTarget = target_code ? String(target_code).trim().toUpperCase() : null;

    const { rows } = await pool.query(
      `UPDATE wire_color_translations
       SET source_term = COALESCE($1, source_term),
           target_code = COALESCE($2, target_code),
           notes = COALESCE($3, notes)
       WHERE id = $4
       RETURNING *`,
      [cleanSource, cleanTarget, notes, id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Traducción no encontrada' });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar traducción' });
  }
});

wireColorsRouter.delete('/translations/:id', async (req, res) => {
  try {
    if (!req.authUser?.permissions.can_manage_colors) {
      res.status(403).json({ error: 'No tienes permiso para gestionar traducciones de colores.' });
      return;
    }
    const id = Number(req.params.id);
    await pool.query('DELETE FROM wire_color_translations WHERE id = $1', [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar traducción' });
  }
});
