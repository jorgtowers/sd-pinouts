import { Router } from 'express';
import { pool } from '../db.js';

export const pinsRouter = Router();

async function ensureCanEditPin(user: Express.Request['authUser'], pinId: number): Promise<boolean> {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (!user.permissions.can_edit) return false;
  const r = await pool.query(
    `SELECT v.owner_id
     FROM ecu_pins ep
     JOIN ecu_connectors ec ON ec.id = ep.ecu_connector_id
     JOIN vehicles v ON v.id = ec.vehicle_id
     WHERE ep.id = $1`,
    [pinId]
  );
  return r.rows.length > 0 && r.rows[0].owner_id === user.effective_owner_id;
}

// Bulk import/update ECU pins for a vehicle (from Excel/CSV import)
pinsRouter.post('/bulk-import', async (req, res) => {
  const client = await pool.connect();
  try {
    const user = req.authUser!;
    const { vehicle_id, items, overwrite_empty = false } = req.body;

    if (!vehicle_id || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'vehicle_id e items son obligatorios' });
      return;
    }

    const vRes = await client.query('SELECT owner_id FROM vehicles WHERE id = $1', [
      Number(vehicle_id),
    ]);
    if (vRes.rows.length === 0) {
      res.status(404).json({ error: 'Vehículo no encontrado' });
      return;
    }
    const isAllowed =
      user.role === 'admin' ||
      (user.permissions.can_edit && vRes.rows[0].owner_id === user.effective_owner_id);
    if (!isAllowed) {
      res.status(403).json({ error: 'No tienes permiso para importar pines en esta ECU.' });
      return;
    }

    // Load all connectors and pins of this vehicle for fast matching
    const connsRes = await client.query(
      'SELECT id, code, name FROM ecu_connectors WHERE vehicle_id = $1',
      [Number(vehicle_id)]
    );
    const connIds = connsRes.rows.map((c) => c.id);
    if (connIds.length === 0) {
      res.status(400).json({ error: 'Esta ECU no tiene conectores creados aún.' });
      return;
    }

    const pinsRes = await client.query(
      'SELECT * FROM ecu_pins WHERE ecu_connector_id = ANY($1::int[])',
      [connIds]
    );

    // Build lookup by `${ecu_connector_id}:${pin_label.toUpperCase()}`
    const pinLookup = new Map<string, Record<string, unknown>>();
    for (const p of pinsRes.rows) {
      pinLookup.set(`${p.ecu_connector_id}:${String(p.pin_label).trim().toUpperCase()}`, p);
    }

    await client.query('BEGIN');
    let updatedCount = 0;
    const notFound: string[] = [];

    for (const raw of items) {
      const connId = Number(raw.ecu_connector_id);
      const pinLabelKey = String(raw.pin_label ?? '').trim().toUpperCase();
      if (!connId || !pinLabelKey) continue;

      const existing = pinLookup.get(`${connId}:${pinLabelKey}`);
      if (!existing) {
        notFound.push(`Conector#${connId} Pin ${pinLabelKey}`);
        continue;
      }

      const pick = (incoming: unknown, current: unknown): string => {
        const val = incoming !== undefined && incoming !== null ? String(incoming).trim() : '';
        if (overwrite_empty) return val;
        return val !== '' ? val : String(current ?? '');
      };

      const nextPinType =
        raw.pin_type && String(raw.pin_type).trim() !== ''
          ? String(raw.pin_type).trim()
          : String(existing.pin_type ?? 'unused');

      const nextValidated =
        typeof raw.validated === 'boolean'
          ? raw.validated
          : Boolean(existing.validated);

      const isFreeImport = nextPinType === 'unused' && raw.is_free_pin === true;

      if (isFreeImport) {
        await client.query(
          `UPDATE ecu_pins
           SET pin_type = 'unused',
               category = '',
               subcategory = '',
               function_label = '',
               wire_color = '',
               voltage_note = '',
               circuit_code = '',
               notes = $1,
               validated = FALSE
           WHERE id = $2`,
          [pick(raw.notes, ''), existing.id]
        );
      } else {
        await client.query(
          `UPDATE ecu_pins
           SET pin_type = $1,
               category = $2,
               subcategory = $3,
               function_label = $4,
               wire_color = $5,
               voltage_note = $6,
               circuit_code = $7,
               notes = $8,
               validated = $9
           WHERE id = $10`,
          [
            nextPinType,
            pick(raw.category, existing.category),
            pick(raw.subcategory, existing.subcategory),
            pick(raw.function_label, existing.function_label),
            pick(raw.wire_color, existing.wire_color).toUpperCase(),
            pick(raw.voltage_note, existing.voltage_note),
            pick(raw.circuit_code, existing.circuit_code),
            pick(raw.notes, existing.notes),
            nextValidated,
            existing.id,
          ]
        );
      }
      updatedCount += 1;
    }

    await client.query('UPDATE vehicles SET updated_at = NOW() WHERE id = $1', [
      Number(vehicle_id),
    ]);
    await client.query('COMMIT');

    res.json({
      ok: true,
      updated_count: updatedCount,
      not_found_count: notFound.length,
      not_found: notFound.slice(0, 20),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error al importar pines desde Excel' });
  } finally {
    client.release();
  }
});

// Update single ECU pin
pinsRouter.put('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!(await ensureCanEditPin(req.authUser, id))) {
      res.status(403).json({ error: 'No tienes permiso para editar pines en esta ECU.' });
      return;
    }
    const {
      pin_label,
      pin_type,
      category,
      subcategory,
      function_label,
      wire_color,
      voltage_note,
      circuit_code,
      notes,
      validated,
    } = req.body;

    const { rows } = await pool.query(
      `UPDATE ecu_pins
       SET pin_label = COALESCE($1, pin_label),
           pin_type = COALESCE($2, pin_type),
           category = COALESCE($3, category),
           subcategory = COALESCE($4, subcategory),
           function_label = COALESCE($5, function_label),
           wire_color = COALESCE($6, wire_color),
           voltage_note = COALESCE($7, voltage_note),
           circuit_code = COALESCE($8, circuit_code),
           notes = COALESCE($9, notes),
           validated = COALESCE($10, validated)
       WHERE id = $11
       RETURNING *`,
      [
        pin_label,
        pin_type,
        category,
        subcategory,
        function_label,
        wire_color,
        voltage_note,
        circuit_code,
        notes,
        validated,
        id,
      ]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: 'Pin no encontrado' });
      return;
    }

    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar pin' });
  }
});

// Quick reset/clear single ECU pin
pinsRouter.post('/:id/clear', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!(await ensureCanEditPin(req.authUser, id))) {
      res.status(403).json({ error: 'No tienes permiso para editar pines en esta ECU.' });
      return;
    }
    const { rows } = await pool.query(
      `UPDATE ecu_pins
       SET pin_type = 'unused',
           category = '',
           subcategory = '',
           function_label = '',
           wire_color = '',
           voltage_note = '',
           circuit_code = '',
           notes = '',
           validated = FALSE
       WHERE id = $1
       RETURNING *`,
      [id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Pin no encontrado' });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al limpiar pin' });
  }
});
