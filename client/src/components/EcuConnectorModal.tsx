import { useEffect, useState } from 'react';
import { CheckCircle2, Save, X } from 'lucide-react';
import { SHELL_COLORS } from '../constants/pinTypes';
import type {
  EcuConnector,
  NumberingDirection,
  NumberingType,
  ShellColorKey,
} from '../types';
import { previewPinLabel } from '../utils/pinGrid';

interface EcuConnectorModalProps {
  open: boolean;
  initial?: EcuConnector | null;
  existingCodes?: string[];
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    code: string;
    shell_color: ShellColorKey;
    rows: number;
    cols: number;
    numbering_type: NumberingType;
    numbering_direction: NumberingDirection;
    notes: string;
    validated: boolean;
  }) => Promise<void>;
}

export function EcuConnectorModal({
  open,
  initial,
  existingCodes = [],
  onClose,
  onSubmit,
}: EcuConnectorModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [shellColor, setShellColor] = useState<ShellColorKey>('blue');
  const [rows, setRows] = useState(2);
  const [cols, setCols] = useState(40);
  const [numberingType, setNumberingType] = useState<NumberingType>('numeric');
  const [numberingDirection, setNumberingDirection] =
    useState<NumberingDirection>('row_ltr');
  const [notes, setNotes] = useState('');
  const [validated, setValidated] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setName(initial.name);
      setCode(initial.code);
      setShellColor(initial.shell_color);
      setRows(initial.rows);
      setCols(initial.cols);
      setNumberingType(initial.numbering_type);
      setNumberingDirection(initial.numbering_direction);
      setNotes(initial.notes || '');
      setValidated(Boolean(initial.validated));
    } else {
      const used = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
      let nextNum = 1;
      while (used.has(`C${nextNum}`)) nextNum += 1;
      const nextCode = `C${nextNum}`;
      setName(`${nextCode} - Conector`);
      setCode(nextCode);
      setShellColor(nextNum === 1 ? 'blue' : nextNum === 2 ? 'red' : nextNum === 3 ? 'gray' : 'black');
      setRows(2);
      setCols(40);
      setNumberingType('numeric');
      setNumberingDirection('row_ltr');
      setNotes('');
      setValidated(false);
    }
  }, [open, initial, existingCodes]);

  if (!open) return null;

  const totalPins = rows * cols;
  const firstPin = previewPinLabel(0, 0, rows, cols, numberingType, numberingDirection);
  const topEndPin = previewPinLabel(0, cols - 1, rows, cols, numberingType, numberingDirection);
  const bottomStartPin = previewPinLabel(rows - 1, 0, rows, cols, numberingType, numberingDirection);
  const lastPin = previewPinLabel(rows - 1, cols - 1, rows, cols, numberingType, numberingDirection);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        shell_color: shellColor,
        rows: Number(rows),
        cols: Number(cols),
        numbering_type: numberingType,
        numbering_direction: numberingDirection,
        notes: notes.trim(),
        validated,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            {initial ? 'Configurar conector de ECU' : 'Agregar conector de ECU'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre del Conector *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. C1 - Conector Azul"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Código *
              </label>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Ej. C1"
                className="w-full px-3 py-2 text-xs font-mono-tech uppercase rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          {/* Shell Color */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Color de carcasa del conector
            </label>
            <div className="flex flex-wrap gap-1.5">
              {Object.values(SHELL_COLORS).map((sc) => (
                <button
                  key={sc.key}
                  type="button"
                  onClick={() => setShellColor(sc.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    shellColor === sc.key
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-black/20"
                    style={{ backgroundColor: sc.hex }}
                  />
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid Dimensions */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Filas (1 - 20)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={rows}
                onChange={(e) => setRows(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Columnas (1 - 60)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={cols}
                onChange={(e) => setCols(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
                className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200"
              />
            </div>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400">Presets:</span>
            {[
              { label: '80 pines (2×40)', r: 2, c: 40 },
              { label: '60 pines (3×20)', r: 3, c: 20 },
              { label: '48 pines (3×16)', r: 3, c: 16 },
              { label: '32 pines (2×16)', r: 2, c: 16 },
              { label: '24 pines (2×12)', r: 2, c: 12 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setRows(p.r);
                  setCols(p.c);
                }}
                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Numbering options */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Numeración
              </label>
              <select
                value={numberingType}
                onChange={(e) => setNumberingType(e.target.value as NumberingType)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
              >
                <option value="numeric">Números (1, 2, 3...)</option>
                <option value="alpha">Letras (A, B, C...)</option>
                <option value="alphanumeric">Alfanumérico (A1, A2, B1...)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dirección (Vista ECU)
              </label>
              <select
                value={numberingDirection}
                onChange={(e) => setNumberingDirection(e.target.value as NumberingDirection)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
              >
                <option value="row_ltr">Filas Izq → Der (1 arriba izq)</option>
                <option value="row_rtl">Filas Der → Izq (1 arriba der)</option>
                <option value="col_ttb">Columnas Arriba → Abajo</option>
              </select>
            </div>
          </div>

          {/* Live layout preview */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
            <div className="font-semibold text-slate-700 mb-1">
              Vista previa de distribución ({totalPins} pines)
            </div>
            <div className="font-mono-tech text-[11px] text-slate-600 flex justify-between">
              <span>Fila 1: [{firstPin} → … → {topEndPin}]</span>
              {rows > 1 && (
                <span>Fila {rows}: [{bottomStartPin} → … → {lastPin}]</span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Notas
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Conector principal azul del PCM"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
          </div>

          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`w-4 h-4 ${validated ? 'text-emerald-600' : 'text-slate-400'}`}
              />
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  Conector validado por mí
                </div>
                <div className="text-[11px] text-slate-500">
                  Marca este conector de la ECU como verificado en vehículo o banco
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

          <div className="flex justify-end gap-2 pt-2">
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
              {saving ? 'Guardando...' : initial ? 'Actualizar conector' : 'Crear conector'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
