import { Router } from 'express';
import { pool } from '../db.js';
import {
  computeEffectivePlanLimits,
  hashPassword,
  requireAdmin,
  requireAuth,
} from '../auth.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

function formatPlanRow(p: Record<string, unknown>) {
  return {
    ...p,
    price_usd: Number(p.price_usd),
    price_per_ecu_usd: Number(p.price_per_ecu_usd ?? 20),
    pricing_mode: p.pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed',
    allow_colors: Boolean(p.allow_colors),
    allow_connectors: Boolean(p.allow_connectors),
    allow_wiring_diagram: Boolean(p.allow_wiring_diagram),
    allow_export: Boolean(p.allow_export),
    allow_print: Boolean(p.allow_print),
    allow_create: Boolean(p.allow_create),
    allow_edit: Boolean(p.allow_edit),
  };
}

// Overview KPIs for Admin Control Panel
adminRouter.get('/overview', async (_req, res) => {
  try {
    const statsRes = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS total_users,
        (SELECT COUNT(*)::int FROM users WHERE role = 'admin') AS total_admins,
        (SELECT COUNT(*)::int FROM users WHERE role = 'subscriber') AS total_subscribers,
        (SELECT COUNT(*)::int FROM users WHERE role = 'subscriber' AND is_active = TRUE AND subscription_status = 'active') AS active_subscribers,
        (SELECT COUNT(*)::int FROM users WHERE role = 'technician') AS total_technicians,
        (SELECT COUNT(*)::int FROM vehicles) AS total_ecus,
        (SELECT COUNT(*)::int FROM vehicles WHERE is_public_catalog = TRUE) AS public_ecus,
        (SELECT COUNT(*)::int FROM vehicles WHERE is_public_catalog = FALSE) AS private_ecus,
        (SELECT COUNT(*)::int FROM user_vehicle_access WHERE status = 'pending') AS pending_ecu_requests,
        (SELECT COUNT(*)::int FROM user_vehicle_access WHERE status = 'approved') AS approved_ecu_assignments,
        (SELECT COALESCE(SUM(
            CASE
              WHEN sp.pricing_mode = 'per_ecu'
                THEN sp.price_per_ecu_usd * GREATEST(
                  (SELECT COUNT(*) FROM user_vehicle_access uva WHERE uva.user_id = u.id AND uva.status = 'approved'),
                  1
                )
              ELSE sp.price_usd
            END
          ), 0)::float
           FROM users u
           JOIN subscription_plans sp ON sp.id = u.plan_id
           WHERE u.role = 'subscriber' AND u.is_active = TRUE AND u.subscription_status = 'active') AS estimated_mrr_usd
    `);
    res.json(statsRes.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cargar métricas de administración' });
  }
});

// List all users with plan, parent subscriber, contracted ECUs & approved ECU count
adminRouter.get('/users', async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        u.id, u.full_name, u.email, u.role, u.is_active,
        u.plan_id, u.contracted_ecus, u.subscription_status, u.subscription_expires_at,
        u.parent_subscriber_id, u.can_create, u.can_edit, u.can_export,
        u.notes, u.created_at, u.updated_at,
        sp.name AS plan_name, sp.code AS plan_code, sp.price_usd AS plan_price_usd,
        sp.pricing_mode AS plan_pricing_mode, sp.price_per_ecu_usd AS plan_price_per_ecu_usd,
        sp.max_ecus AS plan_max_ecus,
        ps.full_name AS parent_subscriber_name,
        (SELECT COUNT(*)::int FROM user_vehicle_access uva WHERE uva.user_id = u.id AND uva.status = 'approved') AS ecus_count,
        (SELECT COUNT(*)::int FROM user_vehicle_access uva WHERE uva.user_id = u.id AND uva.status = 'pending') AS pending_ecus_count,
        (SELECT COUNT(*)::int FROM users t WHERE t.parent_subscriber_id = u.id AND t.role = 'technician') AS technicians_count
      FROM users u
      LEFT JOIN subscription_plans sp ON sp.id = u.plan_id
      LEFT JOIN users ps ON ps.id = u.parent_subscriber_id
      ORDER BY
        CASE u.role WHEN 'admin' THEN 0 WHEN 'subscriber' THEN 1 ELSE 2 END,
        u.created_at DESC
    `);
    res.json(
      rows.map((r) => {
        const pricingMode = r.plan_pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed';
        const { maxEcus, monthlyPriceUsd } = r.plan_id
          ? computeEffectivePlanLimits(
              {
                pricing_mode: pricingMode,
                price_usd: Number(r.plan_price_usd ?? 0),
                price_per_ecu_usd: Number(r.plan_price_per_ecu_usd ?? 20),
                max_ecus: r.plan_max_ecus,
              },
              Number(r.ecus_count ?? 0)
            )
          : { maxEcus: null, monthlyPriceUsd: 0 };

        return {
          ...r,
          contracted_ecus: Number(r.contracted_ecus ?? 1),
          plan_price_usd: r.plan_price_usd !== null ? Number(r.plan_price_usd) : null,
          plan_price_per_ecu_usd:
            r.plan_price_per_ecu_usd !== null ? Number(r.plan_price_per_ecu_usd) : null,
          effective_max_ecus: r.role === 'admin' ? null : maxEcus,
          monthly_price_usd: r.role === 'subscriber' ? monthlyPriceUsd : 0,
        };
      })
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener usuarios' });
  }
});

