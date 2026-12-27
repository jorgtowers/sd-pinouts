import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { pool } from './db.js';

export type UserRole = 'admin' | 'subscriber' | 'technician';

export interface PlanRecord {
  id: number;
  code: string;
  name: string;
  price_usd: number;
  max_ecus: number | null;
  allow_export: boolean;
  allow_create: boolean;
  allow_edit: boolean;
  max_technicians: number | null;
  description: string;
  is_active: boolean;
  sort_order: number;
}

export interface EffectivePermissions {
  is_admin: boolean;
  subscription_active: boolean;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_export: boolean;
  can_manage_colors: boolean;
  can_manage_technicians: boolean;
  max_ecus: number | null;
  ecus_used: number;
  remaining_ecus: number | null;
  max_technicians: number | null;
  technicians_used: number;
}

export interface AuthUserContext {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  plan_id: number | null;
  subscription_status: string;
  subscription_expires_at: string | null;
  parent_subscriber_id: number | null;
  parent_subscriber_name: string | null;
  can_create: boolean;
  can_edit: boolean;
  can_export: boolean;
  notes: string;
  created_at: string;
  plan: PlanRecord | null;
  effective_owner_id: number;
  permissions: EffectivePermissions;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUserContext;
      authToken?: string;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function createSession(userId: number): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query(
    `INSERT INTO user_sessions (token, user_id, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '30 days')`,
    [token, userId]
  );
  return token;
}

export async function buildAuthUserContext(userId: number): Promise<AuthUserContext | null> {
  const userRes = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
  if (userRes.rows.length === 0) return null;
  const u = userRes.rows[0];

  // If technician belongs to a subscriber, inherit plan & subscription status from parent subscriber
  let parentRow: Record<string, unknown> | null = null;
  if (u.role === 'technician' && u.parent_subscriber_id) {
    const pRes = await pool.query('SELECT * FROM users WHERE id = $1', [u.parent_subscriber_id]);
    if (pRes.rows.length > 0) parentRow = pRes.rows[0];
  }

  const effectivePlanId =
    u.role === 'technician' && parentRow
      ? (parentRow.plan_id as number | null)
      : (u.plan_id as number | null);

  let plan: PlanRecord | null = null;
  if (effectivePlanId) {
    const planRes = await pool.query('SELECT * FROM subscription_plans WHERE id = $1', [
      effectivePlanId,
    ]);
    if (planRes.rows.length > 0) {
      const p = planRes.rows[0];
      plan = {
        ...p,
        price_usd: Number(p.price_usd),
      };
    }
  }

  const effectiveOwnerId: number =
    u.role === 'technician' && u.parent_subscriber_id ? Number(u.parent_subscriber_id) : u.id;

  const ecuCountRes = await pool.query(
    'SELECT COUNT(*)::int AS count FROM vehicles WHERE owner_id = $1',
    [effectiveOwnerId]
  );
  const ecusUsed: number = ecuCountRes.rows[0].count;

  const techCountRes = await pool.query(
    "SELECT COUNT(*)::int AS count FROM users WHERE role = 'technician' AND parent_subscriber_id = $1",
    [effectiveOwnerId]
  );
  const techUsed: number = techCountRes.rows[0].count;

  const isAdmin = u.role === 'admin';
  const rawStatus =
    u.role === 'technician' && parentRow
      ? String(parentRow.subscription_status || 'active')
      : String(u.subscription_status || 'active');
  const rawExpires =
    u.role === 'technician' && parentRow
      ? (parentRow.subscription_expires_at as Date | null)
      : (u.subscription_expires_at as Date | null);

  const notExpired = !rawExpires || new Date(rawExpires).getTime() > Date.now();
  const subscriptionActive = isAdmin || (rawStatus === 'active' && notExpired);

  const maxEcus = isAdmin ? null : (plan?.max_ecus ?? 10);
  const remainingEcus =
    maxEcus === null ? null : Math.max(0, maxEcus - ecusUsed);
  const maxTechs = isAdmin ? null : (plan?.max_technicians ?? 0);

  const canCreate =
    isAdmin ||
    (subscriptionActive && Boolean(u.can_create) && (plan ? Boolean(plan.allow_create) : true));
  const canEdit =
    isAdmin ||
    (subscriptionActive && Boolean(u.can_edit) && (plan ? Boolean(plan.allow_edit) : true));
  const canDelete =
    isAdmin || (u.role === 'subscriber' && subscriptionActive && Boolean(u.can_edit));
  const canExport =
    isAdmin ||
    (subscriptionActive && Boolean(u.can_export) && (plan ? Boolean(plan.allow_export) : true));
  const canManageColors = isAdmin || (u.role === 'subscriber' && canEdit);
  const canManageTechnicians =
    isAdmin ||
    (u.role === 'subscriber' && subscriptionActive && (maxTechs === null || maxTechs > 0));

  return {
    id: u.id,
    full_name: u.full_name,
    email: u.email,
    role: u.role as UserRole,
    is_active: Boolean(u.is_active),
    plan_id: effectivePlanId,
    subscription_status: rawStatus,
    subscription_expires_at: rawExpires ? new Date(rawExpires).toISOString() : null,
    parent_subscriber_id: u.parent_subscriber_id,
    parent_subscriber_name: parentRow ? String(parentRow.full_name) : null,
    can_create: Boolean(u.can_create),
    can_edit: Boolean(u.can_edit),
    can_export: Boolean(u.can_export),
    notes: u.notes || '',
    created_at: u.created_at,
    plan,
    effective_owner_id: effectiveOwnerId,
    permissions: {
      is_admin: isAdmin,
      subscription_active: subscriptionActive,
      can_view: Boolean(u.is_active),
      can_create: canCreate,
      can_edit: canEdit,
      can_delete: canDelete,
      can_export: canExport,
      can_manage_colors: canManageColors,
      can_manage_technicians: canManageTechnicians,
      max_ecus: maxEcus,
      ecus_used: ecusUsed,
      remaining_ecus: remainingEcus,
      max_technicians: maxTechs,
      technicians_used: techUsed,
    },
  };
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      res.status(401).json({ error: 'Sesión requerida. Inicia sesión para continuar.' });
      return;
    }

    const sessRes = await pool.query(
      'SELECT user_id, expires_at FROM user_sessions WHERE token = $1',
      [token]
    );
    if (sessRes.rows.length === 0) {
      res.status(401).json({ error: 'Sesión inválida o cerrada.' });
      return;
    }

    const sess = sessRes.rows[0];
    if (new Date(sess.expires_at).getTime() <= Date.now()) {
      await pool.query('DELETE FROM user_sessions WHERE token = $1', [token]);
      res.status(401).json({ error: 'Tu sesión expiró. Inicia sesión nuevamente.' });
      return;
    }

    const ctx = await buildAuthUserContext(sess.user_id);
    if (!ctx || !ctx.is_active) {
      res.status(403).json({ error: 'Tu cuenta está desactivada. Contacta al administrador.' });
      return;
    }

    req.authUser = ctx;
    req.authToken = token;
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error validando sesión' });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Acceso restringido solo a Administradores.' });
    return;
  }
  next();
}
