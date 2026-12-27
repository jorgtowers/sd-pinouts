import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  CircleDashed,
  Columns2,
  Pencil,
  Trash2,
  X,
  Cable,
  ExternalLink,
} from 'lucide-react';
import {
  getPinTypeMeta,
  parseWireColorSwatches,
  type PinTypeMeta,
} from '../constants/pinTypes';
import type {
  ComponentConnector,
  EcuConnector,
  EcuPin,
  WireColorDefinition,
} from '../types';
import { buildGridMatrix } from '../utils/pinGrid';

interface ComponentConnectorCardProps {
  component: ComponentConnector;
  ecuConnectors: EcuConnector[];
  pinTypeMap: Map<string, PinTypeMeta>;
  wireColorMap: Map<string, WireColorDefinition>;
  canEdit: boolean;
  onToggleValidated?: (component: ComponentConnector) => void;
  onClose: () => void;
  onEdit: (component: ComponentConnector) => void;
  onDelete: (component: ComponentConnector) => void;
  onSelectEcuPin: (pin: EcuPin) => void;
}

export function ComponentConnectorCard({
  component,
  ecuConnectors,
  pinTypeMap,
  wireColorMap,
  canEdit,
  onToggleValidated,
  onClose,
  onEdit,
  onDelete,
  onSelectEcuPin,
}: ComponentConnectorCardProps) {
  const [viewMode, setViewMode] = useState<'both' | 'normal' | 'mirror'>('both');

  const ecuPinMap = useMemo(() => {
    const map = new Map<number, { connector: EcuConnector; pin: EcuPin }>();
    for (const conn of ecuConnectors) {
      for (const pin of conn.pins) {
        map.set(pin.id, { connector: conn, pin });
      }
    }
    return map;
  }, [ecuConnectors]);

  const renderConnectorMatrix = (isMirror: boolean, heading: string) => {
    const matrix = buildGridMatrix(component.rows, component.cols, component.pins, isMirror);
    return (
      <div className="flex-1 min-w-[220px] rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            {heading}
          </span>
          <span
            className={`font-mono-tech text-[10px] font-semibold px-2 py-0.5 rounded-md ${
              isMirror
                ? 'bg-violet-100 text-violet-800'
                : 'bg-slate-200/80 text-slate-700'
            }`}
          >
            {isMirror ? '⇄ Espejo (Arnés)' : '→ Normal (Componente)'}
          </span>
        </div>

        <div className="flex justify-center overflow-x-auto py-1">
          <div className="inline-flex flex-col gap-1.5 p-2.5 rounded-xl bg-white border-2 border-slate-300 shadow-2xs">
            {matrix.map((row, rIdx) => (
              <div key={rIdx} className="flex gap-1.5">
                {row.map((cp, cIdx) => {
                  if (!cp) return <div key={cIdx} className="w-16 h-14" />;
                  const linked = cp.ecu_pin_id ? ecuPinMap.get(cp.ecu_pin_id) : undefined;
                  const pinType = linked?.pin.pin_type ?? cp.pin_type;
                  const meta = getPinTypeMeta(pinType, pinTypeMap);
                  const wire = parseWireColorSwatches(
                    cp.wire_color || linked?.pin.wire_color || '',
                    wireColorMap
                  );

                  return (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => {
                        if (linked) onSelectEcuPin(linked.pin);
                      }}
                      title={
                        linked
                          ? `Pin ${cp.pin_label} → ECU ${linked.connector.code} Pin ${linked.pin.pin_label} (clic para inspeccionar en ECU)`
                          : `Pin ${cp.pin_label} (${cp.function_label || meta.label})`
                      }
                      style={{
                        backgroundColor: meta.bgHex,
                        borderColor: meta.borderHex,
                        color: meta.textHex,
                      }}
                      className={`w-16 h-14 rounded-lg border-2 flex flex-col items-center justify-center relative px-1 transition-transform ${
                        linked ? 'hover:scale-105 cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <span className="font-mono-tech text-sm font-bold leading-none">
                        {cp.pin_label}
                      </span>
                      <span className="font-mono-tech text-[9.5px] font-semibold mt-1 truncate max-w-full opacity-90">
                        {linked ? `${linked.connector.code}-${linked.pin.pin_label}` : meta.shortLabel}
                      </span>
                      {wire && (
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/25 absolute -top-1 -right-1"
                          style={{
                            background: wire.stripe
                              ? `linear-gradient(135deg, ${wire.primary} 50%, ${wire.stripe} 50%)`
                              : wire.primary,
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="bg-white rounded-2xl border-2 shadow-sm overflow-hidden"
      style={{ borderColor: component.accent_color }}
    >
      <div
        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b"
        style={{
          backgroundColor: `${component.accent_color}12`,
          borderColor: `${component.accent_color}30`,
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg text-white flex items-center justify-center font-mono-tech text-xs font-bold shadow-xs"
            style={{ backgroundColor: component.accent_color }}
          >
            <Cable className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span
                className="font-mono-tech text-xs font-bold px-2 py-0.5 rounded-md text-white"
                style={{ backgroundColor: component.accent_color }}
              >
                {component.code}
              </span>
              <h3 className="text-sm font-bold text-slate-900">{component.name}</h3>
              <span className="font-mono-tech text-[11px] text-slate-500">
                ({component.rows}×{component.cols} · {component.numbering_type === 'alpha' ? 'Letras' : 'Números'})
              </span>
              {canEdit && onToggleValidated ? (
                <button
                  type="button"
                  onClick={() => onToggleValidated(component)}
                  title={
                    component.validated
                      ? 'Conector validado (clic para cambiar a sin validar)'
                      : 'Sin validar (clic para marcar como validado)'
                  }
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                    component.validated
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-white border-slate-300 text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {component.validated ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <CircleDashed className="w-3 h-3 text-slate-400" />
                  )}
                  {component.validated ? 'Validado' : 'Sin validar'}
                </button>
              ) : (
                component.validated && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-700">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Validado
                  </span>
                )
              )}
            </div>
            {component.notes && (
              <p className="text-[11px] text-slate-600 mt-0.5">{component.notes}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('both')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium cursor-pointer ${
                viewMode === 'both' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Columns2 className="w-3 h-3" />
              Ambas
            </button>
            <button
              type="button"
              onClick={() => setViewMode('normal')}
              className={`px-2 py-1 rounded-md font-medium cursor-pointer ${
                viewMode === 'normal' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Normal
            </button>
            <button
              type="button"
              onClick={() => setViewMode('mirror')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium cursor-pointer ${
                viewMode === 'mirror' ? 'bg-violet-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ArrowLeftRight className="w-3 h-3" />
              Espejo
            </button>
          </div>

          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => onEdit(component)}
                title="Editar conector y mapeo de pines"
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(component)}
                title="Eliminar conector"
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Quitar selección de conector"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        <div className="flex flex-wrap gap-3">
          {(viewMode === 'both' || viewMode === 'normal') &&
            renderConnectorMatrix(false, `Conector ${component.code} · Vista Directa`)}
          {(viewMode === 'both' || viewMode === 'mirror') &&
            renderConnectorMatrix(true, `Conector ${component.code} · Versión Espejo`)}
        </div>

        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-3 py-2 font-semibold">Pin {component.code}</th>
                  <th className="px-3 py-2 font-semibold">Pin ECU</th>
                  <th className="px-3 py-2 font-semibold">Tipo Eléctrico</th>
                  <th className="px-3 py-2 font-semibold">Circuito</th>
                  <th className="px-3 py-2 font-semibold">Voltaje</th>
                  <th className="px-3 py-2 font-semibold">Cable</th>
                  <th className="px-3 py-2 font-semibold">Función / Leyenda</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {component.pins.map((cp) => {
                  const linked = cp.ecu_pin_id ? ecuPinMap.get(cp.ecu_pin_id) : undefined;
                  const pinType = linked?.pin.pin_type ?? cp.pin_type;
                  const meta = getPinTypeMeta(pinType, pinTypeMap);
                  const wireColor = cp.wire_color || linked?.pin.wire_color || '';
                  const wire = parseWireColorSwatches(wireColor, wireColorMap);

                  return (
                    <tr
                      key={cp.id}
                      onClick={() => linked && onSelectEcuPin(linked.pin)}
                      className={linked ? 'hover:bg-slate-50 cursor-pointer' : ''}
                    >
                      <td className="px-3 py-2 font-mono-tech font-bold text-slate-900">
                        {component.code}-{cp.pin_label}
                      </td>
                      <td className="px-3 py-2">
                        {linked ? (
                          <span className="inline-flex items-center gap-1 font-mono-tech font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                            {linked.connector.code} · Pin {linked.pin.pin_label}
                            <ExternalLink className="w-2.5 h-2.5" />
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Externo / Fusible / Masa</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: meta.solidHex }}
                          />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono-tech text-slate-600">
                        {linked?.pin.circuit_code || '—'}
                      </td>
                      <td className="px-3 py-2 font-mono-tech text-slate-600">
                        {cp.voltage_note || linked?.pin.voltage_note || '—'}
                      </td>
                      <td className="px-3 py-2">
                        {wireColor ? (
                          <span className="inline-flex items-center gap-1.5 font-mono-tech text-slate-700">
                            {wire && (
                              <span
                                className="w-3 h-3 rounded-full border border-black/20"
                                style={{
                                  background: wire.stripe
                                    ? `linear-gradient(135deg, ${wire.primary} 50%, ${wire.stripe} 50%)`
                                    : wire.primary,
                                }}
                              />
                            )}
                            {wireColor}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {cp.function_label || linked?.pin.function_label || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
