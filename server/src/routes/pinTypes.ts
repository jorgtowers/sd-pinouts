import { Router } from 'express';
import { pool } from '../db.js';

export const pinTypesRouter = Router();

function slugifyKey(label: string): string {
  const base = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return base || `color_${Date.now()}`;
}

// List all pin types / colors
pinTypesRouter.get('/', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM pin_type_definitions ORDER BY sort_order ASC, id ASC'
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener colores/tipos de pin' });
  }
});

// Create custom pin color/type
pinTypesRouter.post('/', async (req, res) => {
  try {
    if (!req.authUser?.permissions.can_manage_colors) {
      res.status(403).json({ error: 'No tienes permiso para gestionar colores de pines.' });
      return;
    }
    const {
      label,
      short_label,
      voltage_hint = '',
      color_hex = '#3B82F6',
      is_dark_surface = false,
    } = req.body;

    if (!label || !String(label).trim()) {
      res.status(400).json({ error: 'El nombre del color/tipo es obligatorio' });
      return;
    }

    const trimmedLabel = String(label).trim();
    const trimmedShort =
      String(short_label || trimmedLabel.slice(0, 8))
        .trim()
        .toUpperCase()
        .slice(0, 12);

    let key = slugifyKey(trimmedLabel);
    const existsRes = await pool.query(
      'SELECT 1 FROM pin_type_definitions WHERE key = $1',
      [key]
    );
    if (existsRes.rows.length > 0) {
      key = `${key}_${Math.floor(Math.random() * 900 + 100)}`;
    }

    const orderRes = await pool.query(
      "SELECT COALESCE(MAX(sort_order), 0)::int AS max_order FROM pin_type_definitions WHERE key <> 'unused'"
    );
    const nextOrder = orderRes.rows[0].max_order + 1;

    // Keep 'unused' always last
    await pool.query(
      "UPDATE pin_type_definitions SET sort_order = $1 WHERE key = 'unused'",
      [nextOrder + 10]
    );

    const { rows } = await pool.query(
      `INSERT INTO pin_type_definitions
         (key, label, short_label, voltage_hint, color_hex, is_dark_surface, is_system, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, FALSE, $7)
       RETURNING *`,
      [key, trimmedLabel, trimmedShort, voltage_hint, color_hex, Boolean(is_dark_surface), nextOrder]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear color/tipo de pin' });
  }
});

// Update pin color/type
pinTypesRouter.put('/:id', async (req, res) => {
  try {
    if (!req.authUser?.permissions.can_manage_colors) {
      res.status(403).json({ error: 'No tienes permiso para gestionar colores de pines.' });
      return;
    }
    const id = Number(req.params.id);
    const { label, short_label, voltage_hint, color_hex, is_dark_surface } = req.body;

    const { rows } = await pool.query(
      `UPDATE pin_type_definitions
       SET label = COALESCE($1, label),
           short_label = COALESCE($2, short_label),
           voltage_hint = COALESCE($3, voltage_hint),
           color_hex = COALESCE($4, color_hex),
           is_dark_surface = COALESCE($5, is_dark_surface)
       WHERE id = $6
       RETURNING *`,
      [
        label ? String(label).trim() : null,
        short_label ? String(short_label).trim().toUpperCase().slice(0, 12) : null,
        voltage_hint,
        color_hex,
        is_dark_surface,
        id,
      ]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: 'Color/tipo no encontrado' });
      return;
    }

    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar color/tipo' });
  }
});

// Delete custom pin color/type (and reset any pins using it to 'unused')
pinTypesRouter.delete('/:id', async (req, res) => {
  if (!req.authUser?.permissions.can_manage_colors) {
    res.status(403).json({ error: 'No tienes permiso para gestionar colores de pines.' });
    return;
  }
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT * FROM pin_type_definitions WHERE id = $1',
      [id]
    );
    if (existing.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Color/tipo no encontrado' });
      return;
    }

    const row = existing.rows[0];
    if (row.key === 'unused') {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'No se puede eliminar el tipo base Libre / Sin uso' });
      return;
    }

    await client.query("UPDATE ecu_pins SET pin_type = 'unused' WHERE pin_type = $1", [row.key]);
    await client.query("UPDATE component_pins SET pin_type = 'signal' WHERE pin_type = $1", [row.key]);
    await client.query('DELETE FROM pin_type_definitions WHERE id = $1', [id]);

    await client.query('COMMIT');
    res.status(204).send();
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar color/tipo' });
  } finally {
    client.release();
  }
});
