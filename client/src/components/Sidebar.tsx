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
} from 'lucide-react';
import { VALIDATION_STATUS_META } from '../constants/pinTypes';
import type { AuthUser, VehicleSummary } from '../types';

interface SidebarProps {
  currentUser: AuthUser;
  activeView: 'workspace' | 'user_panel' | 'admin_panel';
  vehicles: VehicleSummary[];
  selectedVehicleId: number | null;
  onSelectVehicle: (id: number) => void;
  onCreateVehicle: () => void;
  onOpenUserPanel: () => void;
  onOpenAdminPanel: () => void;
  onLogout: () => void;
}

export function Sidebar({
  currentUser,
  activeView,
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
  onCreateVehicle,
  onOpenUserPanel,
  onOpenAdminPanel,
  onLogout,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const [makeFilter, setMakeFilter] = useState<string>('ALL');

  const makes = useMemo(() => {
    const set = new Set(vehicles.map((v) => v.make));
    return Array.from(set).sort();
  }, [vehicles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (makeFilter !== 'ALL' && v.make !== makeFilter) return false;
      if (!q) return true;
      const hay = `${v.make} ${v.model} ${v.year} ${v.engine} ${v.ecu_code}`.toLowerCase();
      return hay.includes(q);
    });
  }, [vehicles, query, makeFilter]);

  const { permissions } = currentUser;
  const roleLabel =
    currentUser.role === 'admin'
      ? 'Administrador'
      : currentUser.role === 'subscriber'
        ? 'Suscriptor'
        : 'Técnico';

  return (
    <aside className="w-72 shrink-0 bg-white border-r border-slate-200 flex flex-col h-screen sticky top-0">
      {/* Brand header */}
      <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-xs">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-900 leading-none">
              PinoutLab
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">ECUs &amp; Conectores</p>
          </div>
        </div>
        {permissions.can_create && (
          <button
            onClick={onCreateVehicle}
            title="Registrar nuevo vehículo / ECU"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuevo
          </button>
        )}
      </div>

      {/* Quota Pill for Subscribers/Technicians */}
      {currentUser.role !== 'admin' && (
        <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px]">
          <span className="text-slate-600 font-medium truncate">
            {currentUser.plan ? `${currentUser.plan.name} ($${currentUser.plan.price_usd})` : 'Sin plan'}
          </span>
          <span className="font-mono-tech font-bold text-slate-800 shrink-0">
            {permissions.ecus_used} / {permissions.max_ecus === null ? '∞' : permissions.max_ecus} ECUs
          </span>
        </div>
      )}

      {/* Search & Filter */}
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
            <p className="text-xs font-medium text-slate-600">Sin vehículos</p>
            <p className="text-[11px] text-slate-400 mt-1">
              {permissions.can_create
                ? 'Crea un vehículo para documentar su ECU y conectores.'
                : 'No hay vehículos disponibles en tu cuenta.'}
            </p>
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
                  {v.is_public_catalog && (
                    <span
                      title="ECU en catálogo compartido"
                      className={`inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                        isSelected
                          ? 'bg-white/15 text-emerald-300'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      <Globe className="w-2.5 h-2.5" />
                      Catálogo
                    </span>
                  )}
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
              currentUser.role !== 'admin' ? 'col-span-2' : ''
            } ${
              activeView === 'user_panel'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <UserCog className="w-3 h-3" />
            Mi Panel
          </button>

          {currentUser.role === 'admin' && (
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
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
