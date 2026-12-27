import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  Globe,
  Search,
  Send,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { VALIDATION_STATUS_META } from '../constants/pinTypes';
import type { AuthUser, CatalogEcuItem } from '../types';

interface EcuCatalogViewProps {
  user: AuthUser;
  onBack: () => void;
  onOpenVehicle: (vehicleId: number) => void;
  onOpenUserPanel: () => void;
  onRefreshSession: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function EcuCatalogView({
  user,
  onBack,
  onOpenVehicle,
  onOpenUserPanel,
  onRefreshSession,
  onToast,
}: EcuCatalogViewProps) {
  const [items, setItems] = useState<CatalogEcuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'available' | 'pending' | 'approved'>('ALL');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [noteForId, setNoteForId] = useState<number | null>(null);
  const [requestNote, setRequestNote] = useState('');

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listCatalogEcus();
      setItems(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error al cargar catálogo de ECUs');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const { permissions } = user;
  const committedCount = permissions.ecus_used + permissions.pending_ecu_requests;
  const quotaReached = permissions.max_ecus !== null && committedCount >= permissions.max_ecus;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((v) => {
      if (statusFilter === 'approved' && v.access_status !== 'approved') return false;
      if (statusFilter === 'pending' && v.access_status !== 'pending') return false;
      if (statusFilter === 'available' && (v.access_status === 'approved' || v.access_status === 'pending')) {
        return false;
      }
      if (!q) return true;
      const hay = `${v.make} ${v.model} ${v.year} ${v.engine} ${v.ecu_code}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, query, statusFilter]);

  const handleRequest = async (vehicle: CatalogEcuItem, note = '') => {
    setBusyId(vehicle.id);
    try {
      await api.requestCatalogEcu(vehicle.id, note);
      setNoteForId(null);
      setRequestNote('');
      onToast(
        `Solicitud enviada para ${vehicle.make} ${vehicle.model} ${vehicle.year}. El administrador la revisará pronto.`
      );
      await Promise.all([loadCatalog(), onRefreshSession()]);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo enviar la solicitud');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (vehicle: CatalogEcuItem) => {
    setBusyId(vehicle.id);
    try {
      await api.cancelCatalogEcuRequest(vehicle.id);
      onToast(`Solicitud cancelada para ${vehicle.make} ${vehicle.model} ${vehicle.year}`);
      await Promise.all([loadCatalog(), onRefreshSession()]);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error al cancelar solicitud');
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let available = 0;
    for (const i of items) {
      if (i.access_status === 'approved') approved++;
      else if (i.access_status === 'pending') pending++;
      else available++;
    }
    return { all: items.length, approved, pending, available };
  }, [items]);

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-slate-50 min-h-screen">
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Mis ECUs
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900">
                Catálogo Global — Solicitar ECUs
              </h2>
            </div>
            <p className="text-[11px] text-slate-500">
              Solicita acceso a las ECUs disponibles. Una vez aprobadas por el administrador, aparecerán en tu listado.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenUserPanel}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Ajustar Plan / ECUs
        </button>
      </header>

      <div className="p-6 space-y-5 max-w-6xl w-full mx-auto">
        {/* Quota Summary Strip */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Plan Actual
              </div>
              <div className="font-bold text-slate-900 mt-0.5">
                {user.plan?.name || 'Sin plan'}{' '}
                <span className="font-mono-tech text-emerald-700">
                  (${permissions.monthly_price_usd}/mes)
                </span>
              </div>
            </div>

            <div className="h-8 w-px bg-slate-200 hidden sm:block" />

            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                ECUs Aprobadas
              </div>
              <div className="font-mono-tech font-bold text-slate-900 mt-0.5">
                {permissions.ecus_used} / {permissions.max_ecus === null ? '∞' : permissions.max_ecus}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Solicitudes Pendientes
              </div>
              <div className="font-mono-tech font-bold text-amber-700 mt-0.5">
                {permissions.pending_ecu_requests}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Cupos Libres
              </div>
              <div className="font-mono-tech font-bold text-emerald-700 mt-0.5">
                {permissions.max_ecus === null
                  ? 'Ilimitados'
                  : Math.max(0, permissions.max_ecus - committedCount)}
              </div>
            </div>
          </div>

          {quotaReached && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 rounded-xl text-xs">
              <span>Has usado todos tus cupos contratados.</span>
              <button
                type="button"
                onClick={onOpenUserPanel}
                className="font-bold underline cursor-pointer"
              >
                Ampliar ECUs
              </button>
            </div>
          )}
        </div>

        {/* Search & Status Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar marca, modelo, año, motor o código ECU..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ['ALL', `Todas (${counts.all})`],
                ['available', `Disponibles (${counts.available})`],
                ['pending', `Pendientes (${counts.pending})`],
                ['approved', `Aprobadas (${counts.approved})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  statusFilter === k
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Catalog Grid */}
        {loading ? (
          <div className="text-center py-16 text-xs text-slate-500">Cargando catálogo global...</div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <Cpu className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700">No se encontraron ECUs en el catálogo</p>
            <p className="text-xs text-slate-500 mt-1">
              Prueba con otro filtro o consulta con el administrador para publicar nuevas ECUs.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((v) => {
              const sm = VALIDATION_STATUS_META[v.validation_status] ?? VALIDATION_STATUS_META.en_progreso;
              const isBusy = busyId === v.id;
              const showingNote = noteForId === v.id;

              return (
                <div
                  key={v.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3 hover:border-slate-300 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {v.make} {v.model} {v.year}
                        </h3>
                        {v.engine && <p className="text-xs text-slate-500 mt-0.5">{v.engine}</p>}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${sm.bg} ${sm.text}`}
                      >
                        {sm.label}
                      </span>
                    </div>

                    {v.ecu_code && (
                      <div className="mt-2 inline-block font-mono-tech text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                        {v.ecu_code}
                      </div>
                    )}

                    <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-500">
                      <span>{v.ecu_connector_count} conector(es) ECU</span>
                      <span>·</span>
                      <span>{v.configured_pins_count} pines documentados</span>
                    </div>

                    {/* Access Status Messages */}
                    {v.access_status === 'approved' && (
                      <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-2.5 py-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Aprobada en tu suscripción
                      </div>
                    )}

                    {v.access_status === 'pending' && (
                      <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        Pendiente de aprobación del administrador
                      </div>
                    )}

                    {(v.access_status === 'rejected' || v.access_status === 'revoked') && (
                      <div className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5 space-y-0.5">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                          {v.access_status === 'rejected' ? 'Solicitud rechazada' : 'Acceso revocado'}
                        </div>
                        {v.admin_notes && (
                          <div className="text-[11px] text-red-600">{v.admin_notes}</div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Action Footer */}
                  <div className="pt-2 border-t border-slate-100">
                    {v.access_status === 'approved' ? (
                      <button
                        type="button"
                        onClick={() => onOpenVehicle(v.id)}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Abrir Pinout
                      </button>
                    ) : v.access_status === 'pending' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCancel(v)}
                        className="w-full py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? 'Cancelando...' : 'Cancelar solicitud'}
                      </button>
                    ) : user.role !== 'subscriber' ? (
                      <div className="text-[11px] text-slate-400 text-center py-1">
                        Solo el suscriptor titular puede solicitar nuevas ECUs.
                      </div>
                    ) : showingNote ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={requestNote}
                          onChange={(e) => setRequestNote(e.target.value)}
                          placeholder="Nota opcional para el administrador..."
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRequest(v, requestNote)}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" />
                            {isBusy ? 'Enviando...' : 'Confirmar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNoteForId(null);
                              setRequestNote('');
                            }}
                            className="py-1.5 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy || quotaReached}
                        onClick={() => {
                          setNoteForId(v.id);
                          setRequestNote('');
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {quotaReached
                          ? 'Cupo de ECUs lleno'
                          : v.access_status === 'rejected' || v.access_status === 'revoked'
                            ? 'Solicitar nuevamente'
                            : 'Solicitar ECU'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
