import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Cable, FileText, Lock, Palette, Printer, X } from 'lucide-react';
import {
  getPinTypeMeta,
  parseWireColorSwatches,
  type PinTypeMeta,
} from '../constants/pinTypes';
import type { VehicleDetail, WireColorDefinition } from '../types';

interface BasicReportModalProps {
  open: boolean;
  vehicle: VehicleDetail;
  pinTypeMap: Map<string, PinTypeMeta>;
  wireColorMap: Map<string, WireColorDefinition>;
  canPrint: boolean;
  printColors: boolean;
  printConnectors: boolean;
  planName?: string;
  onUpgradeClick: () => void;
  onClose: () => void;
}

export function BasicReportModal({
  open,
  vehicle,
  pinTypeMap,
  wireColorMap,
  canPrint,
  printColors,
  printConnectors,
  planName,
  onUpgradeClick,
  onClose,
}: BasicReportModalProps) {
  const rowsByConnector = useMemo(() => {
    return vehicle.ecu_connectors.map((conn) => {
      const configuredPins = conn.pins
        .filter((p) => p.pin_type !== 'unused' || p.function_label.trim() !== '')
        .sort((a, b) => a.row_index - b.row_index || a.col_index - b.col_index);
      return { connector: conn, pins: configuredPins };
    });
  }, [vehicle.ecu_connectors]);

  const ecuPinLookup = useMemo(() => {
    const map = new Map<number, { connectorCode: string; pinLabel: string }>();
    for (const c of vehicle.ecu_connectors) {
      for (const p of c.pins) {
        map.set(p.id, { connectorCode: c.code, pinLabel: p.pin_label });
      }
    }
    return map;
  }, [vehicle.ecu_connectors]);

  if (!open) return null;

  const monochrome = !printColors;

  const handlePrint = () => {
    document.body.classList.add('printing-report');
    const cleanup = () => {
      document.body.classList.remove('printing-report');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
  };

  return createPortal(
    <div
      className={`report-print-root fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 ${
        !canPrint ? 'print-tier-none' : monochrome ? 'print-tier-bw' : 'print-tier-color'
      }`}
    >
      <div className="report-print-card bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {monochrome ? 'Reporte Básico (Blanco y Negro)' : 'Reporte Técnico a Colores'} —{' '}
                {vehicle.make} {vehicle.model} {vehicle.year}
              </h3>
              <p className="text-[11px] text-slate-500">
                {vehicle.engine ? `${vehicle.engine} · ` : ''}
                {vehicle.ecu_code || 'Sin código ECU'}
                {planName ? ` · ${planName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            {canPrint ? (
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                {monochrome ? 'Imprimir en Blanco y Negro' : 'Imprimir Reporte a Colores'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-500">
                <Lock className="w-3 h-3" />
                Impresión bloqueada en tu nivel
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tier Print Notice */}
        {monochrome && (
          <div className="px-5 py-2.5 bg-slate-100 border-b border-slate-200 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <span className="inline-flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-slate-500" />
              Tu nivel actual imprime reportes en <strong>Blanco y Negro (sin colores ni conectores)</strong>.
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onUpgradeClick();
              }}
              className="font-bold text-slate-900 underline cursor-pointer"
            >
              Mejorar a Plan Profesional ($100) o Ilimitado
            </button>
          </div>
        )}

        {/* Body */}
        <div className="report-print-scroll flex-1 overflow-y-auto p-5 space-y-6 select-text">
          {rowsByConnector.map(({ connector, pins }) => (
            <div
              key={connector.id}
              className="border border-slate-200 rounded-xl overflow-hidden break-inside-avoid-page"
            >
              <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                <div className="text-xs font-bold text-slate-900">
                  {connector.name}{' '}
                  <span className="font-mono-tech font-semibold text-slate-600 ml-1">
                    ({connector.code} · {connector.rows}×{connector.cols})
                  </span>
                </div>
                <span className="text-[11px] font-mono-tech text-slate-600">
                  {pins.length} pines documentados
                </span>
              </div>

              {pins.length === 0 ? (
                <div className="p-4 text-xs text-slate-400 text-center">
                  Sin pines documentados en este conector.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2 w-16">Pin</th>
                        <th className="px-3 py-2 w-28">Tipo</th>
                        <th className="px-3 py-2">Función</th>
                        <th className="px-3 py-2 w-32">Cable</th>
                        <th className="px-3 py-2 w-28">Voltaje</th>
                        <th className="px-3 py-2 w-24">Circuito</th>
                        <th className="px-3 py-2">Notas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pins.map((p) => {
                        const meta = getPinTypeMeta(p.pin_type, pinTypeMap);
                        const wire = !monochrome
                          ? parseWireColorSwatches(p.wire_color, wireColorMap)
                          : null;
                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-mono-tech font-bold text-slate-900">
                              {p.pin_label}
                            </td>
                            <td className="px-3 py-2">
                              {monochrome ? (
                                <span className="inline-block px-1.5 py-0.5 rounded border border-slate-300 bg-white text-slate-900 text-[10px] font-semibold">
                                  {meta.shortLabel}
                                </span>
                              ) : (
                                <span
                                  className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold border"
                                  style={{
                                    backgroundColor: meta.bgHex,
                                    borderColor: meta.borderHex,
                                    color: meta.textHex,
                                  }}
                                >
                                  {meta.shortLabel}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {p.function_label || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono-tech text-slate-700">
                              <span className="inline-flex items-center gap-1.5">
                                {wire && (
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                                    style={{
                                      background: wire.stripe
                                        ? `linear-gradient(135deg, ${wire.primary} 50%, ${wire.stripe} 50%)`
                                        : wire.primary,
                                    }}
                                  />
                                )}
                                {p.wire_color || '—'}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono-tech text-slate-600">
                              {p.voltage_note || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono-tech text-slate-600">
                              {p.circuit_code || '—'}
                            </td>
                            <td className="px-3 py-2 text-slate-500">{p.notes || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}

          {/* External Component Connectors Section (Plan Profesional $100 / Plan Ilimitado / Admin) */}
          {printConnectors && vehicle.component_connectors.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                <Cable className="w-4 h-4" />
                Conectores Externos ({vehicle.component_connectors.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {vehicle.component_connectors.map((comp) => (
                  <div
                    key={comp.id}
                    className="border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <div
                      className="px-3.5 py-2 border-b border-slate-200 flex items-center justify-between"
                      style={{
                        backgroundColor: `${comp.accent_color}14`,
                        borderLeft: `4px solid ${comp.accent_color}`,
                      }}
                    >
                      <div className="text-xs font-bold text-slate-900">
                        {comp.code} — {comp.name}
                      </div>
                      <span className="text-[10px] font-mono-tech text-slate-600">
                        {comp.pins.length} pines
                      </span>
                    </div>
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 border-b border-slate-100 text-[10px] text-slate-500 uppercase">
                        <tr>
                          <th className="px-3 py-1.5">Cav.</th>
                          <th className="px-3 py-1.5">Pin ECU</th>
                          <th className="px-3 py-1.5">Función</th>
                          <th className="px-3 py-1.5">Cable</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {comp.pins.map((cp) => {
                          const linked = cp.ecu_pin_id ? ecuPinLookup.get(cp.ecu_pin_id) : null;
                          const wire = parseWireColorSwatches(cp.wire_color, wireColorMap);
                          return (
                            <tr key={cp.id}>
                              <td className="px-3 py-1.5 font-mono-tech font-bold">
                                {cp.pin_label}
                              </td>
                              <td className="px-3 py-1.5 font-mono-tech font-semibold text-slate-800">
                                {linked ? `${linked.connectorCode}-${linked.pinLabel}` : '—'}
                              </td>
                              <td className="px-3 py-1.5 text-slate-700">
                                {cp.function_label || '—'}
                              </td>
                              <td className="px-3 py-1.5 font-mono-tech text-slate-600">
                                <span className="inline-flex items-center gap-1">
                                  {wire && (
                                    <span
                                      className="w-2 h-2 rounded-full border border-black/25 shrink-0"
                                      style={{
                                        background: wire.stripe
                                          ? `linear-gradient(135deg, ${wire.primary} 50%, ${wire.stripe} 50%)`
                                          : wire.primary,
                                      }}
                                    />
                                  )}
                                  {cp.wire_color || '—'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
