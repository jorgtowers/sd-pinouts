import { Router } from 'express';
import { pool } from '../db.js';
import type { AuthUserContext } from '../auth.js';

export const vehiclesRouter = Router();

function canAccessVehicle(user: AuthUserContext, vehicle: { owner_id: number | null; is_public_catalog: boolean }): boolean {
  if (user.role === 'admin') return true;
  if (vehicle.is_public_catalog) return true;
  return vehicle.owner_id === user.effective_owner_id;
}

function canModifyVehicle(user: AuthUserContext, vehicle: { owner_id: number | null }): boolean {
  if (user.role === 'admin') return true;
  if (!user.permissions.can_edit) return false;
  return vehicle.owner_id === user.effective_owner_id;
}

// List vehicles accessible to the authenticated user
vehiclesRouter.get('/', async (req, res) => {
  try {
    const user = req.authUser!;
    const whereClause =
      user.role === 'admin'
        ? ''
        : 'WHERE v.owner_id = $1 OR v.is_public_catalog = TRUE';
    const params = user.role === 'admin' ? [] : [user.effective_owner_id];

    const { rows } = await pool.query(
      `
      SELECT
        v.*,
        u.full_name AS owner_name,
        (SELECT COUNT(*)::int FROM ecu_connectors ec WHERE ec.vehicle_id = v.id) AS ecu_connector_count,
        (SELECT COUNT(*)::int FROM component_connectors cc WHERE cc.vehicle_id = v.id) AS component_connector_count,
        (SELECT COUNT(*)::int FROM ecu_pins ep
           JOIN ecu_connectors ec ON ec.id = ep.ecu_connector_id
           WHERE ec.vehicle_id = v.id AND ep.pin_type <> 'unused') AS configured_pins_count,
        (SELECT COUNT(*)::int FROM ecu_pins ep
           JOIN ecu_connectors ec ON ec.id = ep.ecu_connector_id
           WHERE ec.vehicle_id = v.id AND ep.validated = TRUE) AS validated_pins_count
      FROM vehicles v
      LEFT JOIN users u ON u.id = v.owner_id
      ${whereClause}
      ORDER BY v.updated_at DESC, v.id DESC
    `,
      params
    );

    res.json(
      rows.map((v) => ({
        ...v,
        can_edit_this: canModifyVehicle(user, v),
      }))
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener vehículos' });
  }
});

// Get full vehicle detail
vehiclesRouter.get('/:id', async (req, res) => {
  try {
    const user = req.authUser!;
    const vehicleId = Number(req.params.id);
    if (!Number.isInteger(vehicleId)) {
      res.status(400).json({ error: 'ID inválido' });
      return;
    }

    const vehicleRes = await pool.query(
      `SELECT v.*, u.full_name AS owner_name
       FROM vehicles v
       LEFT JOIN users u ON u.id = v.owner_id
       WHERE v.id = $1`,
      [vehicleId]
    );
    if (vehicleRes.rows.length === 0) {
      res.status(404).json({ error: 'Vehículo no encontrado' });
      return;
    }

    const vehicle = vehicleRes.rows[0];
    if (!canAccessVehicle(user, vehicle)) {
      res.status(403).json({ error: 'No tienes permiso para ver esta ECU.' });
      return;
    }

    const ecuConnRes = await pool.query(
      'SELECT * FROM ecu_connectors WHERE vehicle_id = $1 ORDER BY sort_order ASC, id ASC',
      [vehicleId]
    );

    const ecuConnectorIds = ecuConnRes.rows.map((c) => c.id);
    let ecuPins: Record<string, unknown>[] = [];
    if (ecuConnectorIds.length > 0) {
      const pinsRes = await pool.query(
        `SELECT * FROM ecu_pins
         WHERE ecu_connector_id = ANY($1::int[])
         ORDER BY row_index ASC, col_index ASC`,
        [ecuConnectorIds]
      );
      ecuPins = pinsRes.rows;
    }

    const ecuConnectors = ecuConnRes.rows.map((conn) => ({
      ...conn,
      pins: ecuPins.filter((p) => p.ecu_connector_id === conn.id),
    }));

    const compConnRes = await pool.query(
      'SELECT * FROM component_connectors WHERE vehicle_id = $1 ORDER BY sort_order ASC, id ASC',
      [vehicleId]
    );
    const compConnectorIds = compConnRes.rows.map((c) => c.id);
    let compPins: Record<string, unknown>[] = [];
    if (compConnectorIds.length > 0) {
      const cpRes = await pool.query(
        `SELECT * FROM component_pins
         WHERE component_connector_id = ANY($1::int[])
         ORDER BY row_index ASC, col_index ASC`,
        [compConnectorIds]
      );
      compPins = cpRes.rows;
    }

    const componentConnectors = compConnRes.rows.map((conn) => ({
      ...conn,
      pins: compPins.filter((p) => p.component_connector_id === conn.id),
    }));

    res.json({
      ...vehicle,
      can_edit_this: canModifyVehicle(user, vehicle),
      ecu_connectors: ecuConnectors,
      component_connectors: componentConnectors,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cargar detalle del vehículo' });
  }
});

// Create vehicle (with subscription quota & permission enforcement)
vehiclesRouter.post('/', async (req, res) => {
  try {
    const user = req.authUser!;
    if (!user.permissions.can_create) {
      res.status(403).json({
        error: user.permissions.subscription_active
          ? 'Tu rol no tiene permiso para crear nuevas ECUs.'
          : 'Tu suscripción no está activa. Activa o renueva un plan para crear ECUs.',
      });
      return;
    }

    if (
      user.permissions.max_ecus !== null &&
      user.permissions.ecus_used >= user.permissions.max_ecus
    ) {
      res.status(403).json({
        error: `Has alcanzado el límite de ${user.permissions.max_ecus} ECUs de tu ${user.plan?.name || 'plan actual'}. Actualiza tu suscripción ($40 hasta 100 ECUs o $100 ilimitado).`,
      });
      return;
    }

    const {
      make,
      model,
      year,
      engine = '',
      ecu_code = '',
      validation_status = 'en_progreso',
      notes = '',
      is_public_catalog = false,
    } = req.body;

    if (!make || !model || !year) {
      res.status(400).json({ error: 'Marca, modelo y año son obligatorios' });
      return;
    }

    const isCatalog = user.role === 'admin' ? Boolean(is_public_catalog) : false;

    const { rows } = await pool.query(
      `INSERT INTO vehicles (make, model, year, engine, ecu_code, validation_status, notes, owner_id, is_public_catalog)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        make.trim(),
        model.trim(),
        Number(year),
        engine.trim(),
        ecu_code.trim(),
        validation_status,
        notes,
        user.effective_owner_id,
        isCatalog,
      ]
    );
    res.status(201).json({ ...rows[0], can_edit_this: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear vehículo' });
  }
});

// Clone a public catalog vehicle into the user's own quota so they can edit it
vehiclesRouter.post('/:id/clone', async (req, res) => {
  const client = await pool.connect();
  try {
    const user = req.authUser!;
    if (!user.permissions.can_create) {
      res.status(403).json({ error: 'No tienes permiso para duplicar/crear ECUs.' });
      return;
    }
    if (
      user.permissions.max_ecus !== null &&
      user.permissions.ecus_used >= user.permissions.max_ecus
    ) {
      res.status(403).json({
        error: `Has alcanzado el límite de ${user.permissions.max_ecus} ECUs de tu plan. Actualiza tu suscripción para clonar esta ECU.`,
      });
      return;
    }

    const sourceId = Number(req.params.id);
    const srcRes = await client.query('SELECT * FROM vehicles WHERE id = $1', [sourceId]);
    if (srcRes.rows.length === 0) {
      res.status(404).json({ error: 'Vehículo origen no encontrado' });
      return;
    }
    const src = srcRes.rows[0];
    if (!canAccessVehicle(user, src)) {
      res.status(403).json({ error: 'No tienes acceso a este vehículo.' });
      return;
    }

    await client.query('BEGIN');

    const newVehRes = await client.query(
      `INSERT INTO vehicles (make, model, year, engine, ecu_code, validation_status, notes, owner_id, is_public_catalog)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)
       RETURNING *`,
      [
        src.make,
        `${src.model} (Mi copia)`,
        src.year,
        src.engine,
        src.ecu_code,
        'en_progreso',
        src.notes,
        user.effective_owner_id,
      ]
    );
    const newVehId: number = newVehRes.rows[0].id;

    // Clone ECU connectors & pins, keeping oldPinId -> newPinId map for component links
    const pinIdMap = new Map<number, number>();
    const connsRes = await client.query(
      'SELECT * FROM ecu_connectors WHERE vehicle_id = $1 ORDER BY sort_order ASC, id ASC',
      [sourceId]
    );
    for (const c of connsRes.rows) {
      const newConnRes = await client.query(
        `INSERT INTO ecu_connectors (vehicle_id, name, code, shell_color, rows, cols, numbering_type, numbering_direction, sort_order, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [newVehId, c.name, c.code, c.shell_color, c.rows, c.cols, c.numbering_type, c.numbering_direction, c.sort_order, c.notes]
      );
      const newConnId: number = newConnRes.rows[0].id;

      const pinsRes = await client.query(
        'SELECT * FROM ecu_pins WHERE ecu_connector_id = $1 ORDER BY row_index ASC, col_index ASC',
        [c.id]
      );
      for (const p of pinsRes.rows) {
        const npRes = await client.query(
          `INSERT INTO ecu_pins (ecu_connector_id, row_index, col_index, pin_label, pin_type, category, subcategory, function_label, wire_color, voltage_note, circuit_code, notes, validated)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           RETURNING id`,
          [newConnId, p.row_index, p.col_index, p.pin_label, p.pin_type, p.category, p.subcategory, p.function_label, p.wire_color, p.voltage_note, p.circuit_code, p.notes, p.validated]
        );
        pinIdMap.set(p.id, npRes.rows[0].id);
      }
    }

    // Clone component connectors & pins
    const compsRes = await client.query(
      'SELECT * FROM component_connectors WHERE vehicle_id = $1 ORDER BY sort_order ASC, id ASC',
      [sourceId]
    );
    for (const cc of compsRes.rows) {
      const newCompRes = await client.query(
        `INSERT INTO component_connectors (vehicle_id, name, code, accent_color, rows, cols, numbering_type, notes, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [newVehId, cc.name, cc.code, cc.accent_color, cc.rows, cc.cols, cc.numbering_type, cc.notes, cc.sort_order]
      );
      const newCompId: number = newCompRes.rows[0].id;

      const cpRes = await client.query(
        'SELECT * FROM component_pins WHERE component_connector_id = $1 ORDER BY row_index ASC, col_index ASC',
        [cc.id]
      );
      for (const cp of cpRes.rows) {
        const mappedEcuPinId = cp.ecu_pin_id ? (pinIdMap.get(cp.ecu_pin_id) ?? null) : null;
        await client.query(
          `INSERT INTO component_pins (component_connector_id, row_index, col_index, pin_label, ecu_pin_id, pin_type, function_label, wire_color, voltage_note, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [newCompId, cp.row_index, cp.col_index, cp.pin_label, mappedEcuPinId, cp.pin_type, cp.function_label, cp.wire_color, cp.voltage_note, cp.notes]
        );
      }
    }

    await client.query('COMMIT');
    res.status(201).json({ ...newVehRes.rows[0], can_edit_this: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error al clonar vehículo' });
  } finally {
    client.release();
  }
});

// Update vehicle
vehiclesRouter.put('/:id', async (req, res) => {
  try {
    const user = req.authUser!;
    const vehicleId = Number(req.params.id);
    const existingRes = await pool.query('SELECT * FROM vehicles WHERE id = $1', [vehicleId]);
    if (existingRes.rows.length === 0) {
      res.status(404).json({ error: 'Vehículo no encontrado' });
      return;
    }
    if (!canModifyVehicle(user, existingRes.rows[0])) {
      res.status(403).json({ error: 'No tienes permiso para editar esta ECU.' });
      return;
    }

    const { make, model, year, engine, ecu_code, validation_status, notes, is_public_catalog } = req.body;
    const nextPublic =
      user.role === 'admin' && is_public_catalog !== undefined
        ? Boolean(is_public_catalog)
        : existingRes.rows[0].is_public_catalog;

    const { rows } = await pool.query(
      `UPDATE vehicles
       SET make = COALESCE($1, make),
           model = COALESCE($2, model),
           year = COALESCE($3, year),
           engine = COALESCE($4, engine),
           ecu_code = COALESCE($5, ecu_code),
           validation_status = COALESCE($6, validation_status),
           notes = COALESCE($7, notes),
           is_public_catalog = $8,
           updated_at = NOW()
       WHERE id = $9
       RETURNING *`,
      [make, model, year ? Number(year) : null, engine, ecu_code, validation_status, notes, nextPublic, vehicleId]
    );
    res.json({ ...rows[0], can_edit_this: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar vehículo' });
  }
});

// Delete vehicle
vehiclesRouter.delete('/:id', async (req, res) => {
  try {
    const user = req.authUser!;
    const vehicleId = Number(req.params.id);
    const existingRes = await pool.query('SELECT * FROM vehicles WHERE id = $1', [vehicleId]);
    if (existingRes.rows.length === 0) {
      res.status(404).json({ error: 'Vehículo no encontrado' });
      return;
    }
    const isOwner = existingRes.rows[0].owner_id === user.effective_owner_id;
    if (user.role !== 'admin' && !(user.permissions.can_delete && isOwner)) {
      res.status(403).json({ error: 'No tienes permiso para eliminar esta ECU.' });
      return;
    }

    await pool.query('DELETE FROM vehicles WHERE id = $1', [vehicleId]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar vehículo' });
  }
});
