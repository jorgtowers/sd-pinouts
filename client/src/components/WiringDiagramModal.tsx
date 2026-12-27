import { useEffect, useMemo, useState } from 'react';
import {
  Cable,
  Download,
  FileImage,
  Lock,
  Moon,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PinTypeMeta } from '../constants/pinTypes';
import type { VehicleDetail, WireColorDefinition } from '../types';
import {
  buildWiringSchematicSvg,
  downloadWiringPng,
  downloadWiringSvg,
} from '../utils/wiringDiagram';

interface WiringDiagramModalProps {
  open: boolean;
  vehicle: VehicleDetail;
  initialComponentId: number | null;
  pinTypeMap: Map<string, PinTypeMeta>;
  wireColorMap: Map<string, WireColorDefinition>;
  canExport: boolean;
  onExportBlocked: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function WiringDiagramModal({
  open,
  vehicle,
  initialComponentId,
  pinTypeMap,
  wireColorMap,
  canExport,
  onExportBlocked,
  onClose,
  onToast,
}: WiringDiagramModalProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [showWireLabels, setShowWireLabels] = useState(true);
  const [showCircuitCodes, setShowCircuitCodes] = useState(true);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!open) return;
    if (initialComponentId !== null) {
      setSelectedIds([initialComponentId]);
    } else {
      setSelectedIds(vehicle.component_connectors.map((c) => c.id));
    }
    setZoom(1);
  }, [open, initialComponentId, vehicle.id, vehicle.component_connectors]);

  const diagramOptions = useMemo(
    () => ({
      vehicle,
      selectedComponentIds: selectedIds,
      pinTypeMap,
      wireColorMap,
      theme,
      showWireLabels,
      showCircuitCodes,
    }),
    [vehicle, selectedIds, pinTypeMap, wireColorMap, theme, showWireLabels, showCircuitCodes]
  );

  const svgMarkup = useMemo(() => {
    if (!open) return '';
    return buildWiringSchematicSvg(diagramOptions);
  }, [open, diagramOptions]);

  if (!open) return null;

  const toggleComp = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const makeFilename = (ext: 'png' | 'svg') => {
    const slug = `${vehicle.make}-${vehicle.model}-${vehicle.year}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const suffix =
      selectedIds.length === 1
        ? `-${(vehicle.component_connectors.find((c) => c.id === selectedIds[0])?.code || 'sensor').toLowerCase()}`
        : '-completo';
    return `cableado-${slug}${suffix}.${ext}`;
  };

  const handleDownload = async (format: 'png' | 'svg') => {
    if (!canExport) {
      onExportBlocked();
      return;
    }
    const filename = makeFilename(format);
    try {
      if (format === 'svg') {
        downloadWiringSvg(diagramOptions, filename);
      } else {
        await downloadWiringPng(diagramOptions, filename);
      }
      onToast(`Diagrama descargado: ${filename}`);
    } catch {
      onToast('Error al exportar el diagrama de cableado');
    }
  };

  const allSelected =
    vehicle.component_connectors.length > 0 &&
    selectedIds.length === vehicle.component_connectors.length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-[1400px] h-[92vh] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <Cable className="w-4 h-4 text-sky-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Diagrama Clásico de Cableado a Colores
              </h2>
              <p className="text-[11px] text-slate-500">
                {vehicle.make} {vehicle.model} {vehicle.year} · Conexiones ECU ↔ Sensores con colores reales (incluye cables bicolor con raya)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Theme toggle */}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              {theme === 'light' ? 'Modo Oscuro' : 'Modo Claro'}
            </button>

            {/* Zoom */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="p-1 rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono-tech text-[11px] text-slate-700">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                className="p-1 rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Export buttons */}
            <button
              type="button"
              onClick={() => handleDownload('png')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                canExport
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'bg-slate-200 text-slate-500'
              }`}
            >
              {canExport ? <FileImage className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              Descargar PNG
            </button>
            <button
              type="button"
              onClick={() => handleDownload('svg')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                canExport
                  ? 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                  : 'bg-slate-100 text-slate-400 border-slate-200'
              }`}
            >
              {canExport ? <Download className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              SVG Vectorial
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar: Choose which component connectors to plot */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Incluir en diagrama:
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  allSelected ? [] : vehicle.component_connectors.map((c) => c.id)
                )
              }
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                allSelected
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Todos ({vehicle.component_connectors.length})
            </button>

            {vehicle.component_connectors.map((comp) => {
              const active = selectedIds.includes(comp.id);
              return (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => toggleComp(comp.id)}
                  style={
                    active
                      ? { backgroundColor: comp.accent_color, borderColor: comp.accent_color }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                    active
                      ? 'text-white'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: active ? '#FFFFFF' : comp.accent_color }}
                  />
                  <span className="font-mono-tech">{comp.code}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-600">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showWireLabels}
                onChange={(e) => setShowWireLabels(e.target.checked)}
                className="accent-slate-900"
              />
              Etiquetas de cables
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showCircuitCodes}
                onChange={(e) => setShowCircuitCodes(e.target.checked)}
                disabled={!showWireLabels}
                className="accent-slate-900"
              />
              Incluir código de circuito
            </label>
          </div>
        </div>

        {/* Live Interactive SVG Schematic Viewport */}
        <div
          className={`flex-1 overflow-auto p-5 flex justify-center items-start ${
            theme === 'dark' ? 'bg-slate-950' : 'bg-slate-100'
          }`}
        >
          <div
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'top center',
            }}
            className="transition-transform shadow-lg rounded-xl overflow-hidden bg-white"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        </div>
      </div>
    </div>
  );
}
