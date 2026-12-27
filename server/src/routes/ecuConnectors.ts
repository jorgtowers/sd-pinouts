import { Router } from 'express';
import { pool, generatePinLabel } from '../db.js';

export const ecuConnectorsRouter = Router();

async function ensureCanEditVehicle(user: Express.Request['authUser'], vehicleId: number): Promise<boolean> {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (!user.permissions.can_edit) return false;
  const r = await pool.query('SELECT owner_id FROM vehicles WHERE id = $1', [vehicleId]);
  return r.rows.length > 0 && r.rows[0].owner_id === user.effective_owner_id;
}

// Create ECU connector and auto-generate its grid of pins
ecuConnectorsRouter.post('/', async (req, res) => {
  const client = await pool.connect();
  try {
    const {
      vehicle_id,
      name,
      code,
      shell_color = 'blue',
      rows = 2,
      cols = 40,
      numbering_type = 'numeric',
      numbering_direction = 'row_ltr',
      notes = '',
      validated = false,
    } = req.body;

    if (!vehicle_id || !name || !code) {
      res.status(400).json({ error: 'vehicle_id, name y code son obligatorios' });
      return;
    }

    if (!(await ensureCanEditVehicle(req.authUser, Number(vehicle_id)))) {
      res.status(403).json({ error: 'No tienes permiso para editar esta ECU.' });
      return;
    }

    const cleanCode = code.trim().toUpperCase();
    const dupRes = await client.query(
      'SELECT id, name FROM ecu_connectors WHERE vehicle_id = $1 AND UPPER(code) = $2',
      [vehicle_id, cleanCode]
    );
    if (dupRes.rows.length > 0) {
      res.status(409).json({
        error: `Ya existe un conector con el código "${cleanCode}" (${dupRes.rows[0].name}) en esta ECU. Usa un código único (ej. C2, C3, C4).`,
      });
      return;
    }

    const rCount = Math.max(1, Math.min(20, Number(rows)));
    const cCount = Math.max(1, Math.min(60, Number(cols)));

    await client.query('BEGIN');

    const sortRes = await client.query(
      'SELECT COALESCE(MAX(sort_order), -1)::int + 1 AS next_order FROM ecu_connectors WHERE vehicle_id = $1',
      [vehicle_id]
    );

    const connRes = await client.query(
      `INSERT INTO ecu_connectors
         (vehicle_id, name, code, shell_color, rows, cols, numbering_type, numbering_direction, sort_order, notes, validated)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        vehicle_id,
        name.trim(),
        code.trim().toUpperCase(),
        shell_color,
        rCount,
        cCount,
        numbering_type,
        numbering_direction,
        sortRes.rows[0].next_order,
        notes,
        Boolean(validated),
      ]
    );

    const connector = connRes.rows[0];
    const pins = [];

    for (let r = 0; r < rCount; r++) {
      for (let c = 0; c < cCount; c++) {
        const label = generatePinLabel(r, c, rCount, cCount, numbering_type, numbering_direction);
        const pinRes = await client.query(
          `INSERT INTO ecu_pins (ecu_connector_id, row_index, col_index, pin_label, pin_type)
           VALUES ($1, $2, $3, $4, 'unused')
           RETURNING *`,
          [connector.id, r, c, label]
        );
        pins.push(pinRes.rows[0]);
      }
    }

    await client.query('UPDATE vehicles SET updated_at = NOW() WHERE id = $1', [vehicle_id]);
    await client.query('COMMIT');

    res.status(201).json({ ...connector, pins });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error al crear conector de ECU' });
  } finally {
    client.release();
  }
});

// Reorder ECU connectors for a vehicle
ecuConnectorsRouter.put('/reorder', async (req, res) => {
  const client = await pool.connect();
  try {
    const { vehicle_id, ordered_ids } = req.body;
    if (!vehicle_id || !Array.isArray(ordered_ids) || ordered_ids.length === 0) {
      res.status(400).json({ error: 'vehicle_id y ordered_ids son obligatorios' });
      return;
    }

    if (!(await ensureCanEditVehicle(req.authUser, Number(vehicle_id)))) {
      res.status(403).json({ error: 'No tienes permiso para reordenar conectores de esta ECU.' });
      return;
    }

    await client.query('BEGIN');
    for (let i = 0; i < ordered_ids.length; i++) {
      await client.query(
        'UPDATE ecu_connectors SET sort_order = $1 WHERE id = $2 AND vehicle_id = $3',
        [i, Number(ordered_ids[i]), Number(vehicle_id)]
      );
    }
    await client.query('UPDATE vehicles SET updated_at = NOW() WHERE id = $1', [Number(vehicle_id)]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error al reordenar conectores de ECU' });
  } finally {
    client.release();
  }
});

// Update ECU connector (metadata or dimensions/numbering)
ecuConnectorsRouter.put('/:id', async (req, res) => {
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    const {
      name,
      code,
      shell_color,
      rows,
      cols,
      numbering_type,
      numbering_direction,
      notes,
      validated,
      relabel_pins = false,
    } = req.body;

    await client.query('BEGIN');

    const existingRes = await client.query('SELECT * FROM ecu_connectors WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Conector no encontrado' });
      return;
    }

    const current = existingRes.rows[0];
    if (!(await ensureCanEditVehicle(req.authUser, current.vehicle_id))) {
      await client.query('ROLLBACK');
      res.status(403).json({ error: 'No tienes permiso para editar esta ECU.' });
      return;
    }
    if (code !== undefined) {
      const cleanCode = String(code).trim().toUpperCase();
      const dupRes = await client.query(
        'SELECT id, name FROM ecu_connectors WHERE vehicle_id = $1 AND UPPER(code) = $2 AND id <> $3',
        [current.vehicle_id, cleanCode, id]
      );
      if (dupRes.rows.length > 0) {
        await client.query('ROLLBACK');
        res.status(409).json({
          error: `Ya existe otro conector con el código "${cleanCode}" (${dupRes.rows[0].name}) en esta ECU.`,
        });
        return;
      }
    }

    const rCount = rows !== undefined ? Math.max(1, Math.min(20, Number(rows))) : current.rows;
    const cCount = cols !== undefined ? Math.max(1, Math.min(60, Number(cols))) : current.cols;
    const numType = numbering_type ?? current.numbering_type;
    const numDir = numbering_direction ?? current.numbering_direction;

    const updatedRes = await client.query(
      `UPDATE ecu_connectors
       SET name = COALESCE($1, name),
           code = COALESCE($2, code),
           shell_color = COALESCE($3, shell_color),
           rows = $4,
           cols = $5,
           numbering_type = $6,
           numbering_direction = $7,
           notes = COALESCE($8, notes),
           validated = COALESCE($9, validated)
       WHERE id = $10
       RETURNING *`,
      [
        name,
        code ? String(code).trim().toUpperCase() : null,
        shell_color,
        rCount,
        cCount,
        numType,
        numDir,
        notes,
        validated !== undefined ? Boolean(validated) : null,
        id,
      ]
    );

    const dimensionsChanged = rCount !== current.rows || cCount !== current.cols;
    const numberingChanged = numType !== current.numbering_type || numDir !== current.numbering_direction;

    if (dimensionsChanged || numberingChanged || relabel_pins) {
      // Remove pins outside new bounds
      await client.query(
        'DELETE FROM ecu_pins WHERE ecu_connector_id = $1 AND (row_index >= $2 OR col_index >= $3)',
        [id, rCount, cCount]
      );

      // Upsert grid cells
      for (let r = 0; r < rCount; r++) {
        for (let c = 0; c < cCount; c++) {
          const label = generatePinLabel(r, c, rCount, cCount, numType, numDir);
          await client.query(
            `INSERT INTO ecu_pins (ecu_connector_id, row_index, col_index, pin_label, pin_type)
             VALUES ($1, $2, $3, $4, 'unused')
             ON CONFLICT (ecu_connector_id, row_index, col_index)
             DO UPDATE SET pin_label = EXCLUDED.pin_label`,
            [id, r, c, label]
          );
        }
      }
    }

    const pinsRes = await client.query(
      'SELECT * FROM ecu_pins WHERE ecu_connector_id = $1 ORDER BY row_index ASC, col_index ASC',
      [id]
    );

    await client.query('UPDATE vehicles SET updated_at = NOW() WHERE id = $1', [current.vehicle_id]);
    await client.query('COMMIT');

    res.json({ ...updatedRes.rows[0], pins: pinsRes.rows });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar conector de ECU' });
  } finally {
    client.release();
  }
});

// Delete ECU connector
ecuConnectorsRouter.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const cur = await pool.query('SELECT vehicle_id FROM ecu_connectors WHERE id = $1', [id]);
    if (cur.rows.length === 0) {
      res.status(404).json({ error: 'Conector no encontrado' });
      return;
    }
    if (!(await ensureCanEditVehicle(req.authUser, cur.rows[0].vehicle_id))) {
      res.status(403).json({ error: 'No tienes permiso para eliminar conectores en esta ECU.' });
      return;
    }
    await pool.query('DELETE FROM ecu_connectors WHERE id = $1', [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar conector' });
  }
});
