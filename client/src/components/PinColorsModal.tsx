import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Cable,
  Languages,
  Palette,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CUSTOM_COLOR_SWATCHES,
  buildPinTypeMeta,
  parseWireColorSwatches,
} from '../constants/pinTypes';
import type {
  PinTypeDefinition,
  WireColorDefinition,
  WireColorTranslation,
} from '../types';
import { translateWireColor } from '../utils/excelPinouts';

export type ColorModalTab = 'pin_types' | 'wire_colors' | 'translations';

interface PinColorsModalProps {
  open: boolean;
  initialTab?: ColorModalTab;
  definitions: PinTypeDefinition[];
  wireColors: WireColorDefinition[];
  wireTranslations: WireColorTranslation[];
  onClose: () => void;
  // Pin electrical types
  onCreatePinType: (payload: {
    label: string;
    short_label: string;
    voltage_hint: string;
    color_hex: string;
    is_dark_surface: boolean;
  }) => Promise<void>;
  onUpdatePinType: (
    id: number,
    payload: {
      label: string;
      short_label: string;
      voltage_hint: string;
      color_hex: string;
      is_dark_surface: boolean;
    }
  ) => Promise<void>;
  onDeletePinType: (id: number) => Promise<void>;
  // Wire colors
  onCreateWireColor: (payload: {
    code: string;
    name: string;
    primary_hex: string;
    stripe_hex: string;
  }) => Promise<void>;
  onUpdateWireColor: (
    id: number,
    payload: {
      code: string;
      name: string;
      primary_hex: string;
      stripe_hex: string;
    }
  ) => Promise<void>;
  onDeleteWireColor: (id: number) => Promise<void>;
  // Wire color translations
  onCreateTranslation: (payload: {
    source_term: string;
    target_code: string;
    notes?: string;
  }) => Promise<void>;
  onUpdateTranslation: (
    id: number,
    payload: {
      source_term: string;
      target_code: string;
      notes?: string;
    }
  ) => Promise<void>;
  onDeleteTranslation: (id: number) => Promise<void>;
}

const WIRE_SWATCHES = [
  '#EF4444',
  '#F472B6',
  '#F97316',
  '#FACC15',
  '#84CC16',
  '#22C55E',
  '#86EFAC',
  '#15803D',
  '#06B6D4',
  '#7DD3FC',
  '#3B82F6',
  '#1D4ED8',
  '#9333EA',
  '#C084FC',
  '#92400E',
  '#D6B98C',
  '#94A3B8',
  '#F8FAFC',
  '#1E293B',
];

