import { useMemo, useState } from 'react';
import {
  Car,
  Plus,
  Search,
  Cpu,
  CheckCircle2,
  Clock,
  FileText,
  Shield,
  Crown,
  Wrench,
  LogOut,
  UserCog,
  Globe,
  Lock,
  Send,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { VALIDATION_STATUS_META } from '../constants/pinTypes';
import type { AuthUser, VehicleSummary } from '../types';

interface SidebarProps {
  currentUser: AuthUser;
  activeView: 'workspace' | 'catalog' | 'user_panel' | 'admin_panel';
  vehicles: VehicleSummary[];
  selectedVehicleId: number | null;
  pendingAdminRequests?: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectVehicle: (id: number) => void;
  onCreateVehicle: () => void;
  onOpenCatalog: () => void;
  onOpenUserPanel: () => void;
  onOpenAdminPanel: () => void;
  onLogout: () => void;
}

export function Sidebar({
  currentUser,
  activeView,
  vehicles,
  selectedVehicleId,
  pendingAdminRequests = 0,
  collapsed,
  onToggleCollapse,
  onSelectVehicle,
  onCreateVehicle,
  onOpenCatalog,
  onOpenUserPanel,
  onOpenAdminPanel,
  onLogout,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const [makeFilter, setMakeFilter] = useState<string>('ALL');
  const [visibilityFilter, setVisibilityFilter] = useState<'ALL' | 'public' | 'private'>('ALL');

  const isAdmin = currentUser.role === 'admin';

  const makes = useMemo(() => {
    const set = new Set(vehicles.map((v) => v.make));
    return Array.from(set).sort();
  }, [vehicles]);

  const visibilityCounts = useMemo(() => {
    let pub = 0;
    let priv = 0;
    for (const v of vehicles) {
      if (v.is_public_catalog) pub++;
      else priv++;
    }
    return { all: vehicles.length, pub, priv };
  }, [vehicles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (isAdmin) {
        if (visibilityFilter === 'public' && !v.is_public_catalog) return false;
        if (visibilityFilter === 'private' && v.is_public_catalog) return false;
      }
      if (makeFilter !== 'ALL' && v.make !== makeFilter) return false;
      if (!q) return true;
      const hay = `${v.make} ${v.model} ${v.year} ${v.engine} ${v.ecu_code}`.toLowerCase();
      return hay.includes(q);
    });
  }, [vehicles, query, makeFilter, visibilityFilter, isAdmin]);

  const { permissions } = currentUser;
  const roleLabel =
    currentUser.role === 'admin'
      ? 'Administrador'
      : currentUser.role === 'subscriber'
        ? 'Suscriptor'
        : 'Técnico';

  // Collapsed slim vertical rail
  if (collapsed) {
    return (
      <aside className="w-14 shrink-0 bg-white border-r border-slate-200 flex flex-col items-center py-3 justify-between h-screen sticky top-0 transition-all duration-200 print:hidden">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expandir menú de ECUs"
            className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center hover:bg-slate-800 transition-colors cursor-pointer shadow-xs"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>

          <div className="w-6 h-px bg-slate-200 my-0.5" />

          {isAdmin ? (
            <button
              type="button"
              onClick={onCreateVehicle}
              title="Registrar nueva ECU"
              className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenCatalog}
              title="Solicitar ECUs del Catálogo"
              className={`relative w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                activeView === 'catalog'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <Send className="w-4 h-4" />
              {permissions.pending_ecu_requests > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-mono-tech font-bold flex items-center justify-center">
                  {permissions.pending_ecu_requests}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            title={`Ver listado de ECUs (${vehicles.length})`}
            className="relative w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <Car className="w-4 h-4" />
            <span className="absolute -bottom-1 -right-1 px-1 rounded-full bg-slate-800 text-white text-[9px] font-mono-tech">
              {vehicles.length}
            </span>
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onOpenUserPanel}
            title="Mi Panel"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
              activeView === 'user_panel'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <UserCog className="w-4 h-4" />
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              title="Panel de Administración"
              className={`relative w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                activeView === 'admin_panel'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              <Shield className="w-4 h-4" />
              {pendingAdminRequests > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-mono-tech font-bold flex items-center justify-center">
                  {pendingAdminRequests}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            className="w-9 h-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-72 shrink-0 bg-white border-r border-slate-200 flex flex-col h-screen sticky top-0 transition-all duration-200 print:hidden">
      {/* Brand header */}
      <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-xs shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-tight text-slate-900 leading-none">
              PinoutLab
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">ECUs &amp; Conectores</p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isAdmin && (
            <button
              onClick={onCreateVehicle}
              title="Registrar nuevo vehículo / ECU"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Colapsar menú de ECUs"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quota Pill & Request Catalog CTA for Subscribers/Technicians */}
      {!isAdmin && (
        <div className="px-3 py-2.5 bg-slate-50 border-b border-slate-200/80 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-600 font-medium truncate">
              {currentUser.plan
                ? `${currentUser.plan.name} ($${permissions.monthly_price_usd}/mes)`
                : 'Sin plan'}
            </span>
            <span className="font-mono-tech font-bold text-slate-800 shrink-0">
              {permissions.ecus_used} / {permissions.max_ecus === null ? '∞' : permissions.max_ecus} ECUs
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenCatalog}
            className={`w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              activeView === 'catalog'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <Send className="w-3 h-3" />
            Solicitar ECUs del Catálogo
            {permissions.pending_ecu_requests > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-mono-tech">
                {permissions.pending_ecu_requests}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="p-3 border-b border-slate-100 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar marca, modelo, año, ECU..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-all"
          />
        </div>

        {/* Admin Global vs Non-Public Visibility Filter */}
        {isAdmin && (
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['ALL', `Todas (${visibilityCounts.all})`],
                ['public', `Global (${visibilityCounts.pub})`],
                ['private', `Priv. (${visibilityCounts.priv})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setVisibilityFilter(key)}
                className={`px-1.5 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                  visibilityFilter === key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {makes.length > 1 && (
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setMakeFilter('ALL')}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                makeFilter === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Todas
            </button>
            {makes.map((m) => (
              <button
                key={m}
                onClick={() => setMakeFilter(m)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  makeFilter === m
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Vehicle List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filtered.length === 0 ? (
          <div className="text-center py-10 px-4">
            <Car className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-medium text-slate-600">
              {isAdmin ? 'Sin vehículos en este filtro' : 'Sin ECUs aprobadas aún'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {isAdmin
                ? 'Crea una nueva ECU para documentarla y publicarla en el catálogo.'
                : 'Solicita ECUs desde el Catálogo Global para que el administrador las apruebe.'}
            </p>
            {!isAdmin && (
              <button
                type="button"
                onClick={onOpenCatalog}
                className="mt-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Globe className="w-3 h-3" />
                Ir al Catálogo
              </button>
            )}
          </div>
        ) : (
          filtered.map((v) => {
            const isSelected = activeView === 'workspace' && v.id === selectedVehicleId;
            const statusMeta =
              VALIDATION_STATUS_META[v.validation_status] ?? VALIDATION_STATUS_META.en_progreso;
            const StatusIcon =
              v.validation_status === 'validado'
                ? CheckCircle2
                : v.validation_status === 'en_progreso'
                  ? Clock
                  : FileText;

            return (
              <button
                key={v.id}
                onClick={() => onSelectVehicle(v.id)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200/80 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold leading-snug truncate">
                      {v.make} {v.model}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 truncate ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {v.year} {v.engine ? `· ${v.engine}` : ''}
                    </div>
                  </div>
                  {isAdmin &&
                    (v.is_public_catalog ? (
                      <span
                        title="Visible en Catálogo Global para solicitudes"
                        className={`inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                          isSelected
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        <Globe className="w-2.5 h-2.5" />
                        Global
                      </span>
                    ) : (
                      <span
                        title="No pública (solo visible para el administrador)"
                        className={`inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                          isSelected
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        <Lock className="w-2.5 h-2.5" />
                        No pública
                      </span>
                    ))}
                </div>

                {v.ecu_code && (
                  <div
                    className={`font-mono-tech text-[10px] mt-1.5 truncate ${
                      isSelected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {v.ecu_code}
                  </div>
                )}

                <div className="mt-2 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md border ${
                      isSelected
                        ? 'bg-white/10 border-white/15 text-slate-200'
                        : `${statusMeta.bg} ${statusMeta.text}`
                    }`}
                  >
                    <StatusIcon className="w-2.5 h-2.5" />
                    {statusMeta.label}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {v.ecu_connector_count ?? 0} ECU · {v.component_connector_count ?? 0} con.
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Authenticated User Footer & Panel Switchers */}
      <div className="p-3 border-t border-slate-200 bg-slate-50/80 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              {currentUser.role === 'admin' ? (
                <Shield className="w-3.5 h-3.5 text-amber-400" />
              ) : currentUser.role === 'subscriber' ? (
                <Crown className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Wrench className="w-3.5 h-3.5 text-sky-400" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                {currentUser.full_name}
              </div>
              <div className="text-[10px] text-slate-500 truncate">{roleLabel}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onOpenUserPanel}
            className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              !isAdmin ? 'col-span-2' : ''
            } ${
              activeView === 'user_panel'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <UserCog className="w-3 h-3" />
            Mi Panel
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                activeView === 'admin_panel'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
              }`}
            >
              <Shield className="w-3 h-3" />
              Admin
              {pendingAdminRequests > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[9px] font-mono-tech">
                  {pendingAdminRequests}
                </span>
              )}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
