import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cpu,
  CreditCard,
  Crown,
  DollarSign,
  Download,
  Globe,
  Lock,
  Pencil,
  Plus,
  Save,
  Search,
  Shield,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  AdminOverview,
  AdminUserRow,
  AdminVehicleRow,
  AuthUser,
  SubscriptionPlan,
  SubscriptionStatus,
  UserRole,
} from '../types';

interface AdminDashboardProps {
  currentUser: AuthUser;
  onBack: () => void;
  onRefreshSession: () => Promise<void>;
  onToast: (msg: string) => void;
}

const ROLE_META: Record<UserRole, { label: string; bg: string; text: string }> = {
  admin: { label: 'Administrador', bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800' },
  subscriber: { label: 'Suscriptor', bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800' },
  technician: { label: 'Técnico', bg: 'bg-sky-50 border-sky-200', text: 'text-sky-800' },
};

const SUB_STATUS_META: Record<SubscriptionStatus, { label: string; cls: string }> = {
  active: { label: 'Activa', cls: 'bg-emerald-100 text-emerald-800' },
  pending: { label: 'Pendiente', cls: 'bg-amber-100 text-amber-800' },
  expired: { label: 'Vencida', cls: 'bg-red-100 text-red-800' },
  cancelled: { label: 'Cancelada', cls: 'bg-slate-200 text-slate-700' },
};

export function AdminDashboard({
  currentUser,
  onBack,
  onRefreshSession,
  onToast,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<'users' | 'plans' | 'vehicles'>('users');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [vehicles, setVehicles] = useState<AdminVehicleRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');

  // User Create/Edit Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<UserRole>('subscriber');
  const [uActive, setUActive] = useState(true);
  const [uPlanId, setUPlanId] = useState<string>('');
  const [uSubStatus, setUSubStatus] = useState<SubscriptionStatus>('active');
  const [uExpiresAt, setUExpiresAt] = useState('');
  const [uParentId, setUParentId] = useState<string>('');
  const [uCanCreate, setUCanCreate] = useState(true);
  const [uCanEdit, setUCanEdit] = useState(true);
  const [uCanExport, setUCanExport] = useState(true);
  const [uNotes, setUNotes] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // Plan Create/Edit Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [pName, setPName] = useState('');
  const [pPrice, setPPrice] = useState('20');
  const [pMaxEcus, setPMaxEcus] = useState('10');
  const [pMaxTechs, setPMaxTechs] = useState('1');
  const [pAllowExport, setPAllowExport] = useState(true);
  const [pAllowCreate, setPAllowCreate] = useState(true);
  const [pAllowEdit, setPAllowEdit] = useState(true);
  const [pDesc, setPDesc] = useState('');
  const [pActive, setPActive] = useState(true);
  const [savingPlan, setSavingPlan] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, us, pl, vh] = await Promise.all([
        api.getAdminOverview(),
        api.listAdminUsers(),
        api.listAdminPlans(),
        api.listAdminVehicles(),
      ]);
      setOverview(ov);
      setUsers(us);
      setPlans(pl);
      setVehicles(vh);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error cargando panel de administración');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const subscribersList = useMemo(
    () => users.filter((u) => u.role === 'subscriber'),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return `${u.full_name} ${u.email} ${u.plan_name ?? ''} ${u.parent_subscriber_name ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [users, search, roleFilter]);

  const openCreateUser = () => {
    setEditingUser(null);
    setUName('');
    setUEmail('');
    setUPassword('');
    setURole('subscriber');
    setUActive(true);
    setUPlanId(plans[0] ? String(plans[0].id) : '');
    setUSubStatus('active');
    const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    setUExpiresAt(in30);
    setUParentId('');
    setUCanCreate(true);
    setUCanEdit(true);
    setUCanExport(true);
    setUNotes('');
    setUserModalOpen(true);
  };

  const openEditUser = (u: AdminUserRow) => {
    setEditingUser(u);
    setUName(u.full_name);
    setUEmail(u.email);
    setUPassword('');
    setURole(u.role);
    setUActive(u.is_active);
    setUPlanId(u.plan_id ? String(u.plan_id) : '');
    setUSubStatus(u.subscription_status);
    setUExpiresAt(u.subscription_expires_at ? u.subscription_expires_at.slice(0, 10) : '');
    setUParentId(u.parent_subscriber_id ? String(u.parent_subscriber_id) : '');
    setUCanCreate(u.can_create);
    setUCanEdit(u.can_edit);
    setUCanExport(u.can_export);
    setUNotes(u.notes || '');
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    try {
      const payload: Record<string, unknown> = {
        full_name: uName.trim(),
        email: uEmail.trim().toLowerCase(),
        role: uRole,
        is_active: uActive,
        plan_id: uPlanId ? Number(uPlanId) : null,
        subscription_status: uSubStatus,
        subscription_expires_at: uExpiresAt ? `${uExpiresAt}T23:59:59Z` : null,
        parent_subscriber_id: uRole === 'technician' && uParentId ? Number(uParentId) : null,
        can_create: uCanCreate,
        can_edit: uCanEdit,
        can_export: uCanExport,
        notes: uNotes.trim(),
      };
      if (uPassword.trim()) payload.password = uPassword.trim();

      if (editingUser) {
        await api.updateAdminUser(editingUser.id, payload);
        onToast(`Usuario ${uName} actualizado`);
      } else {
        await api.createAdminUser(payload);
        onToast(`Usuario ${uName} creado`);
      }
      setUserModalOpen(false);
      await loadAll();
      await onRefreshSession();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error guardando usuario');
    } finally {
      setSavingUser(false);
    }
  };

  const openCreatePlan = () => {
    setEditingPlan(null);
    setPName('');
    setPPrice('20');
    setPMaxEcus('10');
    setPMaxTechs('1');
    setPAllowExport(true);
    setPAllowCreate(true);
    setPAllowEdit(true);
    setPDesc('');
    setPActive(true);
    setPlanModalOpen(true);
  };

  const openEditPlan = (p: SubscriptionPlan) => {
    setEditingPlan(p);
    setPName(p.name);
    setPPrice(String(p.price_usd));
    setPMaxEcus(p.max_ecus === null ? '' : String(p.max_ecus));
    setPMaxTechs(p.max_technicians === null ? '' : String(p.max_technicians));
    setPAllowExport(p.allow_export);
    setPAllowCreate(p.allow_create);
    setPAllowEdit(p.allow_edit);
    setPDesc(p.description || '');
    setPActive(p.is_active);
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const payload = {
        name: pName.trim(),
        price_usd: Number(pPrice),
        max_ecus: pMaxEcus.trim() === '' ? null : Number(pMaxEcus),
        max_technicians: pMaxTechs.trim() === '' ? null : Number(pMaxTechs),
        allow_export: pAllowExport,
        allow_create: pAllowCreate,
        allow_edit: pAllowEdit,
        description: pDesc.trim(),
        is_active: pActive,
      };
      if (editingPlan) {
        await api.updateAdminPlan(editingPlan.id, payload);
        onToast(`Plan "${payload.name}" actualizado`);
      } else {
        await api.createAdminPlan(payload);
        onToast(`Plan "${payload.name}" creado`);
      }
      setPlanModalOpen(false);
      await loadAll();
      await onRefreshSession();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error guardando plan');
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-slate-50 min-h-screen">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver a ECUs
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-600" />
              <h2 className="text-base font-bold text-slate-900">
                Panel de Control — Administración y Suscripciones
              </h2>
            </div>
            <p className="text-[11px] text-slate-500">
              Administra suscriptores, técnicos, permisos de descarga/edición y planes ($20 / $40 / $100).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'users' && (
            <button
              type="button"
              onClick={openCreateUser}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo Usuario
            </button>
          )}
          {tab === 'plans' && (
            <button
              type="button"
              onClick={openCreatePlan}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo Plan
            </button>
          )}
        </div>
      </header>

      <div className="p-6 space-y-5 max-w-[1550px] w-full mx-auto">
        {/* Overview KPIs */}
        {overview && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-semibold uppercase">Usuarios</span>
                <Users className="w-4 h-4" />
              </div>
              <div className="font-mono-tech text-2xl font-bold text-slate-900 mt-1">
                {overview.total_users}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {overview.total_admins} admin · {overview.total_technicians} técnicos
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-emerald-500">
                <span className="text-[11px] font-semibold uppercase text-slate-400">
                  Suscriptores Activos
                </span>
                <Crown className="w-4 h-4" />
              </div>
              <div className="font-mono-tech text-2xl font-bold text-slate-900 mt-1">
                {overview.active_subscribers}
                <span className="text-sm font-normal text-slate-400">
                  /{overview.total_subscribers}
                </span>
              </div>
              <div className="text-[11px] text-emerald-600 mt-0.5">Con suscripción vigente</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-sky-500">
                <span className="text-[11px] font-semibold uppercase text-slate-400">Técnicos</span>
                <Wrench className="w-4 h-4" />
              </div>
              <div className="font-mono-tech text-2xl font-bold text-slate-900 mt-1">
                {overview.total_technicians}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Con control de permisos</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-emerald-600">
                <span className="text-[11px] font-semibold uppercase text-slate-400">
                  Ingresos Mensuales
                </span>
                <DollarSign className="w-4 h-4" />
              </div>
              <div className="font-mono-tech text-2xl font-bold text-emerald-700 mt-1">
                ${overview.estimated_mrr_usd}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">MRR estimado USD</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-indigo-500">
                <span className="text-[11px] font-semibold uppercase text-slate-400">
                  ECUs Totales
                </span>
                <Cpu className="w-4 h-4" />
              </div>
              <div className="font-mono-tech text-2xl font-bold text-slate-900 mt-1">
                {overview.total_ecus}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Registradas en BD</div>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 gap-1">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'users' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Usuarios y Suscripciones ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('plans')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'plans' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            Planes ($20 / $40 / $100)
          </button>
          <button
            type="button"
            onClick={() => setTab('vehicles')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'vehicles' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Catálogo de ECUs ({vehicles.length})
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
            Cargando información de administración...
          </div>
        ) : (
          <>
            {/* TAB 1: USERS & SUBSCRIPTIONS */}
            {tab === 'users' && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        ['ALL', 'Todos'],
                        ['admin', 'Administradores'],
                        ['subscriber', 'Suscriptores'],
                        ['technician', 'Técnicos'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setRoleFilter(key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          roleFilter === key
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-72">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar nombre, correo o plan..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-2.5">Usuario</th>
                        <th className="px-4 py-2.5">Nivel / Rol</th>
                        <th className="px-4 py-2.5">Plan / Suscripción</th>
                        <th className="px-4 py-2.5">ECUs</th>
                        <th className="px-4 py-2.5">Permisos Rápidos</th>
                        <th className="px-4 py-2.5">Cuenta</th>
                        <th className="px-4 py-2.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.map((u) => {
                        const rMeta = ROLE_META[u.role];
                        const sMeta = SUB_STATUS_META[u.subscription_status] ?? SUB_STATUS_META.active;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{u.full_name}</div>
                              <div className="text-[11px] text-slate-500 font-mono-tech">
                                {u.email}
                              </div>
                              {u.parent_subscriber_name && (
                                <div className="text-[10px] text-sky-700 mt-0.5">
                                  Taller: {u.parent_subscriber_name}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${rMeta.bg} ${rMeta.text}`}
                              >
                                {rMeta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {u.role === 'admin' ? (
                                <span className="text-slate-500 italic">Acceso total</span>
                              ) : (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-slate-800">
                                      {u.plan_name || 'Sin plan'}
                                    </span>
                                    {u.plan_price_usd !== null && (
                                      <span className="font-mono-tech text-[11px] text-emerald-700 font-bold">
                                        ${u.plan_price_usd}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${sMeta.cls}`}
                                    >
                                      {sMeta.label}
                                    </span>
                                    {u.subscription_expires_at && (
                                      <span className="text-[10px] font-mono-tech text-slate-400">
                                        hasta {u.subscription_expires_at.slice(0, 10)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono-tech font-semibold text-slate-700">
                              {u.role === 'technician'
                                ? 'Hereda'
                                : u.role === 'admin'
                                  ? `${u.ecus_count} / ∞`
                                  : `${u.ecus_count} / ${u.plan_max_ecus ?? '∞'}`}
                            </td>
                            <td className="px-4 py-3">
                              {u.role === 'admin' ? (
                                <span className="text-[11px] text-slate-400">Todos</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {(
                                    [
                                      ['can_create', 'Crear', u.can_create],
                                      ['can_edit', 'Editar', u.can_edit],
                                      ['can_export', 'Descargar', u.can_export],
                                    ] as const
                                  ).map(([field, lbl, val]) => (
                                    <button
                                      key={field}
                                      type="button"
                                      onClick={async () => {
                                        await api.updateAdminUser(u.id, { [field]: !val });
                                        onToast(`Permiso "${lbl}" actualizado para ${u.full_name}`);
                                        loadAll();
                                      }}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors ${
                                        val
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                          : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                                      }`}
                                    >
                                      {lbl}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                disabled={u.id === currentUser.id}
                                onClick={async () => {
                                  await api.updateAdminUser(u.id, { is_active: !u.is_active });
                                  onToast(
                                    !u.is_active ? `Cuenta ${u.full_name} activada` : `Cuenta ${u.full_name} suspendida`
                                  );
                                  loadAll();
                                }}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer disabled:opacity-50 ${
                                  u.is_active
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {u.is_active ? 'Activa' : 'Suspendida'}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditUser(u)}
                                  title="Editar usuario y suscripción"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {u.id !== currentUser.id && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!window.confirm(`¿Eliminar definitivamente a ${u.full_name}?`)) return;
                                      await api.deleteAdminUser(u.id);
                                      onToast(`Usuario ${u.full_name} eliminado`);
                                      loadAll();
                                    }}
                                    title="Eliminar usuario"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 2: SUBSCRIPTION PLANS */}
            {tab === 'plans' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className={`bg-white rounded-2xl border-2 p-5 flex flex-col justify-between ${
                      p.is_active ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-70'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono-tech text-[10px] uppercase text-slate-400">
                            {p.code}
                          </span>
                          <h3 className="text-base font-bold text-slate-900">{p.name}</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditPlan(p)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-3 flex items-baseline gap-1">
                        <span className="font-mono-tech text-3xl font-bold text-slate-900">
                          ${p.price_usd}
                        </span>
                        <span className="text-xs text-slate-500">USD / mes</span>
                      </div>

                      <p className="text-xs text-slate-600 mt-2">{p.description}</p>

                      <div className="mt-4 space-y-2 text-xs border-t border-slate-100 pt-3">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Límite de ECUs</span>
                          <span className="font-mono-tech font-bold text-slate-900">
                            {p.max_ecus === null ? 'Ilimitadas' : `${p.max_ecus} ECUs`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Técnicos permitidos</span>
                          <span className="font-mono-tech font-bold text-slate-900">
                            {p.max_technicians === null ? 'Ilimitados' : p.max_technicians}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Descargar PNG / SVG</span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              p.allow_export ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {p.allow_export ? (
                              <>
                                <Download className="w-3 h-3" /> Habilitado
                              </>
                            ) : (
                              <>
                                <Lock className="w-3 h-3" /> Bloqueado
                              </>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Crear / Editar ECUs</span>
                          <span className="font-semibold text-slate-800">
                            {p.allow_create ? 'Crear' : 'No'} · {p.allow_edit ? 'Editar' : 'No'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{p.subscribers_count ?? 0} suscriptor(es)</span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          p.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {p.is_active ? 'Visible en registro' : 'Inactivo'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 3: VEHICLES CATALOG VISIBILITY */}
            {tab === 'vehicles' && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  Marca cualquier ECU como <strong>Catálogo Público</strong> para que todos los suscriptores y técnicos puedan consultarla (y los suscriptores clonar su propia copia).
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Vehículo / ECU</th>
                        <th className="px-4 py-2.5">Propietario</th>
                        <th className="px-4 py-2.5">Conectores</th>
                        <th className="px-4 py-2.5">Visibilidad</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {vehicles.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">
                              {v.make} {v.model} {v.year}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-tech">
                              {v.ecu_code || v.engine || '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-800">{v.owner_name || 'Sistema'}</div>
                            <div className="text-[11px] text-slate-400">{v.owner_email || ''}</div>
                          </td>
                          <td className="px-4 py-3 font-mono-tech">{v.ecu_connector_count}</td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={async () => {
                                await api.updateVehicleVisibility(v.id, !v.is_public_catalog);
                                onToast(
                                  !v.is_public_catalog
                                    ? `${v.make} ${v.model} publicada en catálogo compartido`
                                    : `${v.make} ${v.model} cambiada a privada`
                                );
                                loadAll();
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                v.is_public_catalog
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {v.is_public_catalog ? (
                                <>
                                  <Globe className="w-3.5 h-3.5" /> Catálogo Público
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3.5 h-3.5" /> Solo Propietario
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal: Create / Edit User */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingUser ? `Editar usuario: ${editingUser.full_name}` : 'Crear nuevo usuario'}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre *</label>
                  <input
                    required
                    value={uName}
                    onChange={(e) => setUName(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Correo *</label>
                  <input
                    required
                    type="email"
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editingUser ? 'Nueva contraseña (opcional)' : 'Contraseña *'}
                  </label>
                  <input
                    required={!editingUser}
                    type="password"
                    minLength={6}
                    value={uPassword}
                    onChange={(e) => setUPassword(e.target.value)}
                    placeholder={editingUser ? 'Dejar vacío para no cambiar' : 'Mín. 6 caracteres'}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nivel / Rol</label>
                  <select
                    value={uRole}
                    onChange={(e) => {
                      const next = e.target.value as UserRole;
                      setURole(next);
                      if (next === 'technician') {
                        setUCanCreate(false);
                        setUCanEdit(false);
                        setUCanExport(false);
                      } else {
                        setUCanCreate(true);
                        setUCanEdit(true);
                        setUCanExport(true);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="subscriber">Suscriptor</option>
                    <option value="technician">Técnico</option>
                    <option value="admin">Administrador</option>
                  </select>
                </div>
              </div>

              {uRole === 'technician' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Asociar a Suscriptor / Taller (opcional)
                  </label>
                  <select
                    value={uParentId}
                    onChange={(e) => setUParentId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="">— Independiente (solo catálogo público) —</option>
                    {subscribersList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {uRole !== 'admin' && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Plan</label>
                    <select
                      value={uPlanId}
                      onChange={(e) => setUPlanId(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">Sin plan</option>
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (${p.price_usd} · {p.max_ecus ?? '∞'} ECUs)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Estado Suscripción
                    </label>
                    <select
                      value={uSubStatus}
                      onChange={(e) => setUSubStatus(e.target.value as SubscriptionStatus)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="active">Activa</option>
                      <option value="pending">Pendiente</option>
                      <option value="expired">Vencida</option>
                      <option value="cancelled">Cancelada</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vencimiento
                    </label>
                    <input
                      type="date"
                      value={uExpiresAt}
                      onChange={(e) => setUExpiresAt(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
                    />
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Control de Permisos
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={uActive}
                      onChange={(e) => setUActive(e.target.checked)}
                      className="accent-slate-900"
                    />
                    <span>Cuenta activa (puede iniciar sesión)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={uCanCreate}
                      onChange={(e) => setUCanCreate(e.target.checked)}
                      className="accent-slate-900"
                    />
                    <span>Permitir crear ECUs</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={uCanEdit}
                      onChange={(e) => setUCanEdit(e.target.checked)}
                      className="accent-slate-900"
                    />
                    <span>Permitir editar pines y conectores</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={uCanExport}
                      onChange={(e) => setUCanExport(e.target.checked)}
                      className="accent-slate-900"
                    />
                    <span>Permitir descargar imágenes PNG/SVG</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notas internas</label>
                <input
                  value={uNotes}
                  onChange={(e) => setUNotes(e.target.value)}
                  placeholder="Ej. Pago por transferencia, cliente preferencial..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingUser ? 'Guardando...' : 'Guardar usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Plan */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingPlan ? `Editar ${editingPlan.name}` : 'Crear plan de suscripción'}
              </h3>
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre *</label>
                  <input
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="Plan Inicial"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Precio mensual (USD) *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    step="1"
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Máx. ECUs (vacío = ilimitado)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={pMaxEcus}
                    onChange={(e) => setPMaxEcus(e.target.value)}
                    placeholder="Ilimitadas"
                    className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Máx. Técnicos (vacío = ∞)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pMaxTechs}
                    onChange={(e) => setPMaxTechs(e.target.value)}
                    placeholder="Ilimitados"
                    className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Descripción</label>
                <textarea
                  rows={2}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pAllowExport}
                    onChange={(e) => setPAllowExport(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Permite descargar imágenes</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pAllowCreate}
                    onChange={(e) => setPAllowCreate(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Permite crear ECUs</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pAllowEdit}
                    onChange={(e) => setPAllowEdit(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Permite editar ECUs</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pActive}
                    onChange={(e) => setPActive(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Plan activo</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingPlan ? 'Guardando...' : 'Guardar plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