export function PinColorsModal({
  open,
  initialTab = 'pin_types',
  definitions,
  wireColors,
  wireTranslations,
  onClose,
  onCreatePinType,
  onUpdatePinType,
  onDeletePinType,
  onCreateWireColor,
  onUpdateWireColor,
  onDeleteWireColor,
  onCreateTranslation,
  onUpdateTranslation,
  onDeleteTranslation,
}: PinColorsModalProps) {
  const [tab, setTab] = useState<ColorModalTab>(initialTab);

  // Pin Type Form State
  const [editingPinTypeId, setEditingPinTypeId] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [shortLabel, setShortLabel] = useState('');
  const [voltageHint, setVoltageHint] = useState('');
  const [colorHex, setColorHex] = useState('#DB2777');
  const [isDarkSurface, setIsDarkSurface] = useState(false);

  // Wire Color Form State
  const [editingWireId, setEditingWireId] = useState<number | null>(null);
  const [wireCode, setWireCode] = useState('');
  const [wireName, setWireName] = useState('');
  const [primaryHex, setPrimaryHex] = useState('#EF4444');
  const [hasStripe, setHasStripe] = useState(false);
  const [stripeHex, setStripeHex] = useState('#F8FAFC');

  // Translation Form State
  const [editingTransId, setEditingTransId] = useState<number | null>(null);
  const [sourceTerm, setSourceTerm] = useState('');
  const [targetCode, setTargetCode] = useState('BLK');
  const [transNotes, setTransNotes] = useState('');
  const [transSearch, setTransSearch] = useState('');
  const [testInput, setTestInput] = useState('Verde claro con raya negra');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setFormError(null);
    }
  }, [open, initialTab]);

  const wireColorMap = useMemo(() => {
    const m = new Map<string, WireColorDefinition>();
    for (const wc of wireColors) m.set(wc.code.toUpperCase(), wc);
    return m;
  }, [wireColors]);

  const filteredTranslations = useMemo(() => {
    const q = transSearch.trim().toLowerCase();
    if (!q) return wireTranslations;
    return wireTranslations.filter(
      (t) =>
        t.source_term.toLowerCase().includes(q) ||
        t.target_code.toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q)
    );
  }, [wireTranslations, transSearch]);

  const liveTestResult = useMemo(
    () => translateWireColor(testInput, wireColors, wireTranslations),
    [testInput, wireColors, wireTranslations]
  );

  if (!open) return null;

  const resetPinTypeForm = () => {
    setEditingPinTypeId(null);
    setLabel('');
    setShortLabel('');
    setVoltageHint('');
    setColorHex('#DB2777');
    setIsDarkSurface(false);
    setFormError(null);
  };

  const resetWireForm = () => {
    setEditingWireId(null);
    setWireCode('');
    setWireName('');
    setPrimaryHex('#EF4444');
    setHasStripe(false);
    setStripeHex('#F8FAFC');
    setFormError(null);
  };

  const resetTransForm = () => {
    setEditingTransId(null);
    setSourceTerm('');
    setTargetCode(wireColors[0]?.code ?? 'BLK');
    setTransNotes('');
    setFormError(null);
  };

  const previewMeta = buildPinTypeMeta({
    id: editingPinTypeId ?? 0,
    key: 'preview',
    label: label || 'Nuevo Color',
    short_label: (shortLabel || label.slice(0, 6) || 'PIN').toUpperCase(),
    voltage_hint: voltageHint,
    color_hex: colorHex,
    is_dark_surface: isDarkSurface,
    is_system: false,
    sort_order: 0,
  });

  const handlePinTypeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        label: label.trim(),
        short_label: (shortLabel.trim() || label.trim().slice(0, 7)).toUpperCase(),
        voltage_hint: voltageHint.trim(),
        color_hex: colorHex,
        is_dark_surface: isDarkSurface,
      };
      if (editingPinTypeId !== null) {
        await onUpdatePinType(editingPinTypeId, payload);
      } else {
        await onCreatePinType(payload);
      }
      resetPinTypeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error guardando color');
    } finally {
      setSaving(false);
    }
  };

  const handleWireSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wireCode.trim()) return;
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        code: wireCode.trim().toUpperCase(),
        name: wireName.trim() || wireCode.trim().toUpperCase(),
        primary_hex: primaryHex,
        stripe_hex: hasStripe ? stripeHex : '',
      };
      if (editingWireId !== null) {
        await onUpdateWireColor(editingWireId, payload);
      } else {
        await onCreateWireColor(payload);
      }
      resetWireForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error guardando color de cable');
    } finally {
      setSaving(false);
    }
  };

  const handleTransSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceTerm.trim() || !targetCode.trim()) return;
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        source_term: sourceTerm.trim(),
        target_code: targetCode.trim().toUpperCase(),
        notes: transNotes.trim(),
      };
      if (editingTransId !== null) {
        await onUpdateTranslation(editingTransId, payload);
      } else {
        await onCreateTranslation(payload);
      }
      resetTransForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error guardando traducción');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header with 3 Tabs */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                <Palette className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Gestionar Colores y Traductor de Cables
                </h2>
                <p className="text-[11px] text-slate-500">
                  Personaliza tipos eléctricos, colores de cables y traducciones español → código para importar Excel.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-200/70 p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setTab('pin_types');
                setFormError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                tab === 'pin_types'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              Tipos Eléctricos ({definitions.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('wire_colors');
                setFormError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                tab === 'wire_colors'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Cable className="w-3.5 h-3.5" />
              Colores de Cables ({wireColors.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('translations');
                setFormError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                tab === 'translations'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              Traductor ES → Código ({wireTranslations.length})
            </button>
          </div>
        </div>

        {formError && (
          <div className="mx-5 mt-4 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {formError}
          </div>
        )}

        {/* TAB 1: PIN ELECTRICAL TYPES */}
        {tab === 'pin_types' && (
          <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
            <form onSubmit={handlePinTypeSubmit} className="md:col-span-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {editingPinTypeId !== null ? 'Editando tipo eléctrico' : 'Nuevo tipo eléctrico'}
                </h3>
                {editingPinTypeId !== null && (
                  <button
                    type="button"
                    onClick={resetPinTypeForm}
                    className="text-[11px] text-slate-500 hover:text-slate-900 underline cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-500">Vista previa en celda ECU</div>
                  <div className="text-xs font-semibold text-slate-800 mt-0.5">
                    {previewMeta.label}
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: previewMeta.bgHex,
                    borderColor: previewMeta.borderHex,
                    color: previewMeta.textHex,
                  }}
                  className="w-12 h-14 rounded-md border flex flex-col items-center justify-between py-1 px-0.5 shadow-2xs"
                >
                  {!previewMeta.isDarkSurface && (
                    <span
                      className="w-full h-1 rounded-full"
                      style={{ backgroundColor: previewMeta.solidHex }}
                    />
                  )}
                  <span className="font-mono-tech text-xs font-bold leading-none">12</span>
                  <span className="text-[8px] font-bold leading-none truncate max-w-full">
                    {previewMeta.shortLabel}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre *
                </label>
                <input
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Ej. Pulso Inyector, CAN High, +3.3V..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Etiqueta corta
                  </label>
                  <input
                    value={shortLabel}
                    onChange={(e) => setShortLabel(e.target.value.toUpperCase())}
                    maxLength={10}
                    placeholder="Ej. INY, CAN-H"
                    className="w-full px-2.5 py-2 text-xs font-mono-tech uppercase rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Voltaje sugerido
                  </label>
                  <input
                    value={voltageHint}
                    onChange={(e) => setVoltageHint(e.target.value)}
                    placeholder="Ej. 2.5-3.5V"
                    className="w-full px-2.5 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Color
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="color"
                    value={colorHex}
                    onChange={(e) => setColorHex(e.target.value.toUpperCase())}
                    className="w-9 h-8 rounded border border-slate-200 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={colorHex}
                    onChange={(e) => setColorHex(e.target.value.toUpperCase())}
                    className="w-28 px-2.5 py-1.5 text-xs font-mono-tech rounded-lg border border-slate-200"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOM_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setColorHex(hex)}
                      style={{ backgroundColor: hex }}
                      className={`w-5 h-5 rounded-md cursor-pointer border border-black/15 transition-transform ${
                        colorHex.toUpperCase() === hex
                          ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                          : 'hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDarkSurface}
                  onChange={(e) => setIsDarkSurface(e.target.checked)}
                  className="accent-slate-900"
                />
                <span>Fondo sólido oscuro con letra blanca (estilo Masa/GND)</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {editingPinTypeId !== null ? (
                  <Save className="w-3.5 h-3.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {saving
                  ? 'Guardando...'
                  : editingPinTypeId !== null
                    ? 'Guardar cambios'
                    : 'Agregar tipo eléctrico'}
              </button>
            </form>

            <div className="md:col-span-7 border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
                Paleta actual ({definitions.length})
              </h3>
              <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                {definitions.map((def) => {
                  const meta = buildPinTypeMeta(def);
                  return (
                    <div
                      key={def.id}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                        editingPinTypeId === def.id
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center font-mono-tech text-[9px] font-bold border"
                          style={{
                            backgroundColor: meta.bgHex,
                            borderColor: meta.borderHex,
                            color: meta.textHex,
                          }}
                        >
                          {meta.shortLabel.slice(0, 4)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {def.label}
                          </div>
                          <div className="text-[11px] font-mono-tech text-slate-500">
                            {def.short_label}
                            {def.voltage_hint ? ` · ${def.voltage_hint}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPinTypeId(def.id);
                            setLabel(def.label);
                            setShortLabel(def.short_label);
                            setVoltageHint(def.voltage_hint || '');
                            setColorHex(def.color_hex);
                            setIsDarkSurface(def.is_dark_surface);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {def.key !== 'unused' && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (
                                !window.confirm(
                                  `¿Eliminar "${def.label}"? Los pines que lo usen volverán a "Libre".`
                                )
                              )
                                return;
                              await onDeletePinType(def.id);
                              if (editingPinTypeId === def.id) resetPinTypeForm();
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: WIRE / CABLE COLORS */}
        {tab === 'wire_colors' && (
          <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
            <form onSubmit={handleWireSubmit} className="md:col-span-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {editingWireId !== null ? 'Editando cable' : 'Nuevo color de cable'}
                </h3>
                {editingWireId !== null && (
                  <button
                    type="button"
                    onClick={resetWireForm}
                    className="text-[11px] text-slate-500 hover:text-slate-900 underline cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">Vista previa del cable</span>
                  <span className="font-mono-tech text-xs font-bold text-slate-900">
                    {wireCode.trim().toUpperCase() || 'EJ: VIO/WHT'}
                  </span>
                </div>
                <div
                  className="h-4 w-full rounded-full border border-black/20 shadow-inner"
                  style={{
                    background: hasStripe
                      ? `repeating-linear-gradient(135deg, ${primaryHex} 0px, ${primaryHex} 12px, ${stripeHex} 12px, ${stripeHex} 18px)`
                      : primaryHex,
                  }}
                />
                <div className="text-[11px] text-slate-600">
                  {wireName.trim() || 'Descripción del cable (ej. Violeta / Raya Blanca)'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Código *
                  </label>
                  <input
                    required
                    value={wireCode}
                    onChange={(e) => setWireCode(e.target.value.toUpperCase())}
                    placeholder="Ej. VIO/WHT, TURQ"
                    className="w-full px-2.5 py-2 text-xs font-mono-tech uppercase rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre / Descripción
                  </label>
                  <input
                    value={wireName}
                    onChange={(e) => setWireName(e.target.value)}
                    placeholder="Ej. Violeta / Blanco"
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Color base del cable
                </label>
                <div className="flex items-center gap-2 mb-1.5">
                  <input
                    type="color"
                    value={primaryHex}
                    onChange={(e) => setPrimaryHex(e.target.value.toUpperCase())}
                    className="w-9 h-8 rounded border border-slate-200 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={primaryHex}
                    onChange={(e) => setPrimaryHex(e.target.value.toUpperCase())}
                    className="w-28 px-2.5 py-1.5 text-xs font-mono-tech rounded-lg border border-slate-200"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {WIRE_SWATCHES.map((hex) => (
                    <button
                      key={`p-${hex}`}
                      type="button"
                      onClick={() => setPrimaryHex(hex)}
                      style={{ backgroundColor: hex }}
                      className={`w-5 h-5 rounded-full cursor-pointer border border-black/20 ${
                        primaryHex.toUpperCase() === hex
                          ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                          : 'hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/60">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasStripe}
                    onChange={(e) => setHasStripe(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Cable bicolor (con raya / franja)</span>
                </label>

                {hasStripe && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={stripeHex}
                        onChange={(e) => setStripeHex(e.target.value.toUpperCase())}
                        className="w-8 h-7 rounded border border-slate-200 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={stripeHex}
                        onChange={(e) => setStripeHex(e.target.value.toUpperCase())}
                        className="w-24 px-2 py-1 text-xs font-mono-tech rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {WIRE_SWATCHES.map((hex) => (
                        <button
                          key={`s-${hex}`}
                          type="button"
                          onClick={() => setStripeHex(hex)}
                          style={{ backgroundColor: hex }}
                          className={`w-4 h-4 rounded-full cursor-pointer border border-black/20 ${
                            stripeHex.toUpperCase() === hex
                              ? 'ring-2 ring-offset-1 ring-slate-900 scale-110'
                              : 'hover:scale-105'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {editingWireId !== null ? (
                  <Save className="w-3.5 h-3.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {saving
                  ? 'Guardando...'
                  : editingWireId !== null
                    ? 'Guardar cable'
                    : 'Agregar color de cable'}
              </button>
            </form>

            <div className="md:col-span-7 border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
                Catálogo de cables ({wireColors.length})
              </h3>
              <div className="space-y-1.5 max-h-[430px] overflow-y-auto pr-1">
                {wireColors.map((wc) => (
                  <div
                    key={wc.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                      editingWireId === wc.id
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 bg-white hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-full shrink-0 border border-black/20 shadow-2xs"
                        style={{
                          background: wc.stripe_hex
                            ? `linear-gradient(135deg, ${wc.primary_hex} 50%, ${wc.stripe_hex} 50%)`
                            : wc.primary_hex,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="font-mono-tech text-xs font-bold text-slate-900 truncate">
                          {wc.code}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{wc.name}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingWireId(wc.id);
                          setWireCode(wc.code);
                          setWireName(wc.name);
                          setPrimaryHex(wc.primary_hex);
                          setHasStripe(Boolean(wc.stripe_hex));
                          setStripeHex(wc.stripe_hex || '#F8FAFC');
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`¿Eliminar el color de cable "${wc.code}"?`)) return;
                          await onDeleteWireColor(wc.id);
                          if (editingWireId === wc.id) resetWireForm();
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SPANISH / ALIAS -> CODE WIRE COLOR TRANSLATIONS */}
        {tab === 'translations' && (
          <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-5 space-y-4">
              {/* Live Translator Tester */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                  Probador en vivo (Español / Bicolor / --)
                </div>
                <input
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  placeholder='Ej. Negro/Blanco, Verde claro con negra, --'
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-indigo-200 bg-white"
                />
                <div className="flex items-center justify-between text-xs pt-0.5">
                  <span className="text-slate-500">Resultado:</span>
                  {liveTestResult.status === 'free' ? (
                    <span className="font-mono-tech font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                      PIN LIBRE (unused)
                    </span>
                  ) : liveTestResult.status === 'empty' ? (
                    <span className="text-slate-400">—</span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      {(() => {
                        const sw = parseWireColorSwatches(liveTestResult.code, wireColorMap);
                        return sw ? (
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/20"
                            style={{
                              background: sw.stripe
                                ? `linear-gradient(135deg, ${sw.primary} 50%, ${sw.stripe} 50%)`
                                : sw.primary,
                            }}
                          />
                        ) : null;
                      })()}
                      <span
                        className={`font-mono-tech font-bold px-2 py-0.5 rounded ${
                          liveTestResult.status === 'unknown'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {liveTestResult.code}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Add / Edit Translation Form */}
              <form onSubmit={handleTransSubmit} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {editingTransId !== null ? 'Editando traducción' : 'Agregar traducción'}
                  </h3>
                  {editingTransId !== null && (
                    <button
                      type="button"
                      onClick={resetTransForm}
                      className="text-[11px] text-slate-500 hover:text-slate-900 underline cursor-pointer"
                    >
                      Cancelar
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Texto en el manual / Excel *
                  </label>
                  <input
                    required
                    value={sourceTerm}
                    onChange={(e) => setSourceTerm(e.target.value)}
                    placeholder="Ej. CAFE, CELESTE, VERDE LIMON, COBRE..."
                    className="w-full px-3 py-2 text-xs uppercase rounded-lg border border-slate-200"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Se aceptan tildes o mayúsculas indistintamente. También se combinan automáticamente en bicolor (ej. &ldquo;Café / Blanco&rdquo; → BRN/WHT).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Traducir al código de cable *
                  </label>
                  <select
                    value={targetCode}
                    onChange={(e) => setTargetCode(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200 bg-white"
                  >
                    {wireColors.map((wc) => (
                      <option key={wc.id} value={wc.code}>
                        {wc.code} — {wc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nota (opcional)
                  </label>
                  <input
                    value={transNotes}
                    onChange={(e) => setTransNotes(e.target.value)}
                    placeholder="Ej. Manual Ford / Toyota / Español"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {editingTransId !== null ? (
                    <Save className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  {saving
                    ? 'Guardando...'
                    : editingTransId !== null
                      ? 'Actualizar traducción'
                      : 'Guardar traducción'}
                </button>
              </form>
            </div>

            {/* Right: Searchable Translations Table */}
            <div className="md:col-span-7 border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Tabla de traducciones ({filteredTranslations.length})
                </h3>
                <div className="relative w-48">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={transSearch}
                    onChange={(e) => setTransSearch(e.target.value)}
                    placeholder="Buscar color..."
                    className="w-full pl-7 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="space-y-1 max-h-[410px] overflow-y-auto pr-1">
                {filteredTranslations.map((tr) => {
                  const sw = parseWireColorSwatches(tr.target_code, wireColorMap);
                  return (
                    <div
                      key={tr.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                        editingTransId === tr.id
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-slate-800 truncate">
                          {tr.source_term}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                        {sw && (
                          <span
                            className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                            style={{
                              background: sw.stripe
                                ? `linear-gradient(135deg, ${sw.primary} 50%, ${sw.stripe} 50%)`
                                : sw.primary,
                            }}
                          />
                        )}
                        <span className="font-mono-tech font-bold text-slate-900">
                          {tr.target_code}
                        </span>
                        {tr.notes && (
                          <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                            · {tr.notes}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTransId(tr.id);
                            setSourceTerm(tr.source_term);
                            setTargetCode(tr.target_code);
                            setTransNotes(tr.notes || '');
                          }}
                          className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteTranslation(tr.id);
                            if (editingTransId === tr.id) resetTransForm();
                          }}
                          className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
