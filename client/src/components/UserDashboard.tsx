import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Cable,
  Check,
  CheckCircle2,
  Crown,
  Download,
  KeyRound,
  Lock,
  Minus,
  Palette,
  Plus,
  Printer,
  Save,
  Shield,
  Trash2,
  User,
  Wrench,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type { AuthUser, SubscriptionPlan, TechnicianRow } from '../types';

interface UserDashboardProps {
  user: AuthUser;
  onBack: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onToast: (msg: string) => void;
}

export function UserDashboard({
  user,
  onBack,
  onUserUpdated,
  onToast,
}: UserDashboardProps) {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [technicians, setTechnicians] = useState<TechnicianRow[]>([]);

  // Per-ECU quantity state for dynamic pricing plans
  const [ecuQuantity, setEcuQuantity] = useState<number>(Math.max(1, user.contracted_ecus || 1));

  // Profile form
  const [fullName, setFullName] = useState(user.full_name);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Add technician form (for Subscribers)
  const [techName, setTechName] = useState('');
  const [techEmail, setTechEmail] = useState('');
  const [techPassword, setTechPassword] = useState('');
  const [techCanExport, setTechCanExport] = useState(false);
  const [addingTech, setAddingTech] = useState(false);
  const [changingPlanId, setChangingPlanId] = useState<number | null>(null);

  useEffect(() => {
    setEcuQuantity(Math.max(1, user.contracted_ecus || 1));
  }, [user.contracted_ecus]);

  const loadData = useCallback(async () => {
    try {
      const pList = await api.listPublicPlans();
      setPlans(pList);
      if (user.role === 'subscriber' || user.role === 'admin') {
        const techs = await api.listMyTechnicians();
        setTechnicians(techs);
      }
    } catch {
      // silent
    }
  }, [user.role]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await api.updateProfile({
        full_name: fullName,
        ...(newPassword ? { current_password: currentPassword, new_password: newPassword } : {}),
      });
      onUserUpdated(updated);
      setCurrentPassword('');
      setNewPassword('');
      onToast('Perfil actualizado correctamente');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error actualizando perfil');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePlan = async (plan: SubscriptionPlan, customQty?: number) => {
    setChangingPlanId(plan.id);
    try {
      const qty = plan.pricing_mode === 'per_ecu' ? (customQty ?? ecuQuantity) : undefined;
      const updated = await api.changePlan(plan.id, qty);
      onUserUpdated(updated);
      const total =
        plan.pricing_mode === 'per_ecu'
          ? plan.price_per_ecu_usd * (qty ?? 1)
          : plan.price_usd;
      onToast(`Suscripción actualizada: ${plan.name} ($${total}/mes)`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error al cambiar de plan');
    } finally {
      setChangingPlanId(null);
    }
  };

  const handleCreateTechnician = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingTech(true);
    try {
      await api.createMyTechnician({
        full_name: techName.trim(),
        email: techEmail.trim().toLowerCase(),
        password: techPassword,
        can_create: false,
        can_edit: false,
        can_export: techCanExport,
      });
      setTechName('');
      setTechEmail('');
      setTechPassword('');
      onToast('Técnico creado y vinculado a tu cuenta');
      const updatedMe = await api.getMe();
      onUserUpdated(updatedMe);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error creando técnico');
    } finally {
      setAddingTech(false);
    }
  };

  const { permissions } = user;
  const usagePercent =
    permissions.max_ecus !== null && permissions.max_ecus > 0
      ? Math.min(100, Math.round((permissions.ecus_used / permissions.max_ecus) * 100))
      : 0;

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-slate-50 min-h-screen">
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-20 flex items-center justify-between gap-4">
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
              {user.role === 'admin' ? (
                <Shield className="w-4 h-4 text-amber-600" />
              ) : user.role === 'subscriber' ? (
                <Crown className="w-4 h-4 text-emerald-600" />
              ) : (
                <Wrench className="w-4 h-4 text-sky-600" />
              )}
              <h2 className="text-base font-bold text-slate-900">
                Mi Cuenta, Suscripción y Permisos
              </h2>
            </div>
            <p className="text-[11px] text-slate-500">
              {user.full_name} · {user.email}
            </p>
          </div>
        </div>
      </header>

      <div className="p-6 space-y-5 max-w-5xl w-full mx-auto">
        {/* Top Summary: Plan Status + Effective Permissions Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Subscription Card */}
          <div className="md:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {user.role === 'technician'
                      ? 'Suscripción del Taller Asociado'
                      : 'Tu Suscripción Actual'}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                    {user.role === 'admin'
                      ? 'Administrador (Sin límites)'
                      : user.plan?.name || 'Sin plan asignado'}
                  </h3>
                  {user.parent_subscriber_name && (
                    <p className="text-xs text-sky-700 mt-0.5">
                      Vinculado a: <strong>{user.parent_subscriber_name}</strong>
                    </p>
                  )}
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                    permissions.subscription_active
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {permissions.subscription_active
                    ? 'Suscripción Activa'
                    : `Estado: ${user.subscription_status}`}
                </span>
              </div>

              {user.plan && user.role !== 'admin' && (
                <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
                  <span className="font-mono-tech text-2xl font-bold text-slate-900">
                    ${permissions.monthly_price_usd}
                  </span>
                  <span className="text-xs text-slate-500">USD / mes</span>
                  {user.plan.pricing_mode === 'per_ecu' && (
                    <span className="text-xs text-emerald-700 font-medium ml-1">
                      ({permissions.contracted_ecus} ECU(s) × ${user.plan.price_per_ecu_usd})
                    </span>
                  )}
                  {user.subscription_expires_at && (
                    <span className="text-[11px] text-slate-400 ml-2 font-mono-tech">
                      · Vigente hasta {user.subscription_expires_at.slice(0, 10)}
                    </span>
                  )}
                </div>
              )}

              {/* ECU Quota Bar */}
              <div className="mt-5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">ECUs aprobadas en tu cuenta</span>
                  <span className="font-mono-tech font-bold text-slate-900">
                    {permissions.ecus_used} /{' '}
                    {permissions.max_ecus === null ? 'Ilimitadas' : permissions.max_ecus}
                  </span>
                </div>
                {permissions.max_ecus !== null ? (
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        usagePercent >= 90
                          ? 'bg-red-500'
                          : usagePercent >= 70
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${usagePercent}%` }}
                    />
                  </div>
                ) : (
                  <div className="text-[11px] text-emerald-700 font-medium">
                    Plan sin límite de ECUs aprobadas.
                  </div>
                )}
                {permissions.pending_ecu_requests > 0 && (
                  <div className="text-[11px] text-amber-700 font-medium">
                    Tienes {permissions.pending_ecu_requests} solicitud(es) pendiente(s) de aprobación por el administrador.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Effective Permissions Matrix */}
          <div className="md:col-span-5 bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Funciones Incluidas en tu Plan
            </h3>
            <div className="space-y-2 text-xs">
              {(
                [
                  ['Visualización en pantalla a colores', permissions.can_view],
                  ['Imprimir reporte básico (Blanco y Negro)', permissions.can_print],
                  ['Imprimir pines y reportes a colores', permissions.can_view_colors],
                  ['Imprimir con conectores externos', permissions.can_view_connectors],
                  ['Diagrama de cableado interactivo', permissions.can_view_wiring_diagram],
                  ['Descargar imágenes PNG / SVG', permissions.can_export],
                  ['Solicitar ECUs del catálogo', permissions.can_request_ecus],
                  ['Gestionar técnicos del taller', permissions.can_manage_technicians],
                ] as const
              ).map(([label, allowed]) => (
                <div
                  key={label}
                  className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0"
                >
                  <span className="text-slate-700">{label}</span>
                  {allowed ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Sí
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400 font-medium">
                      <XCircle className="w-3.5 h-3.5" /> No
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Plans Selector (for Subscribers) */}
        {user.role === 'subscriber' && plans.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-sm font-bold text-slate-900">Planes Disponibles</h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Ningún plan tiene límite de ECUs: en el Plan Inicial pagas $20/mes por cada ECU que elijas, y en Profesional Color o Ilimitado obtienes impresión a colores, diagrama y descargas según tu nivel.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {plans.map((p) => {
                const isCurrent = user.plan_id === p.id;
                const isPerEcu = p.pricing_mode === 'per_ecu';
                const qtyChanged = isCurrent && isPerEcu && ecuQuantity !== user.contracted_ecus;
                const computedPrice = isPerEcu ? p.price_per_ecu_usd * ecuQuantity : p.price_usd;

                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border-2 p-4 flex flex-col justify-between ${
                      isCurrent
                        ? 'border-emerald-600 bg-emerald-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-slate-900">{p.name}</h4>
                        {isCurrent && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                            Plan actual
                          </span>
                        )}
                      </div>

                      <div className="mt-2 font-mono-tech text-2xl font-bold text-slate-900">
                        ${computedPrice}
                        <span className="text-xs font-normal text-slate-500">/mes</span>
                      </div>
                      {isPerEcu && (
                        <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                          ${p.price_per_ecu_usd}/mes × {ecuQuantity} ECU(s)
                        </div>
                      )}

                      <p className="text-[11px] text-slate-600 mt-1.5">{p.description}</p>

                      {isPerEcu && (
                        <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700">
                            Cantidad de ECUs:
                          </span>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEcuQuantity((q) => Math.max(1, q - 1))}
                              className="w-6 h-6 rounded-md border border-slate-300 bg-white flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              value={ecuQuantity}
                              onChange={(e) => setEcuQuantity(Math.max(1, Number(e.target.value) || 1))}
                              className="w-12 text-center font-mono-tech text-xs font-bold rounded-md border border-slate-300 bg-white py-0.5"
                            />
                            <button
                              type="button"
                              onClick={() => setEcuQuantity((q) => q + 1)}
                              className="w-6 h-6 rounded-md border border-slate-300 bg-white flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}

                      <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                        <li className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          {isPerEcu
                            ? `${ecuQuantity} ECU(s) elegidas (sin tope máximo)`
                            : 'Sin límite de ECUs aprobadas'}
                        </li>
                        <li className="flex items-center gap-1.5">
                          {p.allow_colors ? (
                            <Palette className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Printer className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          )}
                          {p.allow_colors
                            ? 'Impresión de reportes y pines a colores'
                            : 'Impresión de reporte en Blanco y Negro'}
                        </li>
                        <li className="flex items-center gap-1.5">
                          {p.allow_connectors ? (
                            <Cable className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          {p.allow_connectors
                            ? 'Conectores externos incluidos al imprimir'
                            : 'Sin conectores al imprimir'}
                        </li>
                        <li className="flex items-center gap-1.5">
                          {p.allow_wiring_diagram ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          {p.allow_wiring_diagram
                            ? 'Diagrama de cableado interactivo'
                            : 'Sin diagrama de cableado'}
                        </li>
                        <li className="flex items-center gap-1.5">
                          {p.allow_export ? (
                            <Download className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          {p.allow_export
                            ? 'Descarga completa PNG / SVG'
                            : 'Sin descarga PNG / SVG'}
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={(isCurrent && !qtyChanged) || changingPlanId === p.id}
                      onClick={() => handleChangePlan(p, isPerEcu ? ecuQuantity : undefined)}
                      className={`mt-4 w-full py-2 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                        isCurrent && !qtyChanged
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {changingPlanId === p.id
                        ? 'Actualizando...'
                        : qtyChanged
                          ? `Actualizar a ${ecuQuantity} ECU(s) ($${computedPrice}/mes)`
                          : isCurrent
                            ? 'Plan activo'
                            : `Elegir ${p.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Subscriber's Technicians Management */}
        {user.role === 'subscriber' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-sky-600" />
                  Técnicos de mi Taller ({technicians.length} /{' '}
                  {permissions.max_technicians === null ? '∞' : permissions.max_technicians})
                </h3>
                <p className="text-xs text-slate-500">
                  Tus técnicos consultan las mismas ECUs aprobadas de tu suscripción (modo lectura).
                </p>
              </div>
            </div>

            {permissions.can_manage_technicians && (
              <form
                onSubmit={handleCreateTechnician}
                className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <input
                    required
                    value={techName}
                    onChange={(e) => setTechName(e.target.value)}
                    placeholder="Nombre del técnico *"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    required
                    type="email"
                    value={techEmail}
                    onChange={(e) => setTechEmail(e.target.value)}
                    placeholder="correo@taller.com *"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={techPassword}
                    onChange={(e) => setTechPassword(e.target.value)}
                    placeholder="Contraseña inicial *"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                    {user.plan?.allow_export && (
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={techCanExport}
                          onChange={(e) => setTechCanExport(e.target.checked)}
                          className="accent-slate-900"
                        />
                        Permitir descargar / imprimir
                      </label>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={addingTech}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addingTech ? 'Creando...' : 'Agregar Técnico'}
                  </button>
                </div>
              </form>
            )}

            {technicians.length > 0 && (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {technicians.map((t) => (
                  <div
                    key={t.id}
                    className="px-4 py-3 bg-white flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">{t.full_name}</div>
                      <div className="text-[11px] font-mono-tech text-slate-500">{t.email}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {user.plan?.allow_export && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateMyTechnician(t.id, { can_export: !t.can_export });
                            onToast(`Permiso de descarga actualizado para ${t.full_name}`);
                            loadData();
                          }}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                            t.can_export
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                          }`}
                        >
                          Descargar / Imprimir
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`¿Eliminar al técnico ${t.full_name}?`)) return;
                          await api.deleteMyTechnician(t.id);
                          onToast('Técnico eliminado');
                          const updatedMe = await api.getMe();
                          onUserUpdated(updatedMe);
                          loadData();
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Profile & Password Update */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-3">
            <User className="w-4 h-4 text-slate-700" />
            Datos de Perfil y Seguridad
          </h3>
          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre / Taller
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contraseña actual (solo si deseas cambiarla)
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nueva contraseña
              </label>
              <input
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mín. 6 caracteres"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div className="md:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                {newPassword ? <KeyRound className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                {savingProfile ? 'Guardando...' : 'Guardar perfil'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
