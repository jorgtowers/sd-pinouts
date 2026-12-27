import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Cable,
  Check,
  CheckCircle2,
  CopyPlus,
  Cpu,
  CreditCard,
  Crown,
  DollarSign,
  Download,
  ExternalLink,
  Globe,
  Inbox,
  Lock,
  Palette,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Shield,
  Trash2,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { VALIDATION_STATUS_META } from '../constants/pinTypes';
import type {
  AdminEcuRequestRow,
  AdminOverview,
  AdminUserRow,
  AdminVehicleRow,
  AuthUser,
  EcuAccessStatus,
  PlanPricingMode,
  SubscriptionPlan,
  SubscriptionStatus,
  UserRole,
} from '../types';

interface AdminDashboardProps {
  currentUser: AuthUser;
  onBack: () => void;
  onOpenVehicle: (id: number) => void;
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

const ACCESS_STATUS_META: Record<EcuAccessStatus, { label: string; cls: string }> = {
  pending: { label: 'Pendiente', cls: 'bg-amber-100 text-amber-800' },
  approved: { label: 'Aprobada', cls: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Rechazada', cls: 'bg-red-100 text-red-700' },
  revoked: { label: 'Revocada', cls: 'bg-slate-200 text-slate-700' },
};

export function AdminDashboard({
  currentUser,
  onBack,
  onOpenVehicle,
  onRefreshSession,
  onToast,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<'requests' | 'vehicles' | 'users' | 'plans'>('requests');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [vehicles, setVehicles] = useState<AdminVehicleRow[]>([]);
  const [ecuRequests, setEcuRequests] = useState<AdminEcuRequestRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [vehicleVisFilter, setVehicleVisFilter] = useState<'ALL' | 'public' | 'private'>('ALL');
  const [requestStatusFilter, setRequestStatusFilter] = useState<
    'ALL' | 'pending' | 'approved' | 'rejected_revoked'
  >('ALL');

  // Direct ECU Assignment Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignUserId, setAssignUserId] = useState('');
  const [assignVehicleId, setAssignVehicleId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assignForce, setAssignForce] = useState(false);
  const [savingAssign, setSavingAssign] = useState(false);

  // User Create/Edit Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<UserRole>('subscriber');
  const [uActive, setUActive] = useState(true);
  const [uPlanId, setUPlanId] = useState<string>('');
  const [uContractedEcus, setUContractedEcus] = useState('1');
  const [uSubStatus, setUSubStatus] = useState<SubscriptionStatus>('active');
  const [uExpiresAt, setUExpiresAt] = useState('');
  const [uParentId, setUParentId] = useState<string>('');
  const [uCanExport, setUCanExport] = useState(false);
  const [uNotes, setUNotes] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // Plan Create/Edit Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [pName, setPName] = useState('');
  const [pPricingMode, setPPricingMode] = useState<PlanPricingMode>('fixed');
  const [pPrice, setPPrice] = useState('100');
  const [pPricePerEcu, setPPricePerEcu] = useState('20');
  const [pMaxEcus, setPMaxEcus] = useState('5');
  const [pMaxTechs, setPMaxTechs] = useState('1');
  const [pAllowColors, setPAllowColors] = useState(false);
  const [pAllowConnectors, setPAllowConnectors] = useState(false);
  const [pAllowDiagram, setPAllowDiagram] = useState(false);
  const [pAllowExport, setPAllowExport] = useState(false);
  const [pAllowPrint, setPAllowPrint] = useState(false);
  const [pDesc, setPDesc] = useState('');
  const [pActive, setPActive] = useState(true);
  const [savingPlan, setSavingPlan] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, us, pl, vh, reqs] = await Promise.all([
        api.getAdminOverview(),
        api.listAdminUsers(),
        api.listAdminPlans(),
        api.listAdminVehicles(),
        api.listAdminEcuRequests(),
      ]);
      setOverview(ov);
      setUsers(us);
      setPlans(pl);
      setVehicles(vh);
      setEcuRequests(reqs);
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

  const filteredVehicles = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (vehicleVisFilter === 'public' && !v.is_public_catalog) return false;
      if (vehicleVisFilter === 'private' && v.is_public_catalog) return false;
      if (!q) return true;
      return `${v.make} ${v.model} ${v.year} ${v.ecu_code} ${v.engine} ${v.owner_name ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [vehicles, vehicleSearch, vehicleVisFilter]);

  const filteredRequests = useMemo(() => {
    return ecuRequests.filter((r) => {
      if (requestStatusFilter === 'pending') return r.status === 'pending';
      if (requestStatusFilter === 'approved') return r.status === 'approved';
      if (requestStatusFilter === 'rejected_revoked') {
        return r.status === 'rejected' || r.status === 'revoked';
      }
      return true;
    });
  }, [ecuRequests, requestStatusFilter]);

  const requestCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let other = 0;
    for (const r of ecuRequests) {
      if (r.status === 'pending') pending++;
      else if (r.status === 'approved') approved++;
      else other++;
    }
    return { all: ecuRequests.length, pending, approved, other };
  }, [ecuRequests]);

  const openCreateUser = () => {
    setEditingUser(null);
    setUName('');
    setUEmail('');
    setUPassword('');
    setURole('subscriber');
    setUActive(true);
    setUPlanId(plans[0] ? String(plans[0].id) : '');
    setUContractedEcus('1');
    setUSubStatus('active');
    const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    setUExpiresAt(in30);
    setUParentId('');
    setUCanExport(false);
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
    setUContractedEcus(String(u.contracted_ecus ?? 1));
    setUSubStatus(u.subscription_status);
    setUExpiresAt(u.subscription_expires_at ? u.subscription_expires_at.slice(0, 10) : '');
    setUParentId(u.parent_subscriber_id ? String(u.parent_subscriber_id) : '');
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
        contracted_ecus: Math.max(1, Number(uContractedEcus) || 1),
        subscription_status: uSubStatus,
        subscription_expires_at: uExpiresAt ? `${uExpiresAt}T23:59:59Z` : null,
        parent_subscriber_id: uRole === 'technician' && uParentId ? Number(uParentId) : null,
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
    setPPricingMode('fixed');
    setPPrice('100');
    setPPricePerEcu('20');
    setPMaxEcus('5');
    setPMaxTechs('2');
    setPAllowColors(true);
    setPAllowConnectors(true);
    setPAllowDiagram(false);
    setPAllowExport(false);
    setPAllowPrint(false);
    setPDesc('');
    setPActive(true);
    setPlanModalOpen(true);
  };

  const openEditPlan = (p: SubscriptionPlan) => {
    setEditingPlan(p);
    setPName(p.name);
    setPPricingMode(p.pricing_mode === 'per_ecu' ? 'per_ecu' : 'fixed');
    setPPrice(String(p.price_usd));
    setPPricePerEcu(String(p.price_per_ecu_usd ?? 20));
    setPMaxEcus(p.max_ecus === null ? '' : String(p.max_ecus));
    setPMaxTechs(p.max_technicians === null ? '' : String(p.max_technicians));
    setPAllowColors(p.allow_colors);
    setPAllowConnectors(p.allow_connectors);
    setPAllowDiagram(p.allow_wiring_diagram);
    setPAllowExport(p.allow_export);
    setPAllowPrint(p.allow_print);
    setPDesc(p.description || '');
    setPActive(p.is_active);
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const payload: Partial<SubscriptionPlan> = {
        name: pName.trim(),
        pricing_mode: pPricingMode,
        price_usd: Number(pPrice),
        price_per_ecu_usd: Number(pPricePerEcu),
        max_ecus: pMaxEcus.trim() === '' ? null : Number(pMaxEcus),
        max_technicians: pMaxTechs.trim() === '' ? null : Number(pMaxTechs),
        allow_colors: pAllowColors,
        allow_connectors: pAllowConnectors,
        allow_wiring_diagram: pAllowDiagram,
        allow_export: pAllowExport,
        allow_print: pAllowPrint,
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

  const handleReviewRequest = async (
    reqRow: AdminEcuRequestRow,
    nextStatus: EcuAccessStatus
  ) => {
    let adminNote = reqRow.admin_notes || '';
    if (nextStatus === 'rejected' || nextStatus === 'revoked') {
      const promptMsg =
        nextStatus === 'rejected'
          ? 'Motivo del rechazo (opcional):'
          : 'Motivo de la revocación (opcional):';
      const entered = window.prompt(promptMsg, adminNote);
      if (entered === null) return;
      adminNote = entered;
    }

    try {
      await api.reviewAdminEcuRequest(reqRow.id, {
        status: nextStatus,
        admin_notes: adminNote,
      });
      const verb =
        nextStatus === 'approved'
          ? 'aprobada'
          : nextStatus === 'rejected'
            ? 'rechazada'
            : 'revocada';
      onToast(`ECU ${reqRow.make} ${reqRow.model} ${verb} para ${reqRow.subscriber_name}`);
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error actualizando solicitud');
    }
  };

  const handleDirectAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignUserId || !assignVehicleId) return;
    setSavingAssign(true);
    try {
      await api.assignAdminEcuAccess({
        user_id: Number(assignUserId),
        vehicle_id: Number(assignVehicleId),
        admin_notes: assignNote.trim(),
        force: assignForce,
      });
      onToast('ECU asignada y aprobada al suscriptor');
      setAssignModalOpen(false);
      setAssignNote('');
      setAssignForce(false);
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error asignando ECU');
    } finally {
      setSavingAssign(false);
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
                Panel de Administración — Catálogo, Solicitudes y Planes
              </h2>
            </div>
            <p className="text-[11px] text-slate-500">
              Aprueba ECUs solicitadas por suscriptores, gestiona catálogo global/privado, usuarios y precios ($20/ECU, $100 Color, Ilimitado).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'requests' && (
            <button
              type="button"
              onClick={() => {
                setAssignUserId(subscribersList[0] ? String(subscribersList[0].id) : '');
                setAssignVehicleId(vehicles[0] ? String(vehicles[0].id) : '');
                setAssignNote('');
                setAssignForce(false);
                setAssignModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Asignar ECU a Suscriptor
            </button>
          )}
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
            <button
              type="button"
              onClick={() => {
                setTab('requests');
                setRequestStatusFilter('pending');
              }}
              className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                overview.pending_ecu_requests > 0
                  ? 'bg-amber-50 border-amber-300 hover:bg-amber-100/70'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between text-amber-600">
                <span className="text-[11px] font-semibold uppercase text-slate-500">
                  Solicitudes Pendientes
                </span>
                <Inbox className="w-4 h-4" />
              </div>
              <div className="font-mono-tech text-2xl font-bold text-slate-900 mt-1">
                {overview.pending_ecu_requests}
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                {overview.approved_ecu_assignments} asignaciones aprobadas
              </div>
            </button>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-indigo-500">
                <span className="text-[11px] font-semibold uppercase text-slate-400">
                  ECUs en Sistema
                </span>
                <Cpu className="w-4 h-4" />
              </div>
              <div className="font-mono-tech text-2xl font-bold text-slate-900 mt-1">
                {overview.total_ecus}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {overview.public_ecus} globales · {overview.private_ecus} no públicas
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
              <div className="text-[11px] text-emerald-600 mt-0.5">
                {overview.total_technicians} técnicos vinculados
              </div>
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
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-semibold uppercase">Usuarios Totales</span>
                <Users className="w-4 h-4" />
              </div>
              <div className="font-mono-tech text-2xl font-bold text-slate-900 mt-1">
                {overview.total_users}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {overview.total_admins} admin(s)
              </div>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="inline-flex flex-wrap rounded-xl bg-white border border-slate-200 p-1 gap-1">
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'requests' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            Solicitudes y Accesos ({ecuRequests.length})
            {requestCounts.pending > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-mono-tech">
                {requestCounts.pending}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('vehicles')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'vehicles' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Todas las ECUs ({vehicles.length})
          </button>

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
            Planes ({plans.length})
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
            Cargando información de administración...
          </div>
        ) : (
          <>
            {/* TAB 1: ECU ACCESS REQUESTS & APPROVALS */}
            {tab === 'requests' && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        ['ALL', `Todas (${requestCounts.all})`],
                        ['pending', `Pendientes (${requestCounts.pending})`],
                        ['approved', `Aprobadas (${requestCounts.approved})`],
                        ['rejected_revoked', `Rechazadas / Revocadas (${requestCounts.other})`],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setRequestStatusFilter(k)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          requestStatusFilter === k
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Solo las ECUs en estado <strong>Aprobada</strong> aparecen en el listado del suscriptor.
                  </div>
                </div>

                {filteredRequests.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-500">
                    No hay solicitudes o asignaciones en este filtro.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Suscriptor</th>
                          <th className="px-4 py-2.5">ECU Solicitada</th>
                          <th className="px-4 py-2.5">Cupo Suscriptor</th>
                          <th className="px-4 py-2.5">Notas</th>
                          <th className="px-4 py-2.5">Estado</th>
                          <th className="px-4 py-2.5 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRequests.map((r) => {
                          const st = ACCESS_STATUS_META[r.status] ?? ACCESS_STATUS_META.pending;
                          return (
                            <tr key={r.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-slate-900">{r.subscriber_name}</div>
                                <div className="text-[11px] text-slate-500 font-mono-tech">
                                  {r.subscriber_email}
                                </div>
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  {r.plan_name || 'Sin plan'}
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-semibold text-slate-900">
                                  {r.make} {r.model} {r.year}
                                </div>
                                <div className="text-[11px] font-mono-tech text-slate-500">
                                  {r.ecu_code || r.engine || '—'}
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono-tech">
                                <span
                                  className={
                                    r.subscriber_max_ecus !== null &&
                                    r.subscriber_approved_count >= r.subscriber_max_ecus
                                      ? 'text-red-600 font-bold'
                                      : 'text-slate-800 font-semibold'
                                  }
                                >
                                  {r.subscriber_approved_count} /{' '}
                                  {r.subscriber_max_ecus === null ? '∞' : r.subscriber_max_ecus}
                                </span>
                              </td>
                              <td className="px-4 py-3 max-w-xs">
                                {r.request_notes && (
                                  <div className="text-[11px] text-slate-700 truncate">
                                    <strong>Sol.:</strong> {r.request_notes}
                                  </div>
                                )}
                                {r.admin_notes && (
                                  <div className="text-[11px] text-slate-500 truncate">
                                    <strong>Admin:</strong> {r.admin_notes}
                                  </div>
                                )}
                                <div className="text-[10px] text-slate-400 font-mono-tech">
                                  {r.requested_at.slice(0, 10)}
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${st.cls}`}>
                                  {st.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {r.status !== 'approved' && (
                                    <button
                                      type="button"
                                      onClick={() => handleReviewRequest(r, 'approved')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      Aprobar
                                    </button>
                                  )}
                                  {r.status === 'pending' && (
                                    <button
                                      type="button"
                                      onClick={() => handleReviewRequest(r, 'rejected')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[11px] font-semibold hover:bg-red-100 cursor-pointer"
                                    >
                                      <XCircle className="w-3 h-3" />
                                      Rechazar
                                    </button>
                                  )}
                                  {r.status === 'approved' && (
                                    <button
                                      type="button"
                                      onClick={() => handleReviewRequest(r, 'revoked')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold hover:bg-slate-200 cursor-pointer"
                                    >
                                      <Ban className="w-3 h-3" />
                                      Revocar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    title="Eliminar registro"
                                    onClick={async () => {
                                      if (!window.confirm('¿Eliminar este registro de acceso?')) return;
                                      await api.deleteAdminEcuAccess(r.id);
                                      onToast('Registro eliminado');
                                      loadAll();
                                    }}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: ALL SYSTEM ECUs (GLOBAL CATALOG vs NON-PUBLIC) */}
            {tab === 'vehicles' && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        ['ALL', `Todas (${vehicles.length})`],
                        [
                          'public',
                          `Catálogo Global (${vehicles.filter((v) => v.is_public_catalog).length})`,
                        ],
                        [
                          'private',
                          `No públicas (${vehicles.filter((v) => !v.is_public_catalog).length})`,
                        ],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setVehicleVisFilter(k)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          vehicleVisFilter === k
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={vehicleSearch}
                      onChange={(e) => setVehicleSearch(e.target.value)}
                      placeholder="Buscar marca, modelo, código..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Vehículo / ECU</th>
                        <th className="px-4 py-2.5">Estado</th>
                        <th className="px-4 py-2.5">Contenido</th>
                        <th className="px-4 py-2.5">Suscriptores</th>
                        <th className="px-4 py-2.5">Catálogo</th>
                        <th className="px-4 py-2.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredVehicles.map((v) => {
                        const sm =
                          VALIDATION_STATUS_META[v.validation_status] ??
                          VALIDATION_STATUS_META.en_progreso;
                        return (
                          <tr key={v.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">
                                {v.make} {v.model} {v.year}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono-tech">
                                {v.ecu_code || v.engine || '—'}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                Creada por: {v.owner_name || 'Sistema'}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${sm.bg} ${sm.text}`}
                              >
                                {sm.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono-tech text-slate-700">
                              <div>{v.ecu_connector_count} ECU · {v.component_connector_count} comp.</div>
                              <div className="text-[10px] text-slate-400">
                                {v.configured_pins_count} pines config.
                              </div>
                            </td>
                            <td className="px-4 py-3 text-[11px]">
                              <span className="font-semibold text-emerald-700">
                                {v.approved_subscribers_count} aprob.
                              </span>
                              {v.pending_requests_count > 0 && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold text-[10px]">
                                  {v.pending_requests_count} pend.
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.updateVehicleVisibility(v.id, !v.is_public_catalog);
                                  onToast(
                                    !v.is_public_catalog
                                      ? `${v.make} ${v.model} publicada en Catálogo Global`
                                      : `${v.make} ${v.model} cambiada a No pública`
                                  );
                                  loadAll();
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                  v.is_public_catalog
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                    : 'bg-amber-50 border-amber-200 text-amber-800'
                                }`}
                              >
                                {v.is_public_catalog ? (
                                  <>
                                    <Globe className="w-3.5 h-3.5" /> Catálogo Global
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3.5 h-3.5" /> No pública
                                  </>
                                )}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenVehicle(v.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  Abrir
                                </button>
                                <button
                                  type="button"
                                  title="Clonar ECU (solo Administrador)"
                                  onClick={async () => {
                                    const cloned = await api.cloneVehicle(v.id);
                                    onToast(`ECU clonada: ${cloned.make} ${cloned.model}`);
                                    loadAll();
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold hover:bg-emerald-100 cursor-pointer"
                                >
                                  <CopyPlus className="w-3 h-3" />
                                  Clonar
                                </button>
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

            {/* TAB 3: USERS & SUBSCRIPTIONS */}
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

                  <div className="relative w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar usuario o correo..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Usuario</th>
                        <th className="px-4 py-2.5">Rol</th>
                        <th className="px-4 py-2.5">Plan / Mensualidad</th>
                        <th className="px-4 py-2.5">ECUs Aprobadas</th>
                        <th className="px-4 py-2.5">Cuenta</th>
                        <th className="px-4 py-2.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.map((u) => {
                        const rm = ROLE_META[u.role];
                        const sm = SUB_STATUS_META[u.subscription_status] ?? SUB_STATUS_META.active;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{u.full_name}</div>
                              <div className="text-[11px] font-mono-tech text-slate-500">{u.email}</div>
                              {u.parent_subscriber_name && (
                                <div className="text-[10px] text-sky-700">
                                  Taller: {u.parent_subscriber_name}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${rm.bg} ${rm.text}`}
                              >
                                {rm.label}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {u.role === 'admin' ? (
                                <span className="text-slate-400">Admin total</span>
                              ) : (
                                <div>
                                  <div className="font-semibold text-slate-800">
                                    {u.plan_name || 'Sin plan'}
                                    {u.role === 'subscriber' && (
                                      <span className="font-mono-tech text-emerald-700 ml-1.5">
                                        ${u.monthly_price_usd}/mes
                                      </span>
                                    )}
                                  </div>
                                  <span className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold ${sm.cls}`}>
                                    {sm.label}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono-tech">
                              {u.role === 'admin' ? (
                                <span className="text-slate-400">Todas</span>
                              ) : (
                                <div>
                                  <span className="font-bold text-slate-900">
                                    {u.ecus_count} / {u.effective_max_ecus === null ? '∞' : u.effective_max_ecus}
                                  </span>
                                  {u.pending_ecus_count > 0 && (
                                    <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px] font-sans font-semibold">
                                      +{u.pending_ecus_count} pend.
                                    </span>
                                  )}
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
                                    !u.is_active
                                      ? `Cuenta ${u.full_name} activada`
                                      : `Cuenta ${u.full_name} suspendida`
                                  );
                                  loadAll();
                                }}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer disabled:cursor-default ${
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

            {/* TAB 4: SUBSCRIPTION PLANS */}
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
                            {p.code} · {p.pricing_mode === 'per_ecu' ? 'Por ECU' : 'Fijo'}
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
                          ${p.pricing_mode === 'per_ecu' ? p.price_per_ecu_usd : p.price_usd}
                        </span>
                        <span className="text-xs text-slate-500">
                          {p.pricing_mode === 'per_ecu' ? 'USD / ECU / mes' : 'USD / mes'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 mt-2">{p.description}</p>

                      <div className="mt-4 space-y-2 text-xs border-t border-slate-100 pt-3">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Límite de ECUs</span>
                          <span className="font-mono-tech font-bold text-slate-900">
                            {p.max_ecus === null ? 'Sin límite' : `Hasta ${p.max_ecus} ECUs`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Impresión a colores</span>
                          <span className={`inline-flex items-center gap-1 font-semibold ${p.allow_colors ? 'text-emerald-700' : 'text-slate-500'}`}>
                            <Palette className="w-3 h-3" /> {p.allow_colors ? 'A colores' : 'Blanco y Negro'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Conectores al imprimir</span>
                          <span className={`inline-flex items-center gap-1 font-semibold ${p.allow_connectors ? 'text-emerald-700' : 'text-slate-400'}`}>
                            <Cable className="w-3 h-3" /> {p.allow_connectors ? 'Incluidos' : 'No'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Diagrama de cableado</span>
                          <span className={`inline-flex items-center gap-1 font-semibold ${p.allow_wiring_diagram ? 'text-emerald-700' : 'text-slate-400'}`}>
                            {p.allow_wiring_diagram ? 'Habilitado' : 'Bloqueado'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Descargar PNG / SVG</span>
                          <span className={`inline-flex items-center gap-1 font-semibold ${p.allow_export ? 'text-emerald-700' : 'text-red-600'}`}>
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
                          <span className="text-slate-500">Imprimir reportes</span>
                          <span className={`inline-flex items-center gap-1 font-semibold ${p.allow_print ? 'text-emerald-700' : 'text-red-600'}`}>
                            <Printer className="w-3 h-3" /> {p.allow_print ? 'Habilitado' : 'Bloqueado'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{p.subscribers_count ?? 0} suscriptor(es)</span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          p.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {p.is_active ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal: Direct ECU Assignment */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Asignar ECU a Suscriptor</h3>
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleDirectAssign} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Suscriptor *</label>
                <select
                  required
                  value={assignUserId}
                  onChange={(e) => setAssignUserId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value="">Selecciona un suscriptor...</option>
                  {subscribersList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.ecus_count}/{s.effective_max_ecus ?? '∞'} ECUs)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ECU *</label>
                <select
                  required
                  value={assignVehicleId}
                  onChange={(e) => setAssignVehicleId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value="">Selecciona una ECU...</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.make} {v.model} {v.year} {v.ecu_code ? `(${v.ecu_code})` : ''}{' '}
                      {v.is_public_catalog ? '[Global]' : '[No pública]'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nota (opcional)</label>
                <input
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  placeholder="Ej. Aprobada por pago mensual"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignForce}
                  onChange={(e) => setAssignForce(e.target.checked)}
                  className="accent-slate-900"
                />
                Ignorar límite de ECUs del plan (cortesía del administrador)
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingAssign}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingAssign ? 'Asignando...' : 'Aprobar y Asignar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
                    onChange={(e) => setURole(e.target.value as UserRole)}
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
                    Asociar a Suscriptor / Taller
                  </label>
                  <select
                    value={uParentId}
                    onChange={(e) => setUParentId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="">— Sin suscriptor asignado —</option>
                    {subscribersList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {uRole !== 'admin' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Plan</label>
                    <select
                      value={uPlanId}
                      onChange={(e) => setUPlanId(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="">Sin plan</option>
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (
                          {p.pricing_mode === 'per_ecu'
                            ? `$${p.price_per_ecu_usd}/ECU`
                            : `$${p.price_usd}/mes`}
                          )
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ECUs Contratadas
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={uContractedEcus}
                      onChange={(e) => setUContractedEcus(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Estado</label>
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
                </div>
              )}

              {uRole !== 'admin' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha de vencimiento
                  </label>
                  <input
                    type="date"
                    value={uExpiresAt}
                    onChange={(e) => setUExpiresAt(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
                  />
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uActive}
                    onChange={(e) => setUActive(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Cuenta activa (puede iniciar sesión)</span>
                </label>
                {uRole === 'technician' && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={uCanExport}
                      onChange={(e) => setUCanExport(e.target.checked)}
                      className="accent-slate-900"
                    />
                    <span>Permitir descargar / imprimir (si el plan del taller lo incluye)</span>
                  </label>
                )}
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
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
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
                    Modo de cobro
                  </label>
                  <select
                    value={pPricingMode}
                    onChange={(e) => setPPricingMode(e.target.value as PlanPricingMode)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="per_ecu">Por ECU ($/ECU × cantidad)</option>
                    <option value="fixed">Tarifa mensual fija ($/mes)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {pPricingMode === 'per_ecu' ? 'Precio/ECU (USD)' : 'Precio mensual (USD)'}
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    step="1"
                    value={pPricingMode === 'per_ecu' ? pPricePerEcu : pPrice}
                    onChange={(e) =>
                      pPricingMode === 'per_ecu'
                        ? setPPricePerEcu(e.target.value)
                        : setPPrice(e.target.value)
                    }
                    className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tope ECUs (vacío = ∞)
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
                    Máx. Técnicos (∞)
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

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pAllowColors}
                    onChange={(e) => setPAllowColors(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Impresión a colores (si no: B/N)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pAllowConnectors}
                    onChange={(e) => setPAllowConnectors(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Incluir conectores al imprimir</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pAllowDiagram}
                    onChange={(e) => setPAllowDiagram(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Diagrama de cableado</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pAllowExport}
                    onChange={(e) => setPAllowExport(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Descargar PNG / SVG</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pAllowPrint}
                    onChange={(e) => setPAllowPrint(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Imprimir fichas / reportes</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pActive}
                    onChange={(e) => setPActive(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Plan visible / activo</span>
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
