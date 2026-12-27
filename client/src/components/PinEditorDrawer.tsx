import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eraser,
  Save,
  X,
  Cable,
  Palette,
  Copy,
  ClipboardPaste,
  CopyPlus,
} from 'lucide-react';
import {
  SUGGESTED_CATEGORIES,
  parseWireColorSwatches,
  type PinTypeMeta,
} from '../constants/pinTypes';
import type {
  ComponentConnector,
  CopiedPinData,
  EcuConnector,
  EcuPin,
  PinTypeKey,
  WireColorDefinition,
} from '../types';

interface PinEditorDrawerProps {
  pin: EcuPin | null;
  connector: EcuConnector | null;
  pinTypes: PinTypeMeta[];
  wireColors: WireColorDefinition[];
  wireColorMap: Map<string, WireColorDefinition>;
  existingCategories: Record<string, string[]>;
  linkedComponents: Array<{ component: ComponentConnector; compPinLabel: string }>;
  copiedPin: CopiedPinData | null;
  readOnly: boolean;
  canManageColors: boolean;
  onCopyPin: (data: CopiedPinData, activatePasteMode?: boolean) => void;
  onClose: () => void;
  onManageColors: (tab?: 'pin_types' | 'wire_colors') => void;
  onSave: (pinId: number, updates: Partial<EcuPin>) => Promise<void>;
  onClear: (pinId: number) => Promise<void>;
}