// Admin creates user (admin, subscriber, or technician)
adminRouter.post('/users', async (req, res) => {
  try {
    const {
      full_name,
      email,
      password,
      role = 'subscriber',
      is_active = true,
      plan_id = null,
      contracted_ecus = 1,
      subscription_status = 'active',
      subscription_expires_at = null,
      parent_subscriber_id = null,
      can_export = false,
      notes = '',
    } = req.body;

    if (!full_name || !email || !password) {
      res.status(400).json({ error: 'Nombre, correo y contraseña son obligatorios.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const exists = await pool.query('SELECT 1 FROM users WHERE email = $1', [cleanEmail]);
    if (exists.rows.length > 0) {
      res.status(409).json({ error: 'Ya existe un usuario con ese correo.' });
      return;
    }

    const validRole = ['admin', 'subscriber', 'technician'].includes(role) ? role : 'subscriber';
    const isAdminRole = validRole === 'admin';
    const expiresVal = subscription_expires_at
      ? new Date(subscription_expires_at)
      : validRole === 'subscriber'
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        : null;

    const { rows } = await pool.query(
      `INSERT INTO users
         (full_name, email, password_hash, role, is_active, plan_id, contracted_ecus, subscription_status, subscription_expires_at, parent_subscriber_id, can_create, can_edit, can_export, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id, full_name, email, role, is_active, plan_id, contracted_ecus, subscription_status, subscription_expires_at, parent_subscriber_id, can_create, can_edit, can_export, notes, created_at`,
      [
        String(full_name).trim(),
        cleanEmail,
        hashPassword(String(password)),
        validRole,
        Boolean(is_active),
        plan_id ? Number(plan_id) : null,
        Math.max(1, Number(contracted_ecus) || 1),
        subscription_status,
        expiresVal,
        parent_subscriber_id ? Number(parent_subscriber_id) : null,
        isAdminRole,
        isAdminRole,
        isAdminRole ? true : Boolean(can_export),
        notes,
      ]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear usuario' });
  }
});

// Admin updates any user's role, plan, contracted ECUs, subscription status, or permissions
adminRouter.put('/users/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      full_name,
      email,
      password,
      role,
      is_active,
      plan_id,
      contracted_ecus,
      subscription_status,
      subscription_expires_at,
      parent_subscriber_id,
      can_export,
      notes,
    } = req.body;

    if (id === req.authUser!.id && (is_active === false || (role && role !== 'admin'))) {
      res.status(400).json({ error: 'No puedes desactivar ni quitar el rol Admin a tu propia cuenta.' });
      return;
    }

    const currentRes = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
    if (currentRes.rows.length === 0) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const cur = currentRes.rows[0];
    const nextRole = role ?? cur.role;
    const isAdminRole = nextRole === 'admin';

    const newPasswordHash =
      password && String(password).trim().length >= 6
        ? hashPassword(String(password).trim())
        : cur.password_hash;

    const { rows } = await pool.query(
      `UPDATE users
       SET full_name = $1,
           email = $2,
           password_hash = $3,
           role = $4,
           is_active = $5,
           plan_id = $6,
           contracted_ecus = $7,
           subscription_status = $8,
           subscription_expires_at = $9,
           parent_subscriber_id = $10,
           can_create = $11,
           can_edit = $12,
           can_export = $13,
           notes = $14,
           updated_at = NOW()
       WHERE id = $15
       RETURNING id, full_name, email, role, is_active, plan_id, contracted_ecus, subscription_status, subscription_expires_at, parent_subscriber_id, can_create, can_edit, can_export, notes, created_at`,
      [
        full_name !== undefined ? String(full_name).trim() : cur.full_name,
        email !== undefined ? String(email).trim().toLowerCase() : cur.email,
        newPasswordHash,
        nextRole,
        is_active !== undefined ? Boolean(is_active) : cur.is_active,
        plan_id !== undefined ? (plan_id ? Number(plan_id) : null) : cur.plan_id,
        contracted_ecus !== undefined
          ? Math.max(1, Number(contracted_ecus) || 1)
          : Number(cur.contracted_ecus ?? 1),
        subscription_status ?? cur.subscription_status,
        subscription_expires_at !== undefined
          ? subscription_expires_at
            ? new Date(subscription_expires_at)
            : null
          : cur.subscription_expires_at,
        parent_subscriber_id !== undefined
          ? parent_subscriber_id
            ? Number(parent_subscriber_id)
            : null
          : cur.parent_subscriber_id,
        isAdminRole,
        isAdminRole,
        can_export !== undefined ? Boolean(can_export) : cur.can_export,
        notes !== undefined ? notes : cur.notes,
        id,
      ]
    );

    if (is_active === false) {
      await pool.query('DELETE FROM user_sessions WHERE user_id = $1', [id]);
    }

    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar usuario' });
  }
});

// Admin deletes user
adminRouter.delete('/users/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (id === req.authUser!.id) {
      res.status(400).json({ error: 'No puedes eliminar tu propia cuenta de administrador.' });
      return;
    }
    await pool.query('DELETE FROM users WHERE id = $1', [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar usuario' });
  }
});

