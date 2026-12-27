import { useMemo } from 'react';
import { FileText, Lock, Printer, X } from 'lucide-react';
import { getPinTypeMeta, type PinTypeMeta } from '../constants/pinTypes';
import type { VehicleDetail } from '../types';

interface BasicReportModalProps {
  open: boolean;
  vehicle: VehicleDetail;
  pinTypeMap: Map<string, PinTypeMeta>;
  canPrint: boolean;
  monochrome: boolean;
  onClose: () => void;
}

export function BasicReportModal({
  open,
  vehicle,
  pinTypeMap,
  canPrint,
  monochrome,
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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Reporte Básico de Pinout — {vehicle.make} {vehicle.model} {vehicle.year}
              </h3>
              <p className="text-[11px] text-slate-500">
                {vehicle.engine ? `${vehicle.engine} · ` : ''}
                {vehicle.ecu_code || 'Sin código ECU'}
                {monochrome ? ' · Vista monocromática (Plan Inicial)' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canPrint ? (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer print:hidden"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir reporte
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-500">
                <Lock className="w-3 h-3" />
                Solo consulta en pantalla
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer print:hidden"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 select-text">
          {rowsByConnector.map(({ connector, pins }) => (
            <div key={connector.id} className="border border-slate-200 rounded-xl overflow-hidden">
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
                        <th className="px-3 py-2 w-28">Cable</th>
                        <th className="px-3 py-2 w-28">Voltaje</th>
                        <th className="px-3 py-2 w-24">Circuito</th>
                        <th className="px-3 py-2">Notas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pins.map((p) => {
                        const meta = getPinTypeMeta(p.pin_type, pinTypeMap);
                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-mono-tech font-bold text-slate-900">
                              {p.pin_label}
                            </td>
                            <td className="px-3 py-2">
                              {monochrome ? (
                                <span className="inline-block px-1.5 py-0.5 rounded border border-slate-300 bg-slate-100 text-slate-800 text-[10px] font-semibold">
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
                              {p.wire_color || '—'}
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
        </div>
      </div>
    </div>
  );
}
