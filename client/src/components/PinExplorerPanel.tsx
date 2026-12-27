import { useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  Cable,
  CheckCircle2,
  CircuitBoard,
  FolderTree,
  GripVertical,
  Paintbrush,
  Palette,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { PinTypeMeta } from '../constants/pinTypes';
import type { ComponentConnector, EcuConnector, PinTypeKey } from '../types';

export type ExplorerTab = 'connectors' | 'colors' | 'categories' | 'circuits';

interface PinExplorerPanelProps {
  activeTab: ExplorerTab;
  onChangeTab: (tab: ExplorerTab) => void;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  // Connectors mode
  componentConnectors: ComponentConnector[];
  activeComponentId: number | null;
  onSelectComponent: (id: number | null) => void;
  onAddComponent: () => void;
  onReorderComponents: (orderedIds: number[]) => void;
  onSortComponentsByCode: () => void;
  // Colors mode
  pinTypes?: PinTypeMeta[];
  activeTypeFilter?: PinTypeKey | null;
  onToggleTypeFilter?: (key: PinTypeKey | null) => void;
  brushType?: PinTypeKey | null;
  onSetBrushType?: (key: PinTypeKey | null) => void;
  onManageColors?: () => void;
  canManageColors?: boolean;
  // Categories mode
  ecuConnectors: EcuConnector[];
  selectedCategory: string | null;
  selectedSubcategory: string | null;
  onSelectCategory: (cat: string | null, sub?: string | null) => void;
  // Circuits mode
  selectedCircuit: string | null;
  onSelectCircuit: (circuit: string | null) => void;
  // Reset all highlights
  hasActiveHighlight: boolean;
  onClearAll: () => void;
  canEdit: boolean;
  canViewConnectors?: boolean;
  inDrawer?: boolean;
}

export function PinExplorerPanel({
  activeTab,
  onChangeTab,
  searchQuery,
  onChangeSearch,
  componentConnectors,
  activeComponentId,
  onSelectComponent,
  onAddComponent,
  onReorderComponents,
  onSortComponentsByCode,
  pinTypes = [],
  activeTypeFilter = null,
  onToggleTypeFilter,
  brushType = null,
  onSetBrushType,
  onManageColors,
  canManageColors = false,
  ecuConnectors,
  selectedCategory,
  selectedSubcategory,
  onSelectCategory,
  selectedCircuit,
  onSelectCircuit,
  hasActiveHighlight,
  onClearAll,
  canEdit,
  canViewConnectors = true,
  inDrawer = false,
}: PinExplorerPanelProps) {
  const [draggedCompId, setDraggedCompId] = useState<number | null>(null);
  const [dragOverCompId, setDragOverCompId] = useState<number | null>(null);

  // Aggregate categories & subcategories across all ECU connectors of this vehicle
  const categoryStats = useMemo(() => {
    const map = new Map<string, { count: number; subcategories: Map<string, number> }>();
    for (const conn of ecuConnectors) {
      for (const pin of conn.pins) {
        const cat = pin.category?.trim();
        if (!cat) continue;
        const entry = map.get(cat) ?? { count: 0, subcategories: new Map<string, number>() };
        entry.count += 1;
        const sub = pin.subcategory?.trim();
        if (sub) {
          entry.subcategories.set(sub, (entry.subcategories.get(sub) ?? 0) + 1);
        }
        map.set(cat, entry);
      }
    }
    return Array.from(map.entries())
      .map(([name, data]) => ({
        name,
        count: data.count,
        subcategories: Array.from(data.subcategories.entries())
          .map(([subName, subCount]) => ({ name: subName, count: subCount }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [ecuConnectors]);

  // Aggregate circuit codes across all ECU connectors
  const circuitStats = useMemo(() => {
    const map = new Map<string, { count: number; sampleFunc: string }>();
    for (const conn of ecuConnectors) {
      for (const pin of conn.pins) {
        const ckt = pin.circuit_code?.trim();
        if (!ckt) continue;
        const existing = map.get(ckt);
        if (!existing) {
          map.set(ckt, { count: 1, sampleFunc: pin.function_label || '' });
        } else {
          existing.count += 1;
        }
      }
    }
    return Array.from(map.entries())
      .map(([code, data]) => ({ code, count: data.count, sampleFunc: data.sampleFunc }))
      .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  }, [ecuConnectors]);

  const activeCategoryEntry = useMemo(
    () => categoryStats.find((c) => c.name === selectedCategory) ?? null,
    [categoryStats, selectedCategory]
  );

  return (
    <section
      className={
        inDrawer
          ? 'space-y-3'
          : 'bg-white border border-slate-200 rounded-2xl p-4 space-y-3'
      }
    >
      {/* Top Row: Mode Tabs + Instant Search + Clear */}
      <div className={inDrawer ? 'space-y-2.5' : 'flex flex-wrap items-center justify-between gap-3'}>
        <div className={`inline-flex rounded-xl bg-slate-100 p-1 gap-1 ${inDrawer ? 'w-full grid grid-cols-2' : ''}`}>
          {canViewConnectors && (
            <button
              type="button"
              onClick={() => onChangeTab('connectors')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'connectors'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Cable className="w-3.5 h-3.5" />
              Conectores
              <span className="font-mono-tech text-[10px] px-1.5 py-0.2 rounded bg-slate-200/70 text-slate-700">
                {componentConnectors.length}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onChangeTab('colors')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'colors'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            Colores
            <span className="font-mono-tech text-[10px] px-1.5 py-0.2 rounded bg-slate-200/70 text-slate-700">
              {pinTypes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('categories')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'categories'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderTree className="w-3.5 h-3.5" />
            Categorías
            <span className="font-mono-tech text-[10px] px-1.5 py-0.2 rounded bg-slate-200/70 text-slate-700">
              {categoryStats.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('circuits')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'circuits'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CircuitBoard className="w-3.5 h-3.5" />
            Circuitos
            <span className="font-mono-tech text-[10px] px-1.5 py-0.2 rounded bg-slate-200/70 text-slate-700">
              {circuitStats.length}
            </span>
          </button>
        </div>

        {/* Instant Smart Search across categories, subcategories, circuits, functions, wires */}
        <div className={`flex items-center gap-2 ${inDrawer ? 'w-full' : 'flex-1 max-w-md min-w-[220px]'}`}>
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Buscar pin, ej: inyeccion, CKT 451, CKP, masa..."
              className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {activeTab === 'connectors' && canEdit && (
            <div className="flex items-center gap-1.5 shrink-0">
              {componentConnectors.length > 1 && (
                <button
                  type="button"
                  onClick={onSortComponentsByCode}
                  title="Ordenar conectores de sensores por código (A → Z)"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-medium hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowDownAZ className="w-3.5 h-3.5" />
                  A-Z
                </button>
              )}
              <button
                type="button"
                onClick={onAddComponent}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Conector
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tab Content: Connectors */}
      {activeTab === 'connectors' && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClearAll}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              !hasActiveHighlight
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Ver ECU completa
          </button>

          {componentConnectors.map((comp) => {
            const isActive = activeComponentId === comp.id && !searchQuery;
            const linkedCount = comp.pins.filter((p) => p.ecu_pin_id !== null).length;
            const isDraggable = canEdit && componentConnectors.length > 1;
            const isDragOver = dragOverCompId === comp.id && draggedCompId !== comp.id;

            return (
              <button
                key={comp.id}
                type="button"
                draggable={isDraggable}
                onDragStart={() => {
                  if (!isDraggable) return;
                  setDraggedCompId(comp.id);
                }}
                onDragOver={(e) => {
                  if (!isDraggable || draggedCompId === null) return;
                  e.preventDefault();
                  setDragOverCompId(comp.id);
                }}
                onDragLeave={() => {
                  if (dragOverCompId === comp.id) setDragOverCompId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!isDraggable || draggedCompId === null || draggedCompId === comp.id) {
                    setDraggedCompId(null);
                    setDragOverCompId(null);
                    return;
                  }
                  const ids = componentConnectors.map((c) => c.id);
                  const fromIdx = ids.indexOf(draggedCompId);
                  const toIdx = ids.indexOf(comp.id);
                  if (fromIdx !== -1 && toIdx !== -1) {
                    ids.splice(fromIdx, 1);
                    ids.splice(toIdx, 0, draggedCompId);
                    onReorderComponents(ids);
                  }
                  setDraggedCompId(null);
                  setDragOverCompId(null);
                }}
                onDragEnd={() => {
                  setDraggedCompId(null);
                  setDragOverCompId(null);
                }}
                title={
                  isDraggable
                    ? `${comp.code} — ${comp.name} (arrastra para cambiar el orden)`
                    : `${comp.code} — ${comp.name}`
                }
                onClick={() => onSelectComponent(isActive ? null : comp.id)}
                style={
                  isActive
                    ? { backgroundColor: comp.accent_color, borderColor: comp.accent_color }
                    : undefined
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  isActive
                    ? 'text-white shadow-sm scale-[1.02]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                } ${isDragOver ? 'ring-2 ring-sky-500 ring-offset-1' : ''} ${
                  draggedCompId === comp.id ? 'opacity-50' : ''
                }`}
              >
                {isDraggable && (
                  <GripVertical
                    className={`w-3 h-3 -ml-1 shrink-0 cursor-grab ${
                      isActive ? 'text-white/70' : 'text-slate-300'
                    }`}
                  />
                )}
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: isActive ? '#FFFFFF' : comp.accent_color }}
                />
                <span className="font-mono-tech">{comp.code}</span>
                <span className={`font-normal ${isActive ? 'text-white/90' : 'text-slate-500'}`}>
                  {comp.name.replace(new RegExp(`^Sensor\\s+${comp.code}\\s*`, 'i'), '')}
                </span>
                <span
                  className={`font-mono-tech text-[10px] px-1.5 py-0.5 rounded-md ${
                    isActive ? 'bg-black/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {linkedCount}p
                </span>
                {comp.validated && (
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-white' : 'text-emerald-600'
                    }`}
                  />
                )}
              </button>
            );
          })}

          {componentConnectors.length === 0 && (
            <span className="text-xs text-slate-400 italic">
              Aún no hay conectores externos. Agrega CKP, CMP, TPS, OBD2, etc.
            </span>
          )}
        </div>
      )}

      {/* Tab Content: Colors (Legend + Filter + Quick Paint) */}
      {activeTab === 'colors' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              {brushType
                ? 'Modo pincel activo: haz clic en las celdas de la ECU para pintar.'
                : 'Haz clic en un color para filtrar los pines en la ECU.'}
            </span>
            <div className="flex items-center gap-1.5">
              {activeTypeFilter && onToggleTypeFilter && (
                <button
                  type="button"
                  onClick={() => onToggleTypeFilter(null)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Quitar filtro
                </button>
              )}
              {canEdit && onSetBrushType && (
                <button
                  type="button"
                  onClick={() =>
                    onSetBrushType(brushType ? null : pinTypes[0]?.key ?? 'power_12v')
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    brushType
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Paintbrush className="w-3 h-3" />
                  {brushType ? 'Salir pincel' : 'Pintar rápido'}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {pinTypes.map((meta) => {
              const isFiltered = activeTypeFilter === meta.key;
              const isBrush = brushType === meta.key;
              return (
                <button
                  key={meta.key}
                  type="button"
                  onClick={() => {
                    if (brushType !== null && onSetBrushType) {
                      onSetBrushType(isBrush ? null : meta.key);
                    } else if (onToggleTypeFilter) {
                      onToggleTypeFilter(isFiltered ? null : meta.key);
                    }
                  }}
                  title={
                    brushType !== null
                      ? `Pincel rápido: pintar pines como ${meta.label}`
                      : `Clic para resaltar solo pines: ${meta.label}`
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                    isBrush
                      ? 'ring-2 ring-slate-900 border-slate-900 bg-slate-900 text-white'
                      : isFiltered
                        ? 'ring-2 ring-slate-400 border-slate-400 bg-slate-100 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-xs shrink-0 border border-black/15"
                    style={{ backgroundColor: meta.solidHex }}
                  />
                  <span>{meta.label}</span>
                </button>
              );
            })}

            {canManageColors && onManageColors && (
              <button
                type="button"
                onClick={onManageColors}
                title="Agregar, editar o eliminar colores y tipos eléctricos personalizados"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-dashed border-slate-300 text-slate-600 hover:border-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                + Gestionar Colores
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tab Content: Categories & Subcategories */}
      {activeTab === 'categories' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onClearAll}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                !selectedCategory && !searchQuery
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Todas
            </button>

            {categoryStats.map((cat) => {
              const isSelected = selectedCategory === cat.name && !searchQuery;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => onSelectCategory(isSelected ? null : cat.name, null)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                  }`}
                >
                  <span>{cat.name}</span>
                  <span
                    className={`font-mono-tech text-[10px] px-1.5 py-0.5 rounded-md ${
                      isSelected ? 'bg-black/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {cat.count}p
                  </span>
                </button>
              );
            })}

            {categoryStats.length === 0 && (
              <span className="text-xs text-slate-400 italic">
                Edita cualquier pin de la ECU y asígnale una Categoría (ej. Inyección) y Subcategoría (ej. Inyectores) para agruparlos aquí.
              </span>
            )}
          </div>

          {/* Subcategories row when a category is active */}
          {activeCategoryEntry && activeCategoryEntry.subcategories.length > 0 && !searchQuery && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
                Subcategoría:
              </span>
              <button
                type="button"
                onClick={() => onSelectCategory(activeCategoryEntry.name, null)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  selectedSubcategory === null
                    ? 'bg-indigo-100 border-indigo-300 text-indigo-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Todas en {activeCategoryEntry.name} ({activeCategoryEntry.count}p)
              </button>
              {activeCategoryEntry.subcategories.map((sub) => {
                const isSubActive = selectedSubcategory === sub.name;
                return (
                  <button
                    key={sub.name}
                    type="button"
                    onClick={() =>
                      onSelectCategory(activeCategoryEntry.name, isSubActive ? null : sub.name)
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                      isSubActive
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    <span>{sub.name}</span>
                    <span
                      className={`font-mono-tech text-[10px] px-1 rounded ${
                        isSubActive ? 'bg-black/20 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {sub.count}p
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Circuits */}
      {activeTab === 'circuits' && (
        <div className={`flex flex-wrap items-center gap-1.5 ${inDrawer ? '' : 'max-h-36 overflow-y-auto pr-1'}`}>
          <button
            type="button"
            onClick={onClearAll}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              !selectedCircuit && !searchQuery
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Todos
          </button>

          {circuitStats.map((ckt) => {
            const isSelected = selectedCircuit === ckt.code && !searchQuery;
            return (
              <button
                key={ckt.code}
                type="button"
                onClick={() => onSelectCircuit(isSelected ? null : ckt.code)}
                title={ckt.sampleFunc ? `${ckt.code} — ${ckt.sampleFunc}` : ckt.code}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-teal-600 text-white border-teal-600 shadow-xs font-semibold'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-teal-300 hover:bg-teal-50/40'
                }`}
              >
                <span className="font-mono-tech font-bold">{ckt.code}</span>
                {ckt.sampleFunc && (
                  <span
                    className={`text-[11px] truncate max-w-[140px] ${
                      isSelected ? 'text-white/90' : 'text-slate-500'
                    }`}
                  >
                    {ckt.sampleFunc}
                  </span>
                )}
                <span
                  className={`font-mono-tech text-[10px] px-1.5 py-0.5 rounded-md ${
                    isSelected ? 'bg-black/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {ckt.count}p
                </span>
              </button>
            );
          })}

          {circuitStats.length === 0 && (
            <span className="text-xs text-slate-400 italic">
              Asigna un Código de Circuito (ej. CKT 451) a tus pines para agruparlos y visualizarlos aquí.
            </span>
          )}
        </div>
      )}
    </section>
  );
}
