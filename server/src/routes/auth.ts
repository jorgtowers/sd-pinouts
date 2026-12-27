import { Router } from 'express';
import { pool } from '../db.js';
import {
  buildAuthUserContext,
  createSession,
  hashPassword,
  requireAuth,
  verifyPassword,
} from '../auth.js';

export const authRouter = Router();

// Public: list active subscription plans
authRouter.get('/plans', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM subscription_plans WHERE is_active = TRUE ORDER BY sort_order ASC, price_usd ASC'
    );
    res.json(rows.map((p) => ({ ...p, price_usd: Number(p.price_usd) })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cargar planes de suscripción' });
  }
});

// Public: register as subscriber or technician
authRouter.post('/register', async (req, res) => {
  try {
    const {
      full_name,
      email,
      password,
      role = 'subscriber',
      plan_code = 'starter_20',
    } = req.body;

    if (!full_name || !email || !password) {
      res.status(400).json({ error: 'Nombre, correo y contraseña son obligatorios.' });
      return;
    }
    if (String(password).length < 6) {
      res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const safeRole = role === 'technician' ? 'technician' : 'subscriber';

    const existing = await pool.query('SELECT 1 FROM users WHERE email = $1', [cleanEmail]);
    if (existing.rows.length > 0) {
      res.status(409).json({ error: 'Ya existe una cuenta registrada con ese correo.' });
      return;
    }

    let planId: number | null = null;
    let planAllowExport = true;
    if (safeRole === 'subscriber') {
      const planRes = await pool.query(
        'SELECT id, allow_export FROM subscription_plans WHERE code = $1 AND is_active = TRUE LIMIT 1',
        [plan_code]
      );
      if (planRes.rows.length > 0) {
        planId = planRes.rows[0].id;
        planAllowExport = Boolean(planRes.rows[0].allow_export);
      } else {
        const fallback = await pool.query(
          'SELECT id, allow_export FROM subscription_plans WHERE is_active = TRUE ORDER BY sort_order ASC LIMIT 1'
        );
        planId = fallback.rows[0]?.id ?? null;
        planAllowExport = Boolean(fallback.rows[0]?.allow_export ?? true);
      }
    }

    // Technicians default to read-only unless granted permissions by Admin or their Subscriber
    const canCreate = safeRole === 'subscriber';
    const canEdit = safeRole === 'subscriber';
    const canExport = safeRole === 'subscriber' ? planAllowExport : false;

    const insertRes = await pool.query(
      `INSERT INTO users
         (full_name, email, password_hash, role, is_active, plan_id, subscription_status, subscription_expires_at, can_create, can_edit, can_export)
       VALUES ($1, $2, $3, $4, TRUE, $5, 'active', NOW() + INTERVAL '30 days', $6, $7, $8)
       RETURNING id`,
      [
        String(full_name).trim(),
        cleanEmail,
        hashPassword(String(password)),
        safeRole,
        planId,
        canCreate,
        canEdit,
        canExport,
      ]
    );

    const userId = insertRes.rows[0].id;
    const token = await createSession(userId);
    const user = await buildAuthUserContext(userId);

    res.status(201).json({ token, user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al registrar cuenta' });
  }
});

// Public: login
authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const userRes = await pool.query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
    if (userRes.rows.length === 0) {
      res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
      return;
    }

    const u = userRes.rows[0];
    if (!verifyPassword(String(password), u.password_hash)) {
      res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
      return;
    }

    if (!u.is_active) {
      res.status(403).json({ error: 'Tu cuenta se encuentra suspendida. Contacta al administrador.' });
      return;
    }

    const token = await createSession(u.id);
    const user = await buildAuthUserContext(u.id);
    res.json({ token, user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al iniciar sesión' });
  }
});

// Logout
authRouter.post('/logout', requireAuth, async (req, res) => {
  try {
    if (req.authToken) {
      await pool.query('DELETE FROM user_sessions WHERE token = $1', [req.authToken]);
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cerrar sesión' });
  }
});

// Current authenticated user profile, plan, quotas & effective permissions
authRouter.get('/me', requireAuth, async (req, res) => {
  res.json(req.authUser);
});

// Update own profile (name / password)
authRouter.put('/profile', requireAuth, async (req, res) => {
  try {
    const user = req.authUser!;
    const { full_name, current_password, new_password } = req.body;

    if (new_password) {
      if (String(new_password).length < 6) {
        res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
        return;
      }
      const curRes = await pool.query('SELECT password_hash FROM users WHERE id = $1', [user.id]);
      if (!current_password || !verifyPassword(String(current_password), curRes.rows[0].password_hash)) {
        res.status(400).json({ error: 'La contraseña actual es incorrecta.' });
        return;
      }
      await pool.query(
        'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
        [hashPassword(String(new_password)), user.id]
      );
    }

    if (full_name && String(full_name).trim()) {
      await pool.query(
        'UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2',
        [String(full_name).trim(), user.id]
      );
    }

    const updated = await buildAuthUserContext(user.id);
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar perfil' });
  }
});

// Subscriber changes their own plan
authRouter.post('/change-plan', requireAuth, async (req, res) => {
  try {
    const user = req.authUser!;
    if (user.role === 'technician') {
      res.status(403).json({ error: 'Los técnicos heredan la suscripción de su suscriptor o administrador.' });
      return;
    }

    const { plan_id } = req.body;
    const planRes = await pool.query(
      'SELECT * FROM subscription_plans WHERE id = $1 AND is_active = TRUE',
      [Number(plan_id)]
    );
    if (planRes.rows.length === 0) {
      res.status(404).json({ error: 'Plan no encontrado o inactivo.' });
      return;
    }

    const newPlan = planRes.rows[0];
    if (newPlan.max_ecus !== null && user.permissions.ecus_used > newPlan.max_ecus) {
      res.status(400).json({
        error: `Actualmente tienes ${user.permissions.ecus_used} ECUs y el ${newPlan.name} permite hasta ${newPlan.max_ecus}. Elimina algunas ECUs o elige un plan superior.`,
      });
      return;
    }

    await pool.query(
      `UPDATE users
       SET plan_id = $1,
           subscription_status = 'active',
           subscription_expires_at = NOW() + INTERVAL '30 days',
           can_export = $2,
           updated_at = NOW()
       WHERE id = $3`,
      [newPlan.id, Boolean(newPlan.allow_export), user.id]
    );

    const updated = await buildAuthUserContext(user.id);
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cambiar de plan' });
  }
});

// Subscriber manages their own technicians
authRouter.get('/my-technicians', requireAuth, async (req, res) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'subscriber' && user.role !== 'admin') {
      res.status(403).json({ error: 'Solo suscriptores o administradores pueden ver sus técnicos.' });
      return;
    }

    const { rows } = await pool.query(
      `SELECT id, full_name, email, role, is_active, can_create, can_edit, can_export, notes, created_at
       FROM users
       WHERE role = 'technician' AND parent_subscriber_id = $1
       ORDER BY created_at DESC`,
      [user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener técnicos' });
  }
});

authRouter.post('/my-technicians', requireAuth, async (req, res) => {
  try {
    const user = req.authUser!;
    if (!user.permissions.can_manage_technicians) {
      res.status(403).json({ error: 'Tu plan actual no permite gestionar técnicos o tu suscripción no está activa.' });
      return;
    }

    const maxTechs = user.permissions.max_technicians;
    if (maxTechs !== null && user.permissions.technicians_used >= maxTechs) {
      res.status(403).json({
        error: `Alcanzaste el límite de ${maxTechs} técnico(s) de tu plan. Actualiza a Profesional ($40) o Ilimitado ($100).`,
      });
      return;
    }

    const {
      full_name,
      email,
      password,
      can_create = false,
      can_edit = false,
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
      res.status(409).json({ error: 'Ese correo ya está registrado.' });
      return;
    }

    const { rows } = await pool.query(
      `INSERT INTO users
         (full_name, email, password_hash, role, is_active, plan_id, subscription_status, parent_subscriber_id, can_create, can_edit, can_export, notes)
       VALUES ($1, $2, $3, 'technician', TRUE, $4, 'active', $5, $6, $7, $8, $9)
       RETURNING id, full_name, email, role, is_active, can_create, can_edit, can_export, notes, created_at`,
      [
        String(full_name).trim(),
        cleanEmail,
        hashPassword(String(password)),
        user.plan_id,
        user.id,
        Boolean(can_create),
        Boolean(can_edit),
        Boolean(can_export),
        notes,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear técnico' });
  }
});

authRouter.put('/my-technicians/:id', requireAuth, async (req, res) => {
  try {
    const user = req.authUser!;
    const techId = Number(req.params.id);
    const { full_name, is_active, can_create, can_edit, can_export, notes } = req.body;

    const { rows } = await pool.query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           is_active = COALESCE($2, is_active),
           can_create = COALESCE($3, can_create),
           can_edit = COALESCE($4, can_edit),
           can_export = COALESCE($5, can_export),
           notes = COALESCE($6, notes),
           updated_at = NOW()
       WHERE id = $7 AND role = 'technician' AND parent_subscriber_id = $8
       RETURNING id, full_name, email, role, is_active, can_create, can_edit, can_export, notes, created_at`,
      [full_name, is_active, can_create, can_edit, can_export, notes, techId, user.id]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: 'Técnico no encontrado en tu cuenta.' });
      return;
    }

    if (is_active === false) {
      await pool.query('DELETE FROM user_sessions WHERE user_id = $1', [techId]);
    }

    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar técnico' });
  }
});

authRouter.delete('/my-technicians/:id', requireAuth, async (req, res) => {
  try {
    const user = req.authUser!;
    const techId = Number(req.params.id);
    await pool.query(
      "DELETE FROM users WHERE id = $1 AND role = 'technician' AND parent_subscriber_id = $2",
      [techId, user.id]
    );
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar técnico' });
  }
});
