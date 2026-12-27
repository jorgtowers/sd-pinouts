import { Router } from 'express';
import { pool } from '../db.js';
import { hashPassword, requireAdmin, requireAuth } from '../auth.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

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
        (SELECT COALESCE(SUM(sp.price_usd), 0)::float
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

// List all users with plan, parent subscriber & ECU count
adminRouter.get('/users', async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        u.id, u.full_name, u.email, u.role, u.is_active,
        u.plan_id, u.subscription_status, u.subscription_expires_at,
        u.parent_subscriber_id, u.can_create, u.can_edit, u.can_export,
        u.notes, u.created_at, u.updated_at,
        sp.name AS plan_name, sp.code AS plan_code, sp.price_usd AS plan_price_usd, sp.max_ecus AS plan_max_ecus,
        ps.full_name AS parent_subscriber_name,
        (SELECT COUNT(*)::int FROM vehicles v WHERE v.owner_id = u.id) AS ecus_count,
        (SELECT COUNT(*)::int FROM users t WHERE t.parent_subscriber_id = u.id AND t.role = 'technician') AS technicians_count
      FROM users u
      LEFT JOIN subscription_plans sp ON sp.id = u.plan_id
      LEFT JOIN users ps ON ps.id = u.parent_subscriber_id
      ORDER BY
        CASE u.role WHEN 'admin' THEN 0 WHEN 'subscriber' THEN 1 ELSE 2 END,
        u.created_at DESC
    `);
    res.json(
      rows.map((r) => ({
        ...r,
        plan_price_usd: r.plan_price_usd !== null ? Number(r.plan_price_usd) : null,
      }))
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
      subscription_status = 'active',
      subscription_expires_at = null,
      parent_subscriber_id = null,
      can_create = true,
      can_edit = true,
      can_export = true,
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
    const expiresVal = subscription_expires_at
      ? new Date(subscription_expires_at)
      : validRole === 'subscriber'
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        : null;

    const { rows } = await pool.query(
      `INSERT INTO users
         (full_name, email, password_hash, role, is_active, plan_id, subscription_status, subscription_expires_at, parent_subscriber_id, can_create, can_edit, can_export, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id, full_name, email, role, is_active, plan_id, subscription_status, subscription_expires_at, parent_subscriber_id, can_create, can_edit, can_export, notes, created_at`,
      [
        String(full_name).trim(),
        cleanEmail,
        hashPassword(String(password)),
        validRole,
        Boolean(is_active),
        plan_id ? Number(plan_id) : null,
        subscription_status,
        expiresVal,
        parent_subscriber_id ? Number(parent_subscriber_id) : null,
        Boolean(can_create),
        Boolean(can_edit),
        Boolean(can_export),
        notes,
      ]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear usuario' });
  }
});

// Admin updates any user's role, plan, subscription status, or permissions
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
      subscription_status,
      subscription_expires_at,
      parent_subscriber_id,
      can_create,
      can_edit,
      can_export,
      notes,
    } = req.body;

    // Prevent admin from accidentally demoting or locking themselves out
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
           subscription_status = $7,
           subscription_expires_at = $8,
           parent_subscriber_id = $9,
           can_create = $10,
           can_edit = $11,
           can_export = $12,
           notes = $13,
           updated_at = NOW()
       WHERE id = $14
       RETURNING id, full_name, email, role, is_active, plan_id, subscription_status, subscription_expires_at, parent_subscriber_id, can_create, can_edit, can_export, notes, created_at`,
      [
        full_name !== undefined ? String(full_name).trim() : cur.full_name,
        email !== undefined ? String(email).trim().toLowerCase() : cur.email,
        newPasswordHash,
        role ?? cur.role,
        is_active !== undefined ? Boolean(is_active) : cur.is_active,
        plan_id !== undefined ? (plan_id ? Number(plan_id) : null) : cur.plan_id,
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
        can_create !== undefined ? Boolean(can_create) : cur.can_create,
        can_edit !== undefined ? Boolean(can_edit) : cur.can_edit,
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

// Admin manages Subscription Plans ($20, $40, $100, etc.)
adminRouter.get('/plans', async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        sp.*,
        (SELECT COUNT(*)::int FROM users u WHERE u.plan_id = sp.id AND u.role = 'subscriber') AS subscribers_count
      FROM subscription_plans sp
      ORDER BY sp.sort_order ASC, sp.price_usd ASC
    `);
    res.json(rows.map((p) => ({ ...p, price_usd: Number(p.price_usd) })));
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
      price_usd,
      max_ecus = null,
      allow_export = true,
      allow_create = true,
      allow_edit = true,
      max_technicians = 1,
      description = '',
      is_active = true,
    } = req.body;

    if (!name || price_usd === undefined) {
      res.status(400).json({ error: 'Nombre y precio son obligatorios.' });
      return;
    }

    const cleanCode =
      (code && String(code).trim().toLowerCase()) ||
      `plan_${Date.now()}`;

    const orderRes = await pool.query(
      'SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS next_order FROM subscription_plans'
    );

    const { rows } = await pool.query(
      `INSERT INTO subscription_plans
         (code, name, price_usd, max_ecus, allow_export, allow_create, allow_edit, max_technicians, description, is_active, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        cleanCode,
        String(name).trim(),
        Number(price_usd),
        max_ecus === '' || max_ecus === null ? null : Number(max_ecus),
        Boolean(allow_export),
        Boolean(allow_create),
        Boolean(allow_edit),
        max_technicians === '' || max_technicians === null ? null : Number(max_technicians),
        description,
        Boolean(is_active),
        orderRes.rows[0].next_order,
      ]
    );
    res.status(201).json({ ...rows[0], price_usd: Number(rows[0].price_usd) });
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
      max_ecus,
      allow_export,
      allow_create,
      allow_edit,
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
           max_ecus = $3,
           allow_export = $4,
           allow_create = $5,
           allow_edit = $6,
           max_technicians = $7,
           description = $8,
           is_active = $9
       WHERE id = $10
       RETURNING *`,
      [
        name !== undefined ? String(name).trim() : cur.name,
        price_usd !== undefined ? Number(price_usd) : cur.price_usd,
        max_ecus !== undefined ? (max_ecus === '' || max_ecus === null ? null : Number(max_ecus)) : cur.max_ecus,
        allow_export !== undefined ? Boolean(allow_export) : cur.allow_export,
        allow_create !== undefined ? Boolean(allow_create) : cur.allow_create,
        allow_edit !== undefined ? Boolean(allow_edit) : cur.allow_edit,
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
    res.json({ ...rows[0], price_usd: Number(rows[0].price_usd) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar plan' });
  }
});

// Admin views all ECUs across all owners and can toggle public catalog visibility
adminRouter.get('/vehicles', async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        v.id, v.make, v.model, v.year, v.engine, v.ecu_code, v.validation_status,
        v.owner_id, v.is_public_catalog, v.updated_at,
        u.full_name AS owner_name, u.email AS owner_email, u.role AS owner_role,
        (SELECT COUNT(*)::int FROM ecu_connectors ec WHERE ec.vehicle_id = v.id) AS ecu_connector_count
      FROM vehicles v
      LEFT JOIN users u ON u.id = v.owner_id
      ORDER BY v.updated_at DESC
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