// Admin manages Subscription Plans
adminRouter.get('/plans', async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        sp.*,
        (SELECT COUNT(*)::int FROM users u WHERE u.plan_id = sp.id AND u.role = 'subscriber') AS subscribers_count
      FROM subscription_plans sp
      ORDER BY sp.sort_order ASC, sp.price_usd ASC
    `);
    res.json(rows.map(formatPlanRow));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener planes' });
  }
});

adminRouter.post('/plans', async (req, res) => {
  try {
    const {
      code,
      name,
      price_usd = 20,
      pricing_mode = 'fixed',
      price_per_ecu_usd = 20,
      max_ecus = null,
      allow_colors = false,
      allow_connectors = false,
      allow_wiring_diagram = false,
      allow_export = false,
      allow_print = false,
      max_technicians = 1,
      description = '',
      is_active = true,
    } = req.body;

    if (!name) {
      res.status(400).json({ error: 'El nombre del plan es obligatorio.' });
      return;
    }

    const cleanCode = (code && String(code).trim().toLowerCase()) || `plan_${Date.now()}`;
    const safeMode = pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed';

    const orderRes = await pool.query(
      'SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS next_order FROM subscription_plans'
    );

    const { rows } = await pool.query(
      `INSERT INTO subscription_plans
         (code, name, price_usd, pricing_mode, price_per_ecu_usd, max_ecus, allow_colors, allow_connectors, allow_wiring_diagram, allow_export, allow_print, allow_create, allow_edit, max_technicians, description, is_active, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, FALSE, FALSE, $12, $13, $14, $15)
       RETURNING *`,
      [
        cleanCode,
        String(name).trim(),
        Number(price_usd),
        safeMode,
        Number(price_per_ecu_usd),
        max_ecus === '' || max_ecus === null ? null : Number(max_ecus),
        Boolean(allow_colors),
        Boolean(allow_connectors),
        Boolean(allow_wiring_diagram),
        Boolean(allow_export),
        Boolean(allow_print),
        max_technicians === '' || max_technicians === null ? null : Number(max_technicians),
        description,
        Boolean(is_active),
        orderRes.rows[0].next_order,
      ]
    );
    res.status(201).json(formatPlanRow(rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear plan' });
  }
});

adminRouter.put('/plans/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      name,
      price_usd,
      pricing_mode,
      price_per_ecu_usd,
      max_ecus,
      allow_colors,
      allow_connectors,
      allow_wiring_diagram,
      allow_export,
      allow_print,
      max_technicians,
      description,
      is_active,
    } = req.body;

    const curRes = await pool.query('SELECT * FROM subscription_plans WHERE id = $1', [id]);
    if (curRes.rows.length === 0) {
      res.status(404).json({ error: 'Plan no encontrado.' });
      return;
    }
    const cur = curRes.rows[0];

    const { rows } = await pool.query(
      `UPDATE subscription_plans
       SET name = $1,
           price_usd = $2,
           pricing_mode = $3,
           price_per_ecu_usd = $4,
           max_ecus = $5,
           allow_colors = $6,
           allow_connectors = $7,
           allow_wiring_diagram = $8,
           allow_export = $9,
           allow_print = $10,
           max_technicians = $11,
           description = $12,
           is_active = $13
       WHERE id = $14
       RETURNING *`,
      [
        name !== undefined ? String(name).trim() : cur.name,
        price_usd !== undefined ? Number(price_usd) : cur.price_usd,
        pricing_mode !== undefined ? (pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed') : cur.pricing_mode,
        price_per_ecu_usd !== undefined ? Number(price_per_ecu_usd) : cur.price_per_ecu_usd,
        max_ecus !== undefined ? (max_ecus === '' || max_ecus === null ? null : Number(max_ecus)) : cur.max_ecus,
        allow_colors !== undefined ? Boolean(allow_colors) : cur.allow_colors,
        allow_connectors !== undefined ? Boolean(allow_connectors) : cur.allow_connectors,
        allow_wiring_diagram !== undefined ? Boolean(allow_wiring_diagram) : cur.allow_wiring_diagram,
        allow_export !== undefined ? Boolean(allow_export) : cur.allow_export,
        allow_print !== undefined ? Boolean(allow_print) : cur.allow_print,
        max_technicians !== undefined
          ? max_technicians === '' || max_technicians === null
            ? null
            : Number(max_technicians)
          : cur.max_technicians,
        description !== undefined ? description : cur.description,
        is_active !== undefined ? Boolean(is_active) : cur.is_active,
        id,
      ]
    );
    res.json(formatPlanRow(rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar plan' });
  }
});

// Admin views ALL ECUs in the system (global catalog + non-public) with subscriber counts
adminRouter.get('/vehicles', async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        v.id, v.make, v.model, v.year, v.engine, v.ecu_code, v.validation_status,
        v.owner_id, v.is_public_catalog, v.updated_at,
        u.full_name AS owner_name, u.email AS owner_email, u.role AS owner_role,
        (SELECT COUNT(*)::int FROM ecu_connectors ec WHERE ec.vehicle_id = v.id) AS ecu_connector_count,
        (SELECT COUNT(*)::int FROM component_connectors cc WHERE cc.vehicle_id = v.id) AS component_connector_count,
        (SELECT COUNT(*)::int FROM ecu_pins ep
           JOIN ecu_connectors ec ON ec.id = ep.ecu_connector_id
           WHERE ec.vehicle_id = v.id AND ep.pin_type <> 'unused') AS configured_pins_count,
        (SELECT COUNT(*)::int FROM user_vehicle_access uva WHERE uva.vehicle_id = v.id AND uva.status = 'approved') AS approved_subscribers_count,
        (SELECT COUNT(*)::int FROM user_vehicle_access uva WHERE uva.vehicle_id = v.id AND uva.status = 'pending') AS pending_requests_count
      FROM vehicles v
      LEFT JOIN users u ON u.id = v.owner_id
      ORDER BY v.is_public_catalog DESC, v.updated_at DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al listar ECUs del sistema' });
  }
});

adminRouter.put('/vehicles/:id/visibility', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { is_public_catalog } = req.body;
    const { rows } = await pool.query(
      'UPDATE vehicles SET is_public_catalog = $1, updated_at = NOW() WHERE id = $2 RETURNING id, is_public_catalog',
      [Boolean(is_public_catalog), id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Vehículo no encontrado' });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cambiar visibilidad del vehículo' });
  }
});

// ── ECU Access Requests & Approvals (Subscriber <-> ECU) ──

adminRouter.get('/ecu-requests', async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        uva.id,
        uva.user_id,
        uva.vehicle_id,
        uva.status,
        uva.request_notes,
        uva.admin_notes,
        uva.requested_at,
        uva.reviewed_at,
        u.full_name AS subscriber_name,
        u.email AS subscriber_email,
        u.contracted_ecus AS subscriber_contracted_ecus,
        u.subscription_status AS subscriber_status,
        sp.name AS plan_name,
        sp.pricing_mode AS plan_pricing_mode,
        sp.price_usd AS plan_price_usd,
        sp.price_per_ecu_usd AS plan_price_per_ecu_usd,
        sp.max_ecus AS plan_max_ecus,
        (SELECT COUNT(*)::int FROM user_vehicle_access x WHERE x.user_id = u.id AND x.status = 'approved') AS subscriber_approved_count,
        v.make,
        v.model,
        v.year,
        v.engine,
        v.ecu_code,
        v.validation_status,
        v.is_public_catalog,
        rev.full_name AS reviewed_by_name
      FROM user_vehicle_access uva
      JOIN users u ON u.id = uva.user_id
      LEFT JOIN subscription_plans sp ON sp.id = u.plan_id
      JOIN vehicles v ON v.id = uva.vehicle_id
      LEFT JOIN users rev ON rev.id = uva.reviewed_by
      ORDER BY
        CASE uva.status
          WHEN 'pending' THEN 0
          WHEN 'approved' THEN 1
          WHEN 'rejected' THEN 2
          ELSE 3
        END,
        uva.requested_at DESC
    `);

    res.json(
      rows.map((r) => {
        const pricingMode = r.plan_pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed';
        const { maxEcus } = computeEffectivePlanLimits(
          r.plan_name
            ? {
                pricing_mode: pricingMode,
                price_usd: Number(r.plan_price_usd ?? 0),
                price_per_ecu_usd: Number(r.plan_price_per_ecu_usd ?? 20),
                max_ecus: r.plan_max_ecus,
              }
            : null,
          Number(r.subscriber_contracted_ecus ?? 1)
        );
        return {
          ...r,
          subscriber_max_ecus: maxEcus,
        };
      })
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cargar solicitudes de ECUs' });
  }
});

