import { Router } from 'express';
import { pool, generatePinLabel } from '../db.js';

export const componentConnectorsRouter = Router();

async function ensureCanEditVehicleComp(user: Express.Request['authUser'], vehicleId: number): Promise<boolean> {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (!user.permissions.can_edit) return false;
  const r = await pool.query('SELECT owner_id FROM vehicles WHERE id = $1', [vehicleId]);
  return r.rows.length > 0 && r.rows[0].owner_id === user.effective_owner_id;
}

interface ComponentPinInput {
  row_index: number;
  col_index: number;
  pin_label?: string;
  ecu_pin_id?: number | null;
  pin_type?: string;
  function_label?: string;
  wire_color?: string;
  voltage_note?: string;
  notes?: string;
}

// Create external component connector (CKP, CMP, TPS, etc.) with pins & ECU pin links
componentConnectorsRouter.post('/', async (req, res) => {
  const client = await pool.connect();
  try {
    const {
      vehicle_id,
      name,
      code,
      accent_color = '#0EA5E9',
      rows = 1,
      cols = 3,
      numbering_type = 'alpha',
      notes = '',
      validated = false,
      pins = [],
    } = req.body;

    if (!vehicle_id || !name || !code) {
      res.status(400).json({ error: 'vehicle_id, name y code son obligatorios' });
      return;
    }

    if (!(await ensureCanEditVehicleComp(req.authUser, Number(vehicle_id)))) {
      res.status(403).json({ error: 'No tienes permiso para modificar conectores en esta ECU.' });
      return;
    }

    const rCount = Math.max(1, Math.min(12, Number(rows)));
    const cCount = Math.max(1, Math.min(24, Number(cols)));

    await client.query('BEGIN');

    const sortRes = await client.query(
      'SELECT COALESCE(MAX(sort_order), -1)::int + 1 AS next_order FROM component_connectors WHERE vehicle_id = $1',
      [vehicle_id]
    );

    const connRes = await client.query(
      `INSERT INTO component_connectors
         (vehicle_id, name, code, accent_color, rows, cols, numbering_type, notes, sort_order, validated)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        vehicle_id,
        name.trim(),
        code.trim().toUpperCase(),
        accent_color,
        rCount,
        cCount,
        numbering_type,
        notes,
        sortRes.rows[0].next_order,
        Boolean(validated),
      ]
    );
    const connector = connRes.rows[0];

    const inputMap = new Map<string, ComponentPinInput>();
    for (const p of pins as ComponentPinInput[]) {
      inputMap.set(`${p.row_index}-${p.col_index}`, p);
    }

    const createdPins = [];
    for (let r = 0; r < rCount; r++) {
      for (let c = 0; c < cCount; c++) {
        const provided = inputMap.get(`${r}-${c}`);
        const defaultLabel = generatePinLabel(r, c, rCount, cCount, numbering_type, 'row_ltr');
        const pinRes = await client.query(
          `INSERT INTO component_pins
             (component_connector_id, row_index, col_index, pin_label, ecu_pin_id, pin_type, function_label, wire_color, voltage_note, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING *`,
          [
            connector.id,
            r,
            c,
            provided?.pin_label?.trim() || defaultLabel,
            provided?.ecu_pin_id ?? null,
            provided?.pin_type || 'signal',
            provided?.function_label || '',
            provided?.wire_color || '',
            provided?.voltage_note || '',
            provided?.notes || '',
          ]
        );
        createdPins.push(pinRes.rows[0]);
      }
    }

    await client.query('UPDATE vehicles SET updated_at = NOW() WHERE id = $1', [vehicle_id]);
    await client.query('COMMIT');

    res.status(201).json({ ...connector, pins: createdPins });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error al crear conector de componente' });
  } finally {
    client.release();
  }
});

// Reorder component connectors for a vehicle
componentConnectorsRouter.put('/reorder', async (req, res) => {
  const client = await pool.connect();
  try {
    const { vehicle_id, ordered_ids } = req.body;
    if (!vehicle_id || !Array.isArray(ordered_ids) || ordered_ids.length === 0) {
      res.status(400).json({ error: 'vehicle_id y ordered_ids son obligatorios' });
      return;
    }

    if (!(await ensureCanEditVehicleComp(req.authUser, Number(vehicle_id)))) {
      res.status(403).json({ error: 'No tienes permiso para reordenar conectores en esta ECU.' });
      return;
    }

    await client.query('BEGIN');
    for (let i = 0; i < ordered_ids.length; i++) {
      await client.query(
        'UPDATE component_connectors SET sort_order = $1 WHERE id = $2 AND vehicle_id = $3',
        [i, Number(ordered_ids[i]), Number(vehicle_id)]
      );
    }
    await client.query('UPDATE vehicles SET updated_at = NOW() WHERE id = $1', [Number(vehicle_id)]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error al reordenar conectores de sensores' });
  } finally {
    client.release();
  }
});

// Update component connector and replace/sync its pins
componentConnectorsRouter.put('/:id', async (req, res) => {
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    const { name, code, accent_color, rows, cols, numbering_type, notes, validated, pins } = req.body;

    await client.query('BEGIN');

    const existingRes = await client.query('SELECT * FROM component_connectors WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Conector de componente no encontrado' });
      return;
    }

    const current = existingRes.rows[0];
    if (!(await ensureCanEditVehicleComp(req.authUser, current.vehicle_id))) {
      await client.query('ROLLBACK');
      res.status(403).json({ error: 'No tienes permiso para modificar conectores en esta ECU.' });
      return;
    }
    const rCount = rows !== undefined ? Math.max(1, Math.min(12, Number(rows))) : current.rows;
    const cCount = cols !== undefined ? Math.max(1, Math.min(24, Number(cols))) : current.cols;
    const numType = numbering_type ?? current.numbering_type;

    const updatedRes = await client.query(
      `UPDATE component_connectors
       SET name = COALESCE($1, name),
           code = COALESCE($2, code),
           accent_color = COALESCE($3, accent_color),
           rows = $4,
           cols = $5,
           numbering_type = $6,
           notes = COALESCE($7, notes),
           validated = COALESCE($8, validated)
       WHERE id = $9
       RETURNING *`,
      [
        name,
        code ? code.trim().toUpperCase() : null,
        accent_color,
        rCount,
        cCount,
        numType,
        notes,
        validated !== undefined ? Boolean(validated) : null,
        id,
      ]
    );

    if (Array.isArray(pins)) {
      await client.query('DELETE FROM component_pins WHERE component_connector_id = $1', [id]);

      const inputMap = new Map<string, ComponentPinInput>();
      for (const p of pins as ComponentPinInput[]) {
        inputMap.set(`${p.row_index}-${p.col_index}`, p);
      }

      for (let r = 0; r < rCount; r++) {
        for (let c = 0; c < cCount; c++) {
          const provided = inputMap.get(`${r}-${c}`);
          const defaultLabel = generatePinLabel(r, c, rCount, cCount, numType, 'row_ltr');
          await client.query(
            `INSERT INTO component_pins
               (component_connector_id, row_index, col_index, pin_label, ecu_pin_id, pin_type, function_label, wire_color, voltage_note, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              id,
              r,
              c,
              provided?.pin_label?.trim() || defaultLabel,
              provided?.ecu_pin_id ?? null,
              provided?.pin_type || 'signal',
              provided?.function_label || '',
              provided?.wire_color || '',
              provided?.voltage_note || '',
              provided?.notes || '',
            ]
          );
        }
      }
    }

    const pinsRes = await client.query(
      'SELECT * FROM component_pins WHERE component_connector_id = $1 ORDER BY row_index ASC, col_index ASC',
      [id]
    );

    await client.query('UPDATE vehicles SET updated_at = NOW() WHERE id = $1', [current.vehicle_id]);
    await client.query('COMMIT');

    res.json({ ...updatedRes.rows[0], pins: pinsRes.rows });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar conector de componente' });
  } finally {
    client.release();
  }
});

// Delete component connector
componentConnectorsRouter.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const cur = await pool.query('SELECT vehicle_id FROM component_connectors WHERE id = $1', [id]);
    if (cur.rows.length === 0) {
      res.status(404).json({ error: 'Conector no encontrado' });
      return;
    }
    if (!(await ensureCanEditVehicleComp(req.authUser, cur.rows[0].vehicle_id))) {
      res.status(403).json({ error: 'No tienes permiso para eliminar conectores en esta ECU.' });
      return;
    }
    await pool.query('DELETE FROM component_connectors WHERE id = $1', [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar conector de componente' });
  }
});
