import { ExternalLink, FolderTree, CircuitBoard, Search, X } from 'lucide-react';
import {
  getPinTypeMeta,
  parseWireColorSwatches,
  type PinTypeMeta,
} from '../constants/pinTypes';
import type {
  ActiveGroupHighlight,
  EcuConnector,
  EcuPin,
  WireColorDefinition,
} from '../types';

interface GroupPinsSummaryCardProps {
  highlight: ActiveGroupHighlight;
  ecuConnectors: EcuConnector[];
  pinTypeMap: Map<string, PinTypeMeta>;
  wireColorMap: Map<string, WireColorDefinition>;
  onSelectPin: (pin: EcuPin) => void;
  onClose: () => void;
}

export function GroupPinsSummaryCard({
  highlight,
  ecuConnectors,
  pinTypeMap,
  wireColorMap,
  onSelectPin,
  onClose,
}: GroupPinsSummaryCardProps) {
  const matchedRows: Array<{ connector: EcuConnector; pin: EcuPin }> = [];
  for (const conn of ecuConnectors) {
    for (const pin of conn.pins) {
      if (highlight.pinBadges.has(pin.id)) {
        matchedRows.push({ connector: conn, pin });
      }
    }
  }

  const Icon =
    highlight.mode === 'category'
      ? FolderTree
      : highlight.mode === 'circuit'
        ? CircuitBoard
        : Search;

  return (
    <div
      className="bg-white rounded-2xl border-2 shadow-sm overflow-hidden"
      style={{ borderColor: highlight.accentColor }}
    >
      <div
        className="px-4 py-3 flex items-center justify-between gap-3 border-b"
        style={{
          backgroundColor: `${highlight.accentColor}12`,
          borderColor: `${highlight.accentColor}30`,
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg text-white flex items-center justify-center shadow-xs"
            style={{ backgroundColor: highlight.accentColor }}
          >
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">{highlight.title}</h3>
              <span
                className="font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded-full text-white"
                style={{ backgroundColor: highlight.accentColor }}
              >
                {matchedRows.length} pin(es) alumbrados
              </span>
            </div>
            {highlight.subtitle && (
              <p className="text-[11px] text-slate-600 mt-0.5">{highlight.subtitle}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Quitar filtro"
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {matchedRows.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500">
          No se encontraron pines que coincidan con este criterio.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-3.5 py-2 font-semibold">Pin ECU</th>
                <th className="px-3.5 py-2 font-semibold">Categoría / Subcategoría</th>
                <th className="px-3.5 py-2 font-semibold">Circuito</th>
                <th className="px-3.5 py-2 font-semibold">Tipo / Color</th>
                <th className="px-3.5 py-2 font-semibold">Voltaje</th>
                <th className="px-3.5 py-2 font-semibold">Cable</th>
                <th className="px-3.5 py-2 font-semibold">Función / Leyenda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matchedRows.map(({ connector, pin }) => {
                const meta = getPinTypeMeta(pin.pin_type, pinTypeMap);
                const wire = parseWireColorSwatches(pin.wire_color, wireColorMap);
                return (
                  <tr
                    key={pin.id}
                    onClick={() => onSelectPin(pin)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-3.5 py-2">
                      <span className="inline-flex items-center gap-1 font-mono-tech font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                        {connector.code} · Pin {pin.pin_label}
                        <ExternalLink className="w-2.5 h-2.5 text-slate-400" />
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-slate-700">
                      {pin.category ? (
                        <span>
                          <span className="font-semibold">{pin.category}</span>
                          {pin.subcategory && (
                            <span className="text-slate-500"> / {pin.subcategory}</span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2 font-mono-tech text-slate-600">
                      {pin.circuit_code || '—'}
                    </td>
                    <td className="px-3.5 py-2">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: meta.solidHex }}
                        />
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 font-mono-tech text-slate-600">
                      {pin.voltage_note || '—'}
                    </td>
                    <td className="px-3.5 py-2">
                      {pin.wire_color ? (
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
                          {pin.wire_color}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2 text-slate-800 font-medium">
                      {pin.function_label || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