// Approve, reject, or revoke a subscriber's ECU access request
adminRouter.put('/ecu-requests/:id', async (req, res) => {
  try {
    const accessId = Number(req.params.id);
    const { status, admin_notes = '', force = false } = req.body;

    if (!['approved', 'rejected', 'revoked', 'pending'].includes(status)) {
      res.status(400).json({ error: 'Estado inválido. Usa approved, rejected, revoked o pending.' });
      return;
    }

    const curRes = await pool.query(
      `SELECT uva.*, u.contracted_ecus, sp.pricing_mode, sp.price_usd, sp.price_per_ecu_usd, sp.max_ecus
       FROM user_vehicle_access uva
       JOIN users u ON u.id = uva.user_id
       LEFT JOIN subscription_plans sp ON sp.id = u.plan_id
       WHERE uva.id = $1`,
      [accessId]
    );
    if (curRes.rows.length === 0) {
      res.status(404).json({ error: 'Solicitud no encontrada.' });
      return;
    }

    const cur = curRes.rows[0];

    if (status === 'approved' && cur.status !== 'approved' && !force) {
      const { maxEcus } = computeEffectivePlanLimits(
        cur.pricing_mode
          ? {
              pricing_mode: cur.pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed',
              price_usd: Number(cur.price_usd ?? 0),
              price_per_ecu_usd: Number(cur.price_per_ecu_usd ?? 20),
              max_ecus: cur.max_ecus,
            }
          : null,
        Number(cur.contracted_ecus ?? 1)
      );
      if (maxEcus !== null) {
        const cntRes = await pool.query(
          "SELECT COUNT(*)::int AS count FROM user_vehicle_access WHERE user_id = $1 AND status = 'approved'",
          [cur.user_id]
        );
        if (cntRes.rows[0].count >= maxEcus) {
          res.status(409).json({
            error: `Este suscriptor ya tiene ${cntRes.rows[0].count} / ${maxEcus} ECUs aprobadas (límite de su suscripción). Aumenta sus ECUs contratadas o revoca otra ECU primero.`,
          });
          return;
        }
      }
    }

    const { rows } = await pool.query(
      `UPDATE user_vehicle_access
       SET status = $1,
           admin_notes = $2,
           reviewed_at = NOW(),
           reviewed_by = $3
       WHERE id = $4
       RETURNING *`,
      [status, String(admin_notes ?? ''), req.authUser!.id, accessId]
    );

    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar solicitud de ECU' });
  }
});

