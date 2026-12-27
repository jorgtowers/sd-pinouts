import { Cable, PanelRightClose, PanelRightOpen, X } from 'lucide-react';
import type { PinTypeMeta } from '../constants/pinTypes';
import type {
  ActiveGroupHighlight,
  ComponentConnector,
  EcuConnector,
  EcuPin,
  PinTypeKey,
  WireColorDefinition,
} from '../types';
import { ComponentConnectorCard } from './ComponentConnectorCard';
import { GroupPinsSummaryCard } from './GroupPinsSummaryCard';
import { PinExplorerPanel, type ExplorerTab } from './PinExplorerPanel';

interface ConnectorsDrawerProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  // Explorer state
  activeTab: ExplorerTab;
  onChangeTab: (tab: ExplorerTab) => void;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  componentConnectors: ComponentConnector[];
  activeComponentId: number | null;
  activeComponent: ComponentConnector | null;
  onSelectComponent: (id: number | null) => void;
  onAddComponent: () => void;
  onEditComponent: (c: ComponentConnector) => void;
  onDeleteComponent: (c: ComponentConnector) => void;
  onToggleComponentValidated: (c: ComponentConnector) => void;
  onReorderComponents: (orderedIds: number[]) => void;
  onSortComponentsByCode: () => void;
  // Colors state
  pinTypes: PinTypeMeta[];
  activeTypeFilter: PinTypeKey | null;
  onToggleTypeFilter: (key: PinTypeKey | null) => void;
  brushType: PinTypeKey | null;
  onSetBrushType: (key: PinTypeKey | null) => void;
  onManageColors: () => void;
  canManageColors: boolean;
  // Categories / Circuits
  ecuConnectors: EcuConnector[];
  selectedCategory: string | null;
  selectedSubcategory: string | null;
  onSelectCategory: (cat: string | null, sub?: string | null) => void;
  selectedCircuit: string | null;
  onSelectCircuit: (circuit: string | null) => void;
  activeHighlight: ActiveGroupHighlight | null;
  onClearAll: () => void;
  pinTypeMap: Map<string, PinTypeMeta>;
  wireColorMap: Map<string, WireColorDefinition>;
  onSelectEcuPin: (pin: EcuPin) => void;
  canEdit: boolean;
}

export function ConnectorsDrawer({
  open,
  onOpen,
  onClose,
  activeTab,
  onChangeTab,
  searchQuery,
  onChangeSearch,
  componentConnectors,
  activeComponentId,
  activeComponent,
  onSelectComponent,
  onAddComponent,
  onEditComponent,
  onDeleteComponent,
  onToggleComponentValidated,
  onReorderComponents,
  onSortComponentsByCode,
  pinTypes,
  activeTypeFilter,
  onToggleTypeFilter,
  brushType,
  onSetBrushType,
  onManageColors,
  canManageColors,
  ecuConnectors,
  selectedCategory,
  selectedSubcategory,
  onSelectCategory,
  selectedCircuit,
  onSelectCircuit,
  activeHighlight,
  onClearAll,
  pinTypeMap,
  wireColorMap,
  onSelectEcuPin,
  canEdit,
}: ConnectorsDrawerProps) {
  const hasAnyActiveFilter = Boolean(activeHighlight || activeTypeFilter || brushType);

  return (
    <>
      {/* Sleek collapsed right-edge floating handle when drawer is closed */}
      {!open && (
        <button
          type="button"
          onClick={onOpen}
          title="Abrir panel de conectores y colores"
          className="fixed right-0 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1.5 px-2 py-3 rounded-l-2xl bg-white border border-r-0 border-slate-200 shadow-lg hover:bg-slate-50 text-slate-700 hover:text-slate-900 transition-all cursor-pointer print:hidden"
        >
          <PanelRightOpen className="w-4 h-4 text-sky-600" />
          <span
            className="text-[11px] font-bold tracking-wide"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Conectores y Colores
          </span>
          <span className="font-mono-tech text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-900 text-white">
            {componentConnectors.length}
          </span>
          {hasAnyActiveFilter && (
            <span
              className="w-2 h-2 rounded-full animate-pulse"
              style={{ backgroundColor: activeHighlight?.accentColor ?? '#0EA5E9' }}
            />
          )}
        </button>
      )}

      {/* Right-to-left Slide-Over Drawer (non-blocking so ECU grid stays interactive on the left) */}
      <aside
        aria-label="Panel lateral de conectores y colores"
        className={`fixed top-0 right-0 h-screen w-full sm:w-[460px] max-w-[94vw] bg-white border-l border-slate-200 shadow-2xl z-30 flex flex-col transition-transform duration-250 ease-out print:hidden ${
          open ? 'translate-x-0' : 'translate-x-full pointer-events-none'
        }`}
      >
        {/* Drawer Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Cable className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-bold text-slate-900 truncate">
                  Conectores y Colores
                </h3>
                <span className="font-mono-tech text-[10px] font-semibold px-1.5 py-0.2 rounded-md bg-slate-200 text-slate-700">
                  {componentConnectors.length}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 truncate">
                Ilumina pines por conector, color eléctrico, categoría o circuito
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {hasAnyActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  onToggleTypeFilter(null);
                  onSetBrushType(null);
                }}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                Limpiar
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Colapsar / cerrar panel"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Cerrar"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <PinExplorerPanel
            inDrawer
            activeTab={activeTab}
            onChangeTab={onChangeTab}
            searchQuery={searchQuery}
            onChangeSearch={onChangeSearch}
            componentConnectors={componentConnectors}
            activeComponentId={activeComponentId}
            onSelectComponent={onSelectComponent}
            onAddComponent={onAddComponent}
            onReorderComponents={onReorderComponents}
            onSortComponentsByCode={onSortComponentsByCode}
            pinTypes={pinTypes}
            activeTypeFilter={activeTypeFilter}
            onToggleTypeFilter={onToggleTypeFilter}
            brushType={brushType}
            onSetBrushType={onSetBrushType}
            onManageColors={onManageColors}
            canManageColors={canManageColors}
            ecuConnectors={ecuConnectors}
            selectedCategory={selectedCategory}
            selectedSubcategory={selectedSubcategory}
            onSelectCategory={onSelectCategory}
            selectedCircuit={selectedCircuit}
            onSelectCircuit={onSelectCircuit}
            hasActiveHighlight={activeHighlight !== null}
            onClearAll={onClearAll}
            canEdit={canEdit}
            canViewConnectors={true}
          />

          {activeHighlight?.mode === 'component' && activeComponent && (
            <ComponentConnectorCard
              component={activeComponent}
              ecuConnectors={ecuConnectors}
              pinTypeMap={pinTypeMap}
              wireColorMap={wireColorMap}
              canEdit={canEdit}
              onToggleValidated={onToggleComponentValidated}
              onClose={() => onSelectComponent(null)}
              onEdit={onEditComponent}
              onDelete={onDeleteComponent}
              onSelectEcuPin={onSelectEcuPin}
            />
          )}

          {activeHighlight && activeHighlight.mode !== 'component' && (
            <GroupPinsSummaryCard
              highlight={activeHighlight}
              ecuConnectors={ecuConnectors}
              pinTypeMap={pinTypeMap}
              wireColorMap={wireColorMap}
              onSelectPin={onSelectEcuPin}
              onClose={onClearAll}
            />
          )}
        </div>
      </aside>
    </>
  );
}
