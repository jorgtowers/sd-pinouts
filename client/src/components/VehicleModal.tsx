import { useEffect, useState } from 'react';
import { X, Save } from 'lucide-react';
import type { ValidationStatus, VehicleSummary } from '../types';

interface VehicleModalProps {
  open: boolean;
  initial?: VehicleSummary | null;
  onClose: () => void;
  onSubmit: (data: {
    make: string;
    model: string;
    year: number;
    engine: string;
    ecu_code: string;
    validation_status: ValidationStatus;
    notes: string;
  }) => Promise<void>;
}

export function VehicleModal({ open, initial, onClose, onSubmit }: VehicleModalProps) {
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [engine, setEngine] = useState('');
  const [ecuCode, setEcuCode] = useState('');
  const [status, setStatus] = useState<ValidationStatus>('en_progreso');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setMake(initial.make);
      setModel(initial.model);
      setYear(initial.year);
      setEngine(initial.engine || '');
      setEcuCode(initial.ecu_code || '');
      setStatus(initial.validation_status || 'en_progreso');
      setNotes(initial.notes || '');
    } else {
      setMake('');
      setModel('');
      setYear(2005);
      setEngine('');
      setEcuCode('');
      setStatus('en_progreso');
      setNotes('');
    }
  }, [open, initial]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!make.trim() || !model.trim()) return;
    setSaving(true);
    try {
      await onSubmit({
        make: make.trim(),
        model: model.trim(),
        year: Number(year),
        engine: engine.trim(),
        ecu_code: ecuCode.trim(),
        validation_status: status,
        notes: notes.trim(),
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
            {initial ? 'Editar vehículo' : 'Registrar nuevo vehículo / ECU'}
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
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Marca *
              </label>
              <input
                required
                value={make}
                onChange={(e) => setMake(e.target.value)}
                placeholder="Ej. Chevrolet"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Modelo *
              </label>
              <input
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Ej. Blazer"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Año *
              </label>
              <input
                required
                type="number"
                min={1970}
                max={2035}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Motor
              </label>
              <input
                value={engine}
                onChange={(e) => setEngine(e.target.value)}
                placeholder="Ej. 4.3L V6 Vortec"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Código / Referencia ECU
              </label>
              <input
                value={ecuCode}
                onChange={(e) => setEcuCode(e.target.value)}
                placeholder="Ej. GM PCM 12200411"
                className="w-full px-3 py-2 text-xs font-mono-tech rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Estado de documentación
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['borrador', 'Borrador'],
                  ['en_progreso', 'En validación'],
                  ['validado', 'Validado'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStatus(val)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                    status === val
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Notas generales
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Notas de arnés, ubicación de PCM, observaciones de pruebas..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15 resize-none"
            />
          </div>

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
              {saving ? 'Guardando...' : initial ? 'Guardar vehículo' : 'Crear vehículo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
