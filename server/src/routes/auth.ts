import { Router } from 'express';
import { pool } from '../db.js';
import {
  buildAuthUserContext,
  computeEffectivePlanLimits,
  createSession,
  hashPassword,
  requireAuth,
  verifyPassword,
} from '../auth.js';

export const authRouter = Router();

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

// Public: list active subscription plans
authRouter.get('/plans', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM subscription_plans WHERE is_active = TRUE ORDER BY sort_order ASC, price_usd ASC'
    );
    res.json(rows.map(formatPlanRow));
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
      contracted_ecus = 1,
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
    let planAllowExport = false;
    let safeContracted = Math.max(1, Math.min(100, Number(contracted_ecus) || 1));

    if (safeRole === 'subscriber') {
      const planRes = await pool.query(
        'SELECT * FROM subscription_plans WHERE code = $1 AND is_active = TRUE LIMIT 1',
        [plan_code]
      );
      const chosen =
        planRes.rows[0] ??
        (
          await pool.query(
            'SELECT * FROM subscription_plans WHERE is_active = TRUE ORDER BY sort_order ASC LIMIT 1'
          )
        ).rows[0];
      if (chosen) {
        planId = chosen.id;
        planAllowExport = Boolean(chosen.allow_export);
        if (chosen.pricing_mode === 'per_ecu' && chosen.max_ecus !== null) {
          safeContracted = Math.min(safeContracted, Number(chosen.max_ecus));
        } else if (chosen.pricing_mode === 'fixed' && chosen.max_ecus !== null) {
          safeContracted = Number(chosen.max_ecus);
        }
      }
    }

    // Only Admin creates/edits ECUs; subscribers request & view approved ECUs
    const insertRes = await pool.query(
      `INSERT INTO users
         (full_name, email, password_hash, role, is_active, plan_id, contracted_ecus, subscription_status, subscription_expires_at, can_create, can_edit, can_export)
       VALUES ($1, $2, $3, $4, TRUE, $5, $6, 'active', NOW() + INTERVAL '30 days', FALSE, FALSE, $7)
       RETURNING id`,
      [
        String(full_name).trim(),
        cleanEmail,
        hashPassword(String(password)),
        safeRole,
        planId,
        safeContracted,
        safeRole === 'subscriber' ? planAllowExport : false,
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

// Subscriber changes their own plan and/or contracted ECU count
authRouter.post('/change-plan', requireAuth, async (req, res) => {
  try {
    const user = req.authUser!;
    if (user.role === 'technician') {
      res.status(403).json({ error: 'Los técnicos heredan la suscripción de su suscriptor o administrador.' });
      return;
    }

    const { plan_id, contracted_ecus } = req.body;
    const planRes = await pool.query(
      'SELECT * FROM subscription_plans WHERE id = $1 AND is_active = TRUE',
      [Number(plan_id)]
    );
    if (planRes.rows.length === 0) {
      res.status(404).json({ error: 'Plan no encontrado o inactivo.' });
      return;
    }

    const newPlan = planRes.rows[0];
    let nextContracted = Math.max(
      1,
      Number(contracted_ecus ?? user.contracted_ecus ?? 1) || 1
    );
    if (newPlan.pricing_mode === 'per_ecu' && newPlan.max_ecus !== null) {
      nextContracted = Math.min(nextContracted, Number(newPlan.max_ecus));
    } else if (newPlan.pricing_mode === 'fixed' && newPlan.max_ecus !== null) {
      nextContracted = Number(newPlan.max_ecus);
    }

    const { maxEcus: nextMax } = computeEffectivePlanLimits(
      {
        pricing_mode: newPlan.pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed',
        price_usd: Number(newPlan.price_usd),
        price_per_ecu_usd: Number(newPlan.price_per_ecu_usd ?? 20),
        max_ecus: newPlan.max_ecus,
      },
      nextContracted
    );

    if (nextMax !== null && user.permissions.ecus_used > nextMax) {
      res.status(400).json({
        error: `Actualmente tienes ${user.permissions.ecus_used} ECU(s) aprobadas y el plan seleccionado permite hasta ${nextMax}. Aumenta la cantidad de ECUs o elige un plan superior.`,
      });
      return;
    }

    await pool.query(
      `UPDATE users
       SET plan_id = $1,
           contracted_ecus = $2,
           subscription_status = 'active',
           subscription_expires_at = NOW() + INTERVAL '30 days',
           can_export = $3,
           updated_at = NOW()
       WHERE id = $4`,
      [newPlan.id, nextContracted, Boolean(newPlan.allow_export), user.id]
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
        error: `Alcanzaste el límite de ${maxTechs} técnico(s) de tu plan. Mejora tu suscripción para añadir más técnicos.`,
      });
      return;
    }

    const {
      full_name,
      email,
      password,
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
         (full_name, email, password_hash, role, is_active, plan_id, contracted_ecus, subscription_status, parent_subscriber_id, can_create, can_edit, can_export, notes)
       VALUES ($1, $2, $3, 'technician', TRUE, $4, $5, 'active', $6, FALSE, FALSE, $7, $8)
       RETURNING id, full_name, email, role, is_active, can_create, can_edit, can_export, notes, created_at`,
      [
        String(full_name).trim(),
        cleanEmail,
        hashPassword(String(password)),
        user.plan_id,
        user.contracted_ecus,
        user.id,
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
    const { full_name, is_active, can_export, notes } = req.body;

    const { rows } = await pool.query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           is_active = COALESCE($2, is_active),
           can_export = COALESCE($3, can_export),
           notes = COALESCE($4, notes),
           updated_at = NOW()
       WHERE id = $5 AND role = 'technician' AND parent_subscriber_id = $6
       RETURNING id, full_name, email, role, is_active, can_create, can_edit, can_export, notes, created_at`,
      [full_name, is_active, can_export, notes, techId, user.id]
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