export function PinEditorDrawer({
  pin,
  connector,
  pinTypes,
  wireColors,
  wireColorMap,
  existingCategories,
  linkedComponents,
  copiedPin,
  readOnly,
  canManageColors,
  onCopyPin,
  onClose,
  onManageColors,
  onSave,
  onClear,
}: PinEditorDrawerProps) {
  const [pinLabel, setPinLabel] = useState('');
  const [pinType, setPinType] = useState<PinTypeKey>('unused');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [functionLabel, setFunctionLabel] = useState('');
  const [voltageNote, setVoltageNote] = useState('');
  const [wireColor, setWireColor] = useState('');
  const [circuitCode, setCircuitCode] = useState('');
  const [notes, setNotes] = useState('');
  const [validated, setValidated] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!pin) return;
    setPinLabel(pin.pin_label);
    setPinType(pin.pin_type);
    setCategory(pin.category || '');
    setSubcategory(pin.subcategory || '');
    setFunctionLabel(pin.function_label);
    setVoltageNote(pin.voltage_note);
    setWireColor(pin.wire_color);
    setCircuitCode(pin.circuit_code);
    setNotes(pin.notes);
    setValidated(pin.validated);
  }, [pin]);

  const allCategorySuggestions = useMemo(() => {
    const set = new Set<string>([
      ...Object.keys(existingCategories),
      ...Object.keys(SUGGESTED_CATEGORIES),
    ]);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [existingCategories]);

  const subcategorySuggestions = useMemo(() => {
    const catTrim = category.trim();
    const set = new Set<string>();
    if (catTrim && existingCategories[catTrim]) {
      existingCategories[catTrim].forEach((s) => set.add(s));
    }
    if (catTrim && SUGGESTED_CATEGORIES[catTrim]) {
      SUGGESTED_CATEGORIES[catTrim].forEach((s) => set.add(s));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [category, existingCategories]);

  if (!pin || !connector) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(pin.id, {
        pin_label: pinLabel.trim() || pin.pin_label,
        pin_type: pinType,
        category: category.trim(),
        subcategory: subcategory.trim(),
        function_label: functionLabel.trim(),
        voltage_note: voltageNote.trim(),
        wire_color: wireColor.trim().toUpperCase(),
        circuit_code: circuitCode.trim(),
        notes: notes.trim(),
        validated,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-md bg-white border-l border-slate-200 shadow-2xl z-40 flex flex-col">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-tech text-xs font-bold px-2 py-0.5 rounded-md bg-slate-900 text-white">
                {connector.code} · Pin {pin.pin_label}
              </span>
              <span className="text-xs text-slate-500">
                Fila {pin.row_index + 1}, Col {pin.col_index + 1}
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 mt-1">{connector.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Copy / Paste Pin Quick Bar */}
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onCopyPin(
                  {
                    sourceLabel: `${connector.code} · Pin ${pin.pin_label}`,
                    pin_type: pinType,
                    category: category.trim(),
                    subcategory: subcategory.trim(),
                    function_label: functionLabel.trim(),
                    wire_color: wireColor.trim().toUpperCase(),
                    voltage_note: voltageNote.trim(),
                    circuit_code: circuitCode.trim(),
                    notes: notes.trim(),
                    validated,
                  },
                  false
                )
              }
              title="Copiar toda la información de este pin (conservando el número del pin destino)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Copiar info
            </button>

            <button
              type="button"
              onClick={() =>
                onCopyPin(
                  {
                    sourceLabel: `${connector.code} · Pin ${pin.pin_label}`,
                    pin_type: pinType,
                    category: category.trim(),
                    subcategory: subcategory.trim(),
                    function_label: functionLabel.trim(),
                    wire_color: wireColor.trim().toUpperCase(),
                    voltage_note: voltageNote.trim(),
                    circuit_code: circuitCode.trim(),
                    notes: notes.trim(),
                    validated,
                  },
                  true
                )
              }
              title="Copiar este pin y activar pegado rápido con 1 clic sobre otros pines de la ECU"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100 cursor-pointer"
            >
              <CopyPlus className="w-3 h-3" />
              Pegar en varios
            </button>

            {copiedPin && (
              <button
                type="button"
                onClick={() => {
                  setPinType(copiedPin.pin_type);
                  setCategory(copiedPin.category);
                  setSubcategory(copiedPin.subcategory);
                  setFunctionLabel(copiedPin.function_label);
                  setWireColor(copiedPin.wire_color);
                  setVoltageNote(copiedPin.voltage_note);
                  setCircuitCode(copiedPin.circuit_code);
                  setNotes(copiedPin.notes);
                  setValidated(copiedPin.validated);
                }}
                title={`Pegar datos copiados de ${copiedPin.sourceLabel} en este formulario (luego puedes editar antes de guardar)`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer shadow-2xs"
              >
                <ClipboardPaste className="w-3 h-3" />
                Pegar de {copiedPin.sourceLabel}
              </button>
            )}
          </div>
        ) : (
          <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800">
            Modo solo lectura: no tienes permiso de edición sobre esta ECU.
          </div>
        )}
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
        {linkedComponents.length > 0 && (
          <div className="rounded-xl bg-sky-50 border border-sky-200 p-3">
            <div className="text-[11px] font-semibold text-sky-900 flex items-center gap-1.5 mb-1.5">
              <Cable className="w-3.5 h-3.5" />
              Vinculado a conectores externos:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {linkedComponents.map(({ component, compPinLabel }) => (
                <span
                  key={`${component.id}-${compPinLabel}`}
                  className="font-mono-tech text-[11px] font-semibold px-2 py-0.5 rounded-md text-white"
                  style={{ backgroundColor: component.accent_color }}
                >
                  {component.code} · Pin {compPinLabel}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Electrical Pin Type Grid + Add Color button */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-slate-700">
              Color / Tipo eléctrico del pin
            </label>
            {canManageColors && !readOnly && (
              <button
                type="button"
                onClick={() => onManageColors('pin_types')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Palette className="w-3 h-3" />
                + Agregar color
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {pinTypes.map((meta) => {
              const active = pinType === meta.key;
              return (
                <button
                  key={meta.key}
                  type="button"
                  onClick={() => {
                    setPinType(meta.key);
                    if (!voltageNote && meta.voltageHint && meta.voltageHint !== '-') {
                      setVoltageNote(meta.voltageHint);
                    }
                  }}
                  title={meta.label}
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-[11px] font-medium border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/15"
                    style={{ backgroundColor: meta.solidHex }}
                  />
                  <span className="truncate">{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Category & Subcategory (Grouping!) */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Agrupador (Categoría / Subcategoría)
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Categoría
              </label>
              <input
                list="ecu-categories-list"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ej. Inyección"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <datalist id="ecu-categories-list">
                {allCategorySuggestions.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Subcategoría
              </label>
              <input
                list="ecu-subcategories-list"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                placeholder="Ej. Inyectores"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <datalist id="ecu-subcategories-list">
                {subcategorySuggestions.map((sub) => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Quick Category Chips */}
          <div className="flex flex-wrap gap-1">
            {allCategorySuggestions.slice(0, 8).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  if (category !== cat) setSubcategory('');
                }}
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer transition-colors ${
                  category === cat
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {subcategorySuggestions.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200/70">
              {subcategorySuggestions.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSubcategory(sub)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer ${
                    subcategory === sub
                      ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  ↳ {sub}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Function & Pin Label */}
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Función / Leyenda
            </label>
            <input
              type="text"
              value={functionLabel}
              onChange={(e) => setFunctionLabel(e.target.value)}
              placeholder="Ej. Inyector Cilindro 1, CKP Señal 3X..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Etiqueta Pin
            </label>
            <input
              type="text"
              value={pinLabel}
              onChange={(e) => setPinLabel(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>
        </div>

        {/* Voltage & Circuit */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Voltaje / Medición
            </label>
            <input
              type="text"
              value={voltageNote}
              onChange={(e) => setVoltageNote(e.target.value)}
              placeholder="+12V Ign, +5V Ref, 0V GND..."
              className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Código de Circuito
            </label>
            <input
              type="text"
              value={circuitCode}
              onChange={(e) => setCircuitCode(e.target.value)}
              placeholder="Ej. CKT 573"
              className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
            />
          </div>
        </div>

        {/* Wire Color + Dynamic Catalog Chips */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-slate-700">
              Color de Cable
            </label>
            {canManageColors && !readOnly && (
              <button
                type="button"
                onClick={() => onManageColors('wire_colors')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Cable className="w-3 h-3" />
                + Agregar cable
              </button>
            )}
          </div>
          <div className="relative flex items-center gap-2">
            {(() => {
              const sw = parseWireColorSwatches(wireColor, wireColorMap);
              return sw ? (
                <span
                  className="w-6 h-6 rounded-full border border-black/25 shrink-0 shadow-2xs"
                  style={{
                    background: sw.stripe
                      ? `linear-gradient(135deg, ${sw.primary} 50%, ${sw.stripe} 50%)`
                      : sw.primary,
                  }}
                />
              ) : null;
            })()}
            <input
              type="text"
              list="wire-colors-datalist"
              value={wireColor}
              onChange={(e) => setWireColor(e.target.value)}
              placeholder="Ej. YEL, PPL, BLK/WHT, VIO/WHT..."
              className="w-full px-3 py-2 text-xs font-mono-tech uppercase rounded-lg border border-slate-200"
            />
            <datalist id="wire-colors-datalist">
              {wireColors.map((wc) => (
                <option key={wc.id} value={wc.code}>
                  {wc.name}
                </option>
              ))}
            </datalist>
          </div>
          <div className="flex flex-wrap gap-1 mt-2 max-h-24 overflow-y-auto pr-0.5">
            {wireColors.map((wc) => {
              const isSelected = wireColor.trim().toUpperCase() === wc.code;
              return (
                <button
                  key={wc.id}
                  type="button"
                  onClick={() => setWireColor(wc.code)}
                  title={wc.name}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono-tech cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                    style={{
                      background: wc.stripe_hex
                        ? `linear-gradient(135deg, ${wc.primary_hex} 50%, ${wc.stripe_hex} 50%)`
                        : wc.primary_hex,
                    }}
                  />
                  {wc.code}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notes */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Notas de diagnóstico / validación
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ej. Validado con multímetro en llave ON..."
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 resize-none"
          />
        </div>

        {/* Validated Switch */}
        <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
          <div className="flex items-center gap-2">
            <CheckCircle2
              className={`w-4 h-4 ${validated ? 'text-emerald-600' : 'text-slate-400'}`}
            />
            <div>
              <div className="text-xs font-semibold text-slate-800">
                Pin validado por mí
              </div>
              <div className="text-[11px] text-slate-500">
                Marca este pin como verificado en vehículo o banco
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={validated}
            onChange={(e) => setValidated(e.target.checked)}
            className="w-4 h-4 accent-emerald-600 cursor-pointer"
          />
        </label>

        {/* Actions */}
        {!readOnly && (
          <div className="pt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={async () => {
                setSaving(true);
                try {
                  await onClear(pin.id);
                } finally {
                  setSaving(false);
                }
              }}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-100 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              Limpiar pin
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
