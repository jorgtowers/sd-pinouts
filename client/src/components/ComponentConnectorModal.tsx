import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Save, X } from 'lucide-react';
import { COMPONENT_ACCENT_PRESETS, type PinTypeMeta } from '../constants/pinTypes';
import type {
  ComponentConnector,
  EcuConnector,
  PinTypeKey,
  WireColorDefinition,
} from '../types';
import { indexToAlpha } from '../utils/pinGrid';

interface DraftPin {
  row_index: number;
  col_index: number;
  pin_label: string;
  ecu_pin_id: number | null;
  pin_type: PinTypeKey;
  function_label: string;
  wire_color: string;
  voltage_note: string;
  notes: string;
}

interface ComponentConnectorModalProps {
  open: boolean;
  initial?: ComponentConnector | null;
  ecuConnectors: EcuConnector[];
  pinTypes: PinTypeMeta[];
  wireColors: WireColorDefinition[];
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    code: string;
    accent_color: string;
    rows: number;
    cols: number;
    numbering_type: 'alpha' | 'numeric';
    notes: string;
    validated: boolean;
    pins: DraftPin[];
  }) => Promise<void>;
}

function buildDraftPins(
  rows: number,
  cols: number,
  numberingType: 'alpha' | 'numeric',
  existing: DraftPin[]
): DraftPin[] {
  const byPos = new Map<string, DraftPin>();
  for (const p of existing) byPos.set(`${p.row_index}-${p.col_index}`, p);

  const list: DraftPin[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seq = r * cols + c;
      const autoLabel = numberingType === 'alpha' ? indexToAlpha(seq) : String(seq + 1);
      const prev = byPos.get(`${r}-${c}`);
      list.push({
        row_index: r,
        col_index: c,
        pin_label: prev?.pin_label || autoLabel,
        ecu_pin_id: prev?.ecu_pin_id ?? null,
        pin_type: prev?.pin_type ?? 'signal',
        function_label: prev?.function_label ?? '',
        wire_color: prev?.wire_color ?? '',
        voltage_note: prev?.voltage_note ?? '',
        notes: prev?.notes ?? '',
      });
    }
  }
  return list;
}