// Admin directly assigns/approves an ECU to a subscriber
adminRouter.post('/ecu-access', async (req, res) => {
  try {
    const { user_id, vehicle_id, admin_notes = '', force = false } = req.body;
    const uid = Number(user_id);
    const vid = Number(vehicle_id);
    if (!Number.isInteger(uid) || !Number.isInteger(vid)) {
      res.status(400).json({ error: 'Selecciona un suscriptor y una ECU válidos.' });
      return;
    }

    const uRes = await pool.query(
      `SELECT u.id, u.role, u.contracted_ecus, sp.pricing_mode, sp.price_usd, sp.price_per_ecu_usd, sp.max_ecus
       FROM users u
       LEFT JOIN subscription_plans sp ON sp.id = u.plan_id
       WHERE u.id = $1`,
      [uid]
    );
    if (uRes.rows.length === 0 || uRes.rows[0].role !== 'subscriber') {
      res.status(404).json({ error: 'Suscriptor no encontrado.' });
      return;
    }

    const existing = await pool.query(
      'SELECT status FROM user_vehicle_access WHERE user_id = $1 AND vehicle_id = $2',
      [uid, vid]
    );

    if (!force && existing.rows[0]?.status !== 'approved') {
      const sub = uRes.rows[0];
      const { maxEcus } = computeEffectivePlanLimits(
        sub.pricing_mode
          ? {
              pricing_mode: sub.pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed',
              price_usd: Number(sub.price_usd ?? 0),
              price_per_ecu_usd: Number(sub.price_per_ecu_usd ?? 20),
              max_ecus: sub.max_ecus,
            }
          : null,
        Number(sub.contracted_ecus ?? 1)
      );
      if (maxEcus !== null) {
        const cntRes = await pool.query(
          "SELECT COUNT(*)::int AS count FROM user_vehicle_access WHERE user_id = $1 AND status = 'approved'",
          [uid]
        );
        if (cntRes.rows[0].count >= maxEcus) {
          res.status(409).json({
            error: `El suscriptor ya alcanzó su límite de ${maxEcus} ECU(s) aprobadas. Aumenta sus ECUs contratadas o activa "Ignorar límite".`,
          });
          return;
        }
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO user_vehicle_access (user_id, vehicle_id, status, request_notes, admin_notes, requested_at, reviewed_at, reviewed_by)
       VALUES ($1, $2, 'approved', 'Asignada por administrador', $3, NOW(), NOW(), $4)
       ON CONFLICT (user_id, vehicle_id) DO UPDATE
         SET status = 'approved',
             admin_notes = EXCLUDED.admin_notes,
             reviewed_at = NOW(),
             reviewed_by = $4
       RETURNING *`,
      [uid, vid, String(admin_notes ?? ''), req.authUser!.id]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al asignar ECU al suscriptor' });
  }
});

adminRouter.delete('/ecu-access/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    await pool.query('DELETE FROM user_vehicle_access WHERE id = $1', [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar asignación de ECU' });
  }
});
