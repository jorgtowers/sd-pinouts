import { Paintbrush, Palette, X } from 'lucide-react';
import type { PinTypeMeta } from '../constants/pinTypes';
import type { PinTypeKey } from '../types';

interface LegendBarProps {
  pinTypes: PinTypeMeta[];
  activeTypeFilter: PinTypeKey | null;
  onToggleTypeFilter: (key: PinTypeKey | null) => void;
  brushType: PinTypeKey | null;
  onSetBrushType: (key: PinTypeKey | null) => void;
  onManageColors: () => void;
  canEdit: boolean;
  canManageColors: boolean;
  monochrome?: boolean;
}

export function LegendBar({
  pinTypes,
  activeTypeFilter,
  onToggleTypeFilter,
  brushType,
  onSetBrushType,
  onManageColors,
  canEdit,
  canManageColors,
  monochrome = false,
}: LegendBarProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
          {monochrome ? 'Tipos (B/N):' : 'Colores:'}
        </span>
        {pinTypes.map((meta) => {
          const isFiltered = activeTypeFilter === meta.key;
          const isBrush = brushType === meta.key;

          return (
            <button
              key={meta.key}
              type="button"
              onClick={() => {
                if (brushType !== null) {
                  onSetBrushType(isBrush ? null : meta.key);
                } else {
                  onToggleTypeFilter(isFiltered ? null : meta.key);
                }
              }}
              title={
                brushType !== null
                  ? `Pincel rápido: pintar pines como ${meta.label}`
                  : `Clic para resaltar solo pines: ${meta.label}`
              }
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium border transition-all cursor-pointer ${
                isBrush
                  ? 'ring-2 ring-slate-900 border-slate-900 bg-slate-900 text-white'
                  : isFiltered
                    ? 'ring-2 ring-slate-400 border-slate-400 bg-slate-100 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {!monochrome && (
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/15"
                  style={{ backgroundColor: meta.solidHex }}
                />
              )}
              <span>{meta.label}</span>
            </button>
          );
        })}

        {canManageColors && (
          <button
            type="button"
            onClick={onManageColors}
            title="Agregar, editar o eliminar colores y tipos eléctricos personalizados"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border border-dashed border-slate-300 text-slate-600 hover:border-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Palette className="w-3 h-3" />
            + Colores
          </button>
        )}
      </div>

      {/* Quick Paint Mode Toggle */}
      <div className="flex items-center gap-1.5">
        {activeTypeFilter && (
          <button
            type="button"
            onClick={() => onToggleTypeFilter(null)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
          >
            <X className="w-3 h-3" />
            Quitar filtro
          </button>
        )}
        {canEdit && (
          <button
            type="button"
            onClick={() => onSetBrushType(brushType ? null : pinTypes[0]?.key ?? 'power_12v')}
            title="Modo pincel rápido: clic en las celdas de la ECU para asignar color/tipo eléctrico instantáneamente"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
              brushType
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" />
            {brushType ? 'Pincel activo (salir)' : 'Pintar rápido'}
          </button>
        )}
      </div>
    </div>
  );
}
