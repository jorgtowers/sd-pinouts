import { Router } from 'express';
import { pool } from '../db.js';
import type { AuthUserContext } from '../auth.js';

export const vehiclesRouter = Router();

async function canAccessVehicle(user: AuthUserContext, vehicleId: number): Promise<boolean> {
  if (user.role === 'admin') return true;
  if (!user.permissions.subscription_active) return false;
  const r = await pool.query(
    `SELECT 1 FROM user_vehicle_access
     WHERE user_id = $1 AND vehicle_id = $2 AND status = 'approved'
     LIMIT 1`,
    [user.effective_owner_id, vehicleId]
  );
  return r.rows.length > 0;
}

// List vehicles accessible to the authenticated user
// Admin: ALL ECUs (global catalog + non-public)
// Subscriber / Technician: ONLY ECUs approved by Admin for their subscription
vehiclesRouter.get('/', async (req, res) => {
  try {
    const user = req.authUser!;
    if (user.role === 'admin') {
      const { rows } = await pool.query(`
        SELECT
          v.*,
          u.full_name AS owner_name,
          u.email AS owner_email,
          (SELECT COUNT(*)::int FROM ecu_connectors ec WHERE ec.vehicle_id = v.id) AS ecu_connector_count,
          (SELECT COUNT(*)::int FROM component_connectors cc WHERE cc.vehicle_id = v.id) AS component_connector_count,
          (SELECT COUNT(*)::int FROM ecu_pins ep
             JOIN ecu_connectors ec ON ec.id = ep.ecu_connector_id
             WHERE ec.vehicle_id = v.id AND ep.pin_type <> 'unused') AS configured_pins_count,
          (SELECT COUNT(*)::int FROM ecu_pins ep
             JOIN ecu_connectors ec ON ec.id = ep.ecu_connector_id
             WHERE ec.vehicle_id = v.id AND ep.validated = TRUE) AS validated_pins_count,
          (SELECT COUNT(*)::int FROM user_vehicle_access uva WHERE uva.vehicle_id = v.id AND uva.status = 'approved') AS approved_subscribers_count,
          (SELECT COUNT(*)::int FROM user_vehicle_access uva WHERE uva.vehicle_id = v.id AND uva.status = 'pending') AS pending_requests_count
        FROM vehicles v
        LEFT JOIN users u ON u.id = v.owner_id
        ORDER BY v.updated_at DESC, v.id DESC
      `);

      res.json(
        rows.map((v) => ({
          ...v,
          can_edit_this: true,
        }))
      );
      return;
    }

    if (!user.permissions.subscription_active) {
      res.json([]);
      return;
    }

    const { rows } = await pool.query(
      `
      SELECT
        v.*,
        u.full_name AS owner_name,
        uva.status AS access_status,
        uva.reviewed_at AS access_approved_at,
        (SELECT COUNT(*)::int FROM ecu_connectors ec WHERE ec.vehicle_id = v.id) AS ecu_connector_count,
        (SELECT COUNT(*)::int FROM component_connectors cc WHERE cc.vehicle_id = v.id) AS component_connector_count,
        (SELECT COUNT(*)::int FROM ecu_pins ep
           JOIN ecu_connectors ec ON ec.id = ep.ecu_connector_id
           WHERE ec.vehicle_id = v.id AND ep.pin_type <> 'unused') AS configured_pins_count,
        (SELECT COUNT(*)::int FROM ecu_pins ep
           JOIN ecu_connectors ec ON ec.id = ep.ecu_connector_id
           WHERE ec.vehicle_id = v.id AND ep.validated = TRUE) AS validated_pins_count
      FROM user_vehicle_access uva
      JOIN vehicles v ON v.id = uva.vehicle_id
      LEFT JOIN users u ON u.id = v.owner_id
      WHERE uva.user_id = $1 AND uva.status = 'approved'
      ORDER BY uva.reviewed_at DESC NULLS LAST, v.make ASC, v.model ASC
    `,
      [user.effective_owner_id]
    );

    res.json(
      rows.map((v) => ({
        ...v,
        can_edit_this: false,
      }))
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener vehículos' });
  }
});

// Global catalog available for Subscribers to browse & request access
vehiclesRouter.get('/catalog', async (req, res) => {
  try {
    const user = req.authUser!;
    const { rows } = await pool.query(
      `
      SELECT
        v.id, v.make, v.model, v.year, v.engine, v.ecu_code,
        v.validation_status, v.notes, v.is_public_catalog, v.updated_at,
        (SELECT COUNT(*)::int FROM ecu_connectors ec WHERE ec.vehicle_id = v.id) AS ecu_connector_count,
        (SELECT COUNT(*)::int FROM component_connectors cc WHERE cc.vehicle_id = v.id) AS component_connector_count,
        (SELECT COUNT(*)::int FROM ecu_pins ep
           JOIN ecu_connectors ec ON ec.id = ep.ecu_connector_id
           WHERE ec.vehicle_id = v.id AND ep.pin_type <> 'unused') AS configured_pins_count,
        uva.id AS access_id,
        uva.status AS access_status,
        uva.request_notes,
        uva.admin_notes,
        uva.requested_at,
        uva.reviewed_at
      FROM vehicles v
      LEFT JOIN user_vehicle_access uva
        ON uva.vehicle_id = v.id AND uva.user_id = $1
      WHERE v.is_public_catalog = TRUE
      ORDER BY
        CASE uva.status
          WHEN 'approved' THEN 0
          WHEN 'pending' THEN 1
          ELSE 2
        END,
        v.make ASC, v.model ASC, v.year DESC
    `,
      [user.effective_owner_id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cargar catálogo de ECUs disponibles' });
  }
});

// Subscriber requests access to a Global Catalog ECU (requires Admin approval)
vehiclesRouter.post('/:id/request', async (req, res) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'subscriber') {
      res.status(403).json({
        error:
          user.role === 'admin'
            ? 'Como administrador ya tienes acceso total a todas las ECUs.'
            : 'Solo el suscriptor titular puede solicitar nuevas ECUs para el taller.',
      });
      return;
    }

    if (!user.permissions.subscription_active) {
      res.status(403).json({
        error: 'Tu suscripción no está activa. Activa o renueva tu plan para solicitar ECUs.',
      });
      return;
    }

    const vehicleId = Number(req.params.id);
    if (!Number.isInteger(vehicleId)) {
      res.status(400).json({ error: 'ID de ECU inválido' });
      return;
    }

    const vRes = await pool.query(
      'SELECT id, make, model, year, is_public_catalog FROM vehicles WHERE id = $1',
      [vehicleId]
    );
    if (vRes.rows.length === 0 || !vRes.rows[0].is_public_catalog) {
      res.status(404).json({ error: 'Esta ECU no está disponible en el catálogo global.' });
      return;
    }

    const existingRes = await pool.query(
      'SELECT * FROM user_vehicle_access WHERE user_id = $1 AND vehicle_id = $2',
      [user.id, vehicleId]
    );

    if (existingRes.rows.length > 0 && existingRes.rows[0].status === 'approved') {
      res.status(409).json({ error: 'Ya tienes esta ECU aprobada en tu listado.' });
      return;
    }

    const isAlreadyPending =
      existingRes.rows.length > 0 && existingRes.rows[0].status === 'pending';

    // Check subscription quota (approved + pending)
    if (!isAlreadyPending && user.permissions.max_ecus !== null) {
      const committed = user.permissions.ecus_used + user.permissions.pending_ecu_requests;
      if (committed >= user.permissions.max_ecus) {
        res.status(403).json({
          error: `Has alcanzado tu límite de ${user.permissions.max_ecus} ECU(s) (${user.permissions.ecus_used} aprobadas + ${user.permissions.pending_ecu_requests} pendientes). Aumenta la cantidad de ECUs o mejora tu plan en Mi Panel.`,
        });
        return;
      }
    }

    const requestNotes = typeof req.body?.request_notes === 'string' ? req.body.request_notes.trim() : '';

    const { rows } = await pool.query(
      `INSERT INTO user_vehicle_access (user_id, vehicle_id, status, request_notes, admin_notes, requested_at, reviewed_at, reviewed_by)
       VALUES ($1, $2, 'pending', $3, '', NOW(), NULL, NULL)
       ON CONFLICT (user_id, vehicle_id) DO UPDATE
         SET status = 'pending',
             request_notes = EXCLUDED.request_notes,
             admin_notes = '',
             requested_at = NOW(),
             reviewed_at = NULL,
             reviewed_by = NULL
       RETURNING *`,
      [user.id, vehicleId, requestNotes]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al solicitar acceso a la ECU' });
  }
});

// Subscriber cancels their own pending ECU request
vehiclesRouter.delete('/:id/request', async (req, res) => {
  try {
    const user = req.authUser!;
    const vehicleId = Number(req.params.id);
    if (!Number.isInteger(vehicleId)) {
      res.status(400).json({ error: 'ID inválido' });
      return;
    }

    const delRes = await pool.query(
      `DELETE FROM user_vehicle_access
       WHERE user_id = $1 AND vehicle_id = $2 AND status = 'pending'
       RETURNING id`,
      [user.effective_owner_id, vehicleId]
    );
    if (delRes.rows.length === 0) {
      res.status(404).json({ error: 'No hay una solicitud pendiente para esta ECU.' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cancelar solicitud' });
  }
});

// Get full vehicle detail (enforces approved access & plan connector visibility)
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
    const allowed = await canAccessVehicle(user, vehicleId);
    if (!allowed) {
      res.status(403).json({
        error: 'Esta ECU no está aprobada en tu suscripción. Solicítala desde el Catálogo de ECUs.',
      });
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

    // Enforce plan connector visibility: Plan Inicial does NOT receive external connectors
    let componentConnectors: Record<string, unknown>[] = [];
    if (user.permissions.can_view_connectors) {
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

      componentConnectors = compConnRes.rows.map((conn) => ({
        ...conn,
        pins: compPins.filter((p) => p.component_connector_id === conn.id),
      }));
    }

    res.json({
      ...vehicle,
      can_edit_this: user.role === 'admin',
      ecu_connectors: ecuConnectors,
      component_connectors: componentConnectors,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cargar detalle del vehículo' });
  }
});

// Create vehicle (Admin ONLY)
vehiclesRouter.post('/', async (req, res) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({
        error: 'Solo el administrador puede crear nuevas ECUs. Solicita ECUs desde el catálogo.',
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
        user.id,
        Boolean(is_public_catalog),
      ]
    );
    res.status(201).json({ ...rows[0], can_edit_this: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear vehículo' });
  }
});

// Clone an ECU (Admin ONLY)
vehiclesRouter.post('/:id/clone', async (req, res) => {
  const client = await pool.connect();
  try {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Solo el administrador puede clonar ECUs.' });
      return;
    }

    const sourceId = Number(req.params.id);
    const srcRes = await client.query('SELECT * FROM vehicles WHERE id = $1', [sourceId]);
    if (srcRes.rows.length === 0) {
      res.status(404).json({ error: 'Vehículo origen no encontrado' });
      return;
    }
    const src = srcRes.rows[0];

    await client.query('BEGIN');

    const newVehRes = await client.query(
      `INSERT INTO vehicles (make, model, year, engine, ecu_code, validation_status, notes, owner_id, is_public_catalog)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)
       RETURNING *`,
      [
        src.make,
        `${src.model} (Copia)`,
        src.year,
        src.engine,
        src.ecu_code,
        'borrador',
        src.notes,
        user.id,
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
        `INSERT INTO ecu_connectors (vehicle_id, name, code, shell_color, rows, cols, numbering_type, numbering_direction, sort_order, notes, validated)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id`,
        [
          newVehId,
          c.name,
          c.code,
          c.shell_color,
          c.rows,
          c.cols,
          c.numbering_type,
          c.numbering_direction,
          c.sort_order,
          c.notes,
          Boolean(c.validated),
        ]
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
          [
            newConnId,
            p.row_index,
            p.col_index,
            p.pin_label,
            p.pin_type,
            p.category,
            p.subcategory,
            p.function_label,
            p.wire_color,
            p.voltage_note,
            p.circuit_code,
            p.notes,
            p.validated,
          ]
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
        `INSERT INTO component_connectors (vehicle_id, name, code, accent_color, rows, cols, numbering_type, notes, sort_order, validated)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          newVehId,
          cc.name,
          cc.code,
          cc.accent_color,
          cc.rows,
          cc.cols,
          cc.numbering_type,
          cc.notes,
          cc.sort_order,
          Boolean(cc.validated),
        ]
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
          [
            newCompId,
            cp.row_index,
            cp.col_index,
            cp.pin_label,
            mappedEcuPinId,
            cp.pin_type,
            cp.function_label,
            cp.wire_color,
            cp.voltage_note,
            cp.notes,
          ]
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

// Update vehicle (Admin ONLY)
vehiclesRouter.put('/:id', async (req, res) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Solo el administrador puede editar ECUs.' });
      return;
    }

    const vehicleId = Number(req.params.id);
    const existingRes = await pool.query('SELECT * FROM vehicles WHERE id = $1', [vehicleId]);
    if (existingRes.rows.length === 0) {
      res.status(404).json({ error: 'Vehículo no encontrado' });
      return;
    }

    const { make, model, year, engine, ecu_code, validation_status, notes, is_public_catalog } = req.body;
    const nextPublic =
      is_public_catalog !== undefined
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

// Delete vehicle (Admin ONLY)
vehiclesRouter.delete('/:id', async (req, res) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Solo el administrador puede eliminar ECUs.' });
      return;
    }

    const vehicleId = Number(req.params.id);
    const existingRes = await pool.query('SELECT id FROM vehicles WHERE id = $1', [vehicleId]);
    if (existingRes.rows.length === 0) {
      res.status(404).json({ error: 'Vehículo no encontrado' });
      return;
    }

    await pool.query('DELETE FROM vehicles WHERE id = $1', [vehicleId]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar vehículo' });
  }
});
