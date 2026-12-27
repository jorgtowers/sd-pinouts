import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { pool } from './db.js';

export type UserRole = 'admin' | 'subscriber' | 'technician';
export type PlanPricingMode = 'per_ecu' | 'fixed';

export interface PlanRecord {
  id: number;
  code: string;
  name: string;
  price_usd: number;
  pricing_mode: PlanPricingMode;
  price_per_ecu_usd: number;
  max_ecus: number | null;
  allow_colors: boolean;
  allow_connectors: boolean;
  allow_wiring_diagram: boolean;
  allow_export: boolean;
  allow_print: boolean;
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
  can_clone: boolean;
  can_export: boolean;
  can_print: boolean;
  can_view_colors: boolean;
  can_view_connectors: boolean;
  can_view_wiring_diagram: boolean;
  can_request_ecus: boolean;
  can_manage_colors: boolean;
  can_manage_technicians: boolean;
  contracted_ecus: number;
  monthly_price_usd: number;
  max_ecus: number | null;
  ecus_used: number;
  pending_ecu_requests: number;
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
  contracted_ecus: number;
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

export function computeEffectivePlanLimits(
  plan: Pick<PlanRecord, 'pricing_mode' | 'price_usd' | 'price_per_ecu_usd' | 'max_ecus'> | null,
  contractedEcus: number
): { maxEcus: number | null; monthlyPriceUsd: number } {
  const safeCount = Math.max(1, Number(contractedEcus) || 1);
  if (!plan) {
    return { maxEcus: safeCount, monthlyPriceUsd: safeCount * 20 };
  }
  if (plan.pricing_mode === 'per_ecu') {
    // Ningún plan impone tope de ECUs: el cliente paga exactamente las ECUs que elija × precio/ECU
    const unit = Number(plan.price_per_ecu_usd || 20);
    return {
      maxEcus: safeCount,
      monthlyPriceUsd: Number((safeCount * unit).toFixed(2)),
    };
  }
  return {
    maxEcus: plan.max_ecus,
    monthlyPriceUsd: Number(plan.price_usd || 0),
  };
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

  // Technicians inherit plan, contracted_ecus & subscription status from parent subscriber
  let parentRow: Record<string, unknown> | null = null;
  if (u.role === 'technician' && u.parent_subscriber_id) {
    const pRes = await pool.query('SELECT * FROM users WHERE id = $1', [u.parent_subscriber_id]);
    if (pRes.rows.length > 0) parentRow = pRes.rows[0];
  }

  const effectivePlanId =
    u.role === 'technician' && parentRow
      ? (parentRow.plan_id as number | null)
      : (u.plan_id as number | null);

  const effectiveContractedEcus = Math.max(
    1,
    Number(
      u.role === 'technician' && parentRow
        ? parentRow.contracted_ecus ?? 1
        : u.contracted_ecus ?? 1
    )
  );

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
        pricing_mode: (p.pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed') as PlanPricingMode,
        price_per_ecu_usd: Number(p.price_per_ecu_usd ?? 20),
        allow_colors: Boolean(p.allow_colors),
        allow_connectors: Boolean(p.allow_connectors),
        allow_wiring_diagram: Boolean(p.allow_wiring_diagram),
        allow_export: Boolean(p.allow_export),
        allow_print: Boolean(p.allow_print),
        allow_create: Boolean(p.allow_create),
        allow_edit: Boolean(p.allow_edit),
      };
    }
  }

  const effectiveOwnerId: number =
    u.role === 'technician' && u.parent_subscriber_id ? Number(u.parent_subscriber_id) : u.id;

  const accessCountRes = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'approved')::int AS approved_count,
       COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count
     FROM user_vehicle_access
     WHERE user_id = $1`,
    [effectiveOwnerId]
  );
  const ecusUsed: number = accessCountRes.rows[0]?.approved_count ?? 0;
  const pendingRequests: number = accessCountRes.rows[0]?.pending_count ?? 0;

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

  const { maxEcus: planMaxEcus, monthlyPriceUsd } = computeEffectivePlanLimits(
    plan,
    effectiveContractedEcus
  );

  const maxEcus = isAdmin ? null : planMaxEcus;
  const remainingEcus = maxEcus === null ? null : Math.max(0, maxEcus - ecusUsed);
  const maxTechs = isAdmin ? null : (plan?.max_technicians ?? 0);

  // Business rule: ONLY Admin creates, edits, deletes, clones ECUs and manages color catalogs
  const canCreate = isAdmin;
  const canEdit = isAdmin;
  const canDelete = isAdmin;
  const canClone = isAdmin;
  const canManageColors = isAdmin;

  // Feature gates per subscription tier:
  // En pantalla TODOS ven colores normales; allow_colors / allow_connectors / allow_print
  // controlan las capacidades de reporte e impresión por nivel.
  const canViewColors = isAdmin || (subscriptionActive && Boolean(plan?.allow_colors));
  const canViewConnectors = isAdmin || (subscriptionActive && Boolean(plan?.allow_connectors));
  const canViewWiringDiagram =
    isAdmin || (subscriptionActive && Boolean(plan?.allow_wiring_diagram));

  // Technicians can be individually restricted on export by their subscriber
  const techExportAllowed = u.role === 'technician' ? Boolean(u.can_export) : true;
  const canExport =
    isAdmin || (subscriptionActive && Boolean(plan?.allow_export) && techExportAllowed);
  const canPrint =
    isAdmin || (subscriptionActive && Boolean(plan?.allow_print));

  const canRequestEcus = u.role === 'subscriber' && subscriptionActive;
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
    contracted_ecus: effectiveContractedEcus,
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
      can_clone: canClone,
      can_export: canExport,
      can_print: canPrint,
      can_view_colors: canViewColors,
      can_view_connectors: canViewConnectors,
      can_view_wiring_diagram: canViewWiringDiagram,
      can_request_ecus: canRequestEcus,
      can_manage_colors: canManageColors,
      can_manage_technicians: canManageTechnicians,
      contracted_ecus: effectiveContractedEcus,
      monthly_price_usd: isAdmin ? 0 : monthlyPriceUsd,
      max_ecus: maxEcus,
      ecus_used: ecusUsed,
      pending_ecu_requests: pendingRequests,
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