export function ComponentConnectorModal({
  open,
  initial,
  ecuConnectors,
  pinTypes,
  wireColors,
  onClose,
  onSubmit,
}: ComponentConnectorModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [accentColor, setAccentColor] = useState('#0EA5E9');
  const [rows, setRows] = useState(1);
  const [cols, setCols] = useState(3);
  const [numberingType, setNumberingType] = useState<'alpha' | 'numeric'>('alpha');
  const [notes, setNotes] = useState('');
  const [validated, setValidated] = useState(false);
  const [pins, setPins] = useState<DraftPin[]>([]);
  const [saving, setSaving] = useState(false);

  const ecuPinOptions = useMemo(() => {
    return ecuConnectors.map((conn) => ({
      connector: conn,
      pins: conn.pins,
    }));
  }, [ecuConnectors]);

  const ecuPinById = useMemo(() => {
    const map = new Map<number, (typeof ecuConnectors)[number]['pins'][number]>();
    for (const c of ecuConnectors) {
      for (const p of c.pins) map.set(p.id, p);
    }
    return map;
  }, [ecuConnectors]);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setName(initial.name);
      setCode(initial.code);
      setAccentColor(initial.accent_color || '#0EA5E9');
      setRows(initial.rows);
      setCols(initial.cols);
      setNumberingType(initial.numbering_type);
      setNotes(initial.notes || '');
      setValidated(Boolean(initial.validated));
      setPins(
        buildDraftPins(
          initial.rows,
          initial.cols,
          initial.numbering_type,
          initial.pins.map((p) => ({
            row_index: p.row_index,
            col_index: p.col_index,
            pin_label: p.pin_label,
            ecu_pin_id: p.ecu_pin_id,
            pin_type: p.pin_type,
            function_label: p.function_label,
            wire_color: p.wire_color,
            voltage_note: p.voltage_note,
            notes: p.notes,
          }))
        )
      );
    } else {
      setName('');
      setCode('');
      setAccentColor('#0EA5E9');
      setRows(1);
      setCols(3);
      setNumberingType('alpha');
      setNotes('');
      setValidated(false);
      setPins(buildDraftPins(1, 3, 'alpha', []));
    }
  }, [open, initial]);

  const handleResize = (
    newRows: number,
    newCols: number,
    newNumType: 'alpha' | 'numeric',
    relabel = false
  ) => {
    const r = Math.max(1, Math.min(8, newRows));
    const c = Math.max(1, Math.min(16, newCols));
    setRows(r);
    setCols(c);
    setNumberingType(newNumType);
    setPins((prev) => {
      const cleaned = relabel ? prev.map((p) => ({ ...p, pin_label: '' })) : prev;
      return buildDraftPins(r, c, newNumType, cleaned);
    });
  };

  if (!open) return null;

  const updatePin = (idx: number, patch: Partial<DraftPin>) => {
    setPins((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        accent_color: accentColor,
        rows,
        cols,
        numbering_type: numberingType,
        notes: notes.trim(),
        validated,
        pins,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {initial
                ? `Editar conector ${initial.code}`
                : 'Nuevo conector externo (Sensor / Actuador)'}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Define las cavidades del conector (números o letras) y vincula cada pin con su pin correspondiente en la ECU.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-12 gap-3">
            <div className="col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre del Componente *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Sensor CKP (Cigüeñal)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Código *
              </label>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="CKP"
                className="w-full px-3 py-2 text-xs font-mono-tech uppercase rounded-lg border border-slate-200"
              />
            </div>
            <div className="col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Filas</label>
              <input
                type="number"
                min={1}
                max={8}
                value={rows}
                onChange={(e) => handleResize(Number(e.target.value) || 1, cols, numberingType)}
                className="w-full px-2 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
              />
            </div>
            <div className="col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cols</label>
              <input
                type="number"
                min={1}
                max={16}
                value={cols}
                onChange={(e) => handleResize(rows, Number(e.target.value) || 1, numberingType)}
                className="w-full px-2 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
              />
            </div>
            <div className="col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Numeración
              </label>
              <select
                value={numberingType}
                onChange={(e) =>
                  handleResize(rows, cols, e.target.value as 'alpha' | 'numeric', true)
                }
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white"
              >
                <option value="alpha">Letras (A, B, C...)</option>
                <option value="numeric">Números (1, 2, 3...)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-3 items-end">
            <div className="col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Color de resaltado en ECU
              </label>
              <div className="flex items-center gap-1.5">
                {COMPONENT_ACCENT_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAccentColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                      accentColor === hex
                        ? 'ring-2 ring-offset-2 ring-slate-900 scale-110'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Notas del conector
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ubicación física, tipo de señal, notas de prueba..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div className="col-span-2">
              <label className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={validated}
                  onChange={(e) => setValidated(e.target.checked)}
                  className="accent-emerald-600 cursor-pointer"
                />
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${validated ? 'text-emerald-600' : 'text-slate-400'}`}
                />
                Validado
              </label>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">
                Pines del conector y relación con la ECU ({pins.length} pines)
              </span>
              <span className="text-[11px] text-slate-500">
                Al vincular un pin de la ECU, se heredan automáticamente su tipo, cable y función si están vacíos.
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <tr>
                    <th className="px-2.5 py-2 w-16">Pin</th>
                    <th className="px-2.5 py-2 w-52">Pin ECU Relacionado</th>
                    <th className="px-2.5 py-2 w-32">Tipo</th>
                    <th className="px-2.5 py-2">Función / Leyenda</th>
                    <th className="px-2.5 py-2 w-24">Cable</th>
                    <th className="px-2.5 py-2 w-24">Voltaje</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pins.map((p, idx) => (
                    <tr key={`${p.row_index}-${p.col_index}`}>
                      <td className="px-2.5 py-1.5">
                        <input
                          value={p.pin_label}
                          onChange={(e) => updatePin(idx, { pin_label: e.target.value })}
                          className="w-12 px-2 py-1 text-xs font-mono-tech font-bold text-center rounded border border-slate-200"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <select
                          value={p.ecu_pin_id ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            const ecuPin = val ? ecuPinById.get(val) : undefined;
                            updatePin(idx, {
                              ecu_pin_id: val,
                              ...(ecuPin
                                ? {
                                    pin_type:
                                      ecuPin.pin_type !== 'unused' ? ecuPin.pin_type : p.pin_type,
                                    function_label: p.function_label || ecuPin.function_label,
                                    wire_color: p.wire_color || ecuPin.wire_color,
                                    voltage_note: p.voltage_note || ecuPin.voltage_note,
                                  }
                                : {}),
                            });
                          }}
                          className="w-full px-2 py-1 text-xs font-mono-tech rounded border border-slate-200 bg-white"
                        >
                          <option value="">— Externo / Sin enlace ECU —</option>
                          {ecuPinOptions.map(({ connector, pins: cPins }) => (
                            <optgroup key={connector.id} label={connector.name}>
                              {cPins.map((ep) => (
                                <option key={ep.id} value={ep.id}>
                                  {connector.code} · Pin {ep.pin_label}
                                  {ep.function_label ? ` — ${ep.function_label}` : ''}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <select
                          value={p.pin_type}
                          onChange={(e) => updatePin(idx, { pin_type: e.target.value })}
                          className="w-full px-2 py-1 text-xs rounded border border-slate-200 bg-white"
                        >
                          {pinTypes.map((m) => (
                            <option key={m.key} value={m.key}>
                              {m.shortLabel} — {m.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          value={p.function_label}
                          onChange={(e) => updatePin(idx, { function_label: e.target.value })}
                          placeholder="Ej. Señal 3X CKP"
                          className="w-full px-2 py-1 text-xs rounded border border-slate-200"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          list="comp-wire-colors-list"
                          value={p.wire_color}
                          onChange={(e) => updatePin(idx, { wire_color: e.target.value })}
                          placeholder="YEL"
                          className="w-full px-2 py-1 text-xs font-mono-tech uppercase rounded border border-slate-200"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          value={p.voltage_note}
                          onChange={(e) => updatePin(idx, { voltage_note: e.target.value })}
                          placeholder="+12V / 5V"
                          className="w-full px-2 py-1 text-xs font-mono-tech rounded border border-slate-200"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <datalist id="comp-wire-colors-list">
                {wireColors.map((wc) => (
                  <option key={wc.id} value={wc.code}>
                    {wc.name}
                  </option>
                ))}
              </datalist>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : initial ? 'Guardar conector' : 'Crear conector'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
