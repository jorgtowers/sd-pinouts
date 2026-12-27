import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Languages,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import {
  getPinTypeMeta,
  parseWireColorSwatches,
  type PinTypeMeta,
} from '../constants/pinTypes';
import type {
  EcuConnector,
  VehicleDetail,
  WireColorDefinition,
  WireColorTranslation,
} from '../types';
import {
  downloadExcelTemplate,
  parseExcelPinoutsFile,
  type ParseExcelResult,
} from '../utils/excelPinouts';

interface ExcelImportModalProps {
  open: boolean;
  vehicle: VehicleDetail;
  pinTypes: PinTypeMeta[];
  pinTypeMap: Map<string, PinTypeMeta>;
  wireColors: WireColorDefinition[];
  wireColorMap: Map<string, WireColorDefinition>;
  wireTranslations: WireColorTranslation[];
  canManageColors: boolean;
  onQuickAddTranslation: (sourceTerm: string, targetCode: string) => Promise<void>;
  onOpenTranslatorModal: () => void;
  onClose: () => void;
  onConfirmImport: (payload: {
    items: ParseExcelResult['items'];
    overwriteEmpty: boolean;
  }) => Promise<void>;
}

export function ExcelImportModal({
  open,
  vehicle,
  pinTypes,
  pinTypeMap,
  wireColors,
  wireColorMap,
  wireTranslations,
  canManageColors,
  onQuickAddTranslation,
  onOpenTranslatorModal,
  onClose,
  onConfirmImport,
}: ExcelImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [templateScope, setTemplateScope] = useState<'ALL' | number>('ALL');
  const [includeCurrentData, setIncludeCurrentData] = useState(true);
  const [defaultConnectorId, setDefaultConnectorId] = useState<number | null>(
    vehicle.ecu_connectors[0]?.id ?? null
  );
  const [autoInferType, setAutoInferType] = useState(true);
  const [overwriteEmpty, setOverwriteEmpty] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParseExcelResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Quick inline mapping state for unrecognized color terms
  const [quickTargets, setQuickTargets] = useState<Record<string, string>>({});
  const [savingTerm, setSavingTerm] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDefaultConnectorId(vehicle.ecu_connectors[0]?.id ?? null);
    setSelectedFile(null);
    setParsed(null);
    setParseError(null);
  }, [open, vehicle.id]);

  // Re-parse automatically whenever file, options, wireColors, or wireTranslations change!
  useEffect(() => {
    if (!selectedFile) return;
    parseExcelPinoutsFile({
      file: selectedFile,
      connectors: vehicle.ecu_connectors,
      defaultConnectorId,
      pinTypes,
      wireColors,
      translations: wireTranslations,
      autoInferType,
    })
      .then((res) => {
        setParsed(res);
        setParseError(null);
      })
      .catch((err) => {
        setParsed(null);
        setParseError(err instanceof Error ? err.message : 'Error leyendo el archivo Excel');
      });
  }, [
    selectedFile,
    defaultConnectorId,
    autoInferType,
    vehicle.ecu_connectors,
    pinTypes,
    wireColors,
    wireTranslations,
  ]);

  if (!open) return null;

  const handleDownloadTemplate = () => {
    const targetConnectors: EcuConnector[] =
      templateScope === 'ALL'
        ? vehicle.ecu_connectors
        : vehicle.ecu_connectors.filter((c) => c.id === templateScope);
    if (targetConnectors.length === 0) return;

    downloadExcelTemplate({
      vehicle,
      connectors: targetConnectors,
      pinTypes,
      wireColors,
      translations: wireTranslations,
      includeCurrentData,
    });
  };

  const handleImport = async () => {
    if (!parsed || parsed.items.length === 0) return;
    setImporting(true);
    try {
      await onConfirmImport({
        items: parsed.items,
        overwriteEmpty,
      });
      onClose();
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Error al guardar los pines en la ECU');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Importar / Exportar Plantilla Excel (.xlsx)
              </h2>
              <p className="text-[11px] text-slate-500">
                {vehicle.make} {vehicle.model} {vehicle.year} · Traduce colores en español automáticamente y detecta pines libres (&ldquo;--&rdquo;)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canManageColors && (
              <button
                type="button"
                onClick={onOpenTranslatorModal}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-[11px] font-semibold hover:bg-indigo-100 cursor-pointer"
              >
                <Languages className="w-3.5 h-3.5" />
                Traductor ({wireTranslations.length})
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Step 1: Download Template Card */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-emerald-950">
                  1. Descarga la plantilla Excel lista para esta ECU
                </div>
                <p className="text-[11px] text-emerald-800/90 mt-0.5">
                  Acepta colores en código (<span className="font-mono-tech">BLK/WHT</span>) o en español (<span className="font-mono-tech">Negro/Blanco</span>, <span className="font-mono-tech">Verde claro con negra</span>). Si un pin dice <span className="font-mono-tech font-bold">--</span> se marca como <strong>Libre</strong>.
                </p>
              </div>
              <button
                type="button"
                disabled={vehicle.ecu_connectors.length === 0}
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar Plantilla (.xlsx)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-600">Alcance:</span>
                <select
                  value={templateScope}
                  onChange={(e) =>
                    setTemplateScope(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                  }
                  className="px-2.5 py-1 text-xs rounded-lg border border-emerald-200 bg-white"
                >
                  <option value="ALL">
                    Toda la ECU ({vehicle.ecu_connectors.length} conectores)
                  </option>
                  {vehicle.ecu_connectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      Solo {c.name} ({c.rows * c.cols} pines)
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCurrentData}
                  onChange={(e) => setIncludeCurrentData(e.target.checked)}
                  className="accent-emerald-700"
                />
                Incluir datos actuales de los pines ya documentados
              </label>
            </div>
          </div>

          {/* Step 2: Upload Excel / CSV */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5">
            <div>
              <div className="text-xs font-bold text-slate-900">
                2. Sube tu archivo Excel (.xlsx, .xls o .csv)
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Columnas base: <span className="font-mono-tech font-semibold">PIN, COLOR, FUNCION, DESCRIPCION</span>. Opcionales: <span className="font-mono-tech">CONECTOR, TIPO, VOLTAJE, CIRCUITO, CATEGORIA, SUBCATEGORIA, VALIDADO</span>.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Conector destino (si tu Excel no trae columna CONECTOR)
                </label>
                <select
                  value={defaultConnectorId ?? ''}
                  onChange={(e) =>
                    setDefaultConnectorId(e.target.value ? Number(e.target.value) : null)
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  {vehicle.ecu_connectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name} ({c.rows * c.cols} pines)
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-7 flex flex-col gap-1.5 text-[11px] text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoInferType}
                    onChange={(e) => setAutoInferType(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>
                    <strong>Auto-detectar color/tipo eléctrico</strong> si TIPO viene vacío (+12V, +5V, GND, Inyector, CAN, etc.)
                  </span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overwriteEmpty}
                    onChange={(e) => setOverwriteEmpty(e.target.checked)}
                    className="accent-slate-900"
                  />
                  <span>Sobreescribir campos existentes aunque vengan vacíos en el Excel</span>
                </label>
              </div>
            </div>

            {/* File Dropzone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) setSelectedFile(f);
              }}
              className="border-2 border-dashed border-slate-300 hover:border-slate-500 bg-slate-50/60 hover:bg-slate-50 rounded-xl p-5 text-center cursor-pointer transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setSelectedFile(f);
                  e.target.value = '';
                }}
              />
              <Upload className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
              <div className="text-xs font-semibold text-slate-800">
                {selectedFile
                  ? `Archivo cargado: ${selectedFile.name}`
                  : 'Haz clic o arrastra tu archivo Excel (.xlsx / .csv) aquí'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Valida y traduce automáticamente los colores en español antes de importar
              </div>
            </div>

            {parseError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{parseError}</span>
              </div>
            )}

            {/* Preview & Validation Summary */}
            {parsed && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {parsed.items.length} pin(es) listos
                  </span>
                  {parsed.translatedCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold">
                      <Languages className="w-3.5 h-3.5" />
                      {parsed.translatedCount} color(es) traducidos
                    </span>
                  )}
                  {parsed.freePinsCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
                      {parsed.freePinsCount} pin(es) libres (--)
                    </span>
                  )}
                  {parsed.skippedEmpty > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500">
                      {parsed.skippedEmpty} fila(s) vacías omitidas
                    </span>
                  )}
                  {parsed.unrecognizedTerms.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {parsed.unrecognizedTerms.length} color(es) sin traducir
                    </span>
                  )}
                </div>

                {/* Inline Quick Color Translator for Unrecognized Spanish/Manual Colors */}
                {parsed.unrecognizedTerms.length > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 space-y-2.5">
                    <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      Colores en tu Excel que no están en la tabla de traducciones:
                    </div>
                    <p className="text-[11px] text-amber-900">
                      Asigna su equivalencia aquí mismo para guardarlos en PostgreSQL y traducir tu archivo al instante (o déjalos así para importarlos tal cual).
                    </p>
                    <div className="space-y-1.5">
                      {parsed.unrecognizedTerms.map((term) => (
                        <div
                          key={term}
                          className="flex flex-wrap items-center gap-2 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs"
                        >
                          <span className="font-mono-tech font-bold text-amber-900 min-w-[110px]">
                            {term}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          <select
                            value={quickTargets[term] ?? wireColors[0]?.code ?? 'BLK'}
                            onChange={(e) =>
                              setQuickTargets((prev) => ({ ...prev, [term]: e.target.value }))
                            }
                            className="px-2 py-1 text-xs font-mono-tech rounded border border-slate-200 bg-white"
                          >
                            {wireColors.map((wc) => (
                              <option key={wc.id} value={wc.code}>
                                {wc.code} — {wc.name}
                              </option>
                            ))}
                          </select>
                          {canManageColors && (
                            <button
                              type="button"
                              disabled={savingTerm === term}
                              onClick={async () => {
                                const tgt = quickTargets[term] ?? wireColors[0]?.code ?? 'BLK';
                                setSavingTerm(term);
                                try {
                                  await onQuickAddTranslation(term, tgt);
                                } finally {
                                  setSavingTerm(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              {savingTerm === term ? 'Guardando...' : 'Guardar traducción'}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {parsed.warnings.filter((w) => !w.includes('tabla de traducciones')).length > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 max-h-24 overflow-y-auto space-y-0.5">
                    {parsed.warnings
                      .filter((w) => !w.includes('tabla de traducciones'))
                      .slice(0, 12)
                      .map((w, i) => (
                        <div key={i}>• {w}</div>
                      ))}
                  </div>
                )}

                {parsed.items.length > 0 && (
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="max-h-56 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] text-slate-500 uppercase sticky top-0">
                          <tr>
                            <th className="px-2.5 py-2">Pin ECU</th>
                            <th className="px-2.5 py-2">Tipo</th>
                            <th className="px-2.5 py-2">Color Cable (Validado / Traducido)</th>
                            <th className="px-2.5 py-2">Función</th>
                            <th className="px-2.5 py-2">Descripción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {parsed.items.slice(0, 80).map((it, idx) => {
                            const meta = it.pin_type
                              ? getPinTypeMeta(it.pin_type, pinTypeMap)
                              : null;
                            const sw = parseWireColorSwatches(it.wire_color, wireColorMap);
                            return (
                              <tr
                                key={`${it.ecu_connector_id}-${it.pin_label}-${idx}`}
                                className={it.is_free_pin ? 'bg-slate-50/60 text-slate-400' : ''}
                              >
                                <td className="px-2.5 py-1.5 font-mono-tech font-bold text-slate-900 whitespace-nowrap">
                                  {it.connectorCode}-{it.pin_label}
                                </td>
                                <td className="px-2.5 py-1.5 whitespace-nowrap">
                                  {it.is_free_pin ? (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 font-mono-tech text-[10px] font-bold">
                                      LIBRE
                                    </span>
                                  ) : meta ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                                      <span
                                        className="w-2.5 h-2.5 rounded-xs"
                                        style={{ backgroundColor: meta.solidHex }}
                                      />
                                      {meta.shortLabel}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">Mantener</span>
                                  )}
                                </td>
                                <td className="px-2.5 py-1.5">
                                  {it.wire_status === 'free' ? (
                                    <span className="text-[11px] text-slate-400 font-mono-tech">
                                      -- → Libre
                                    </span>
                                  ) : it.wire_color ? (
                                    <div className="flex items-center gap-1.5 flex-wrap">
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
                                      <span className="font-mono-tech font-bold text-slate-800">
                                        {it.wire_color}
                                      </span>
                                      {it.wire_status === 'translated' && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                          de &ldquo;{it.raw_wire_color}&rdquo;
                                        </span>
                                      )}
                                      {it.wire_status === 'unknown' && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                                          Sin traducir
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="px-2.5 py-1.5 font-medium text-slate-800">
                                  {it.is_free_pin ? (
                                    <span className="italic text-slate-400">Pin sin uso</span>
                                  ) : (
                                    it.function_label || '—'
                                  )}
                                </td>
                                <td className="px-2.5 py-1.5 text-slate-500 max-w-[200px] truncate">
                                  {it.notes || '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {parsed.items.length > 80 && (
                      <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
                        Mostrando primeros 80 de {parsed.items.length} pines listos para importar.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200/70 cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={!parsed || parsed.items.length === 0 || importing}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {importing
              ? 'Importando pines...'
              : `Importar ${parsed?.items.length ?? 0} pin(es) a la ECU`}
          </button>
        </div>
      </div>
    </div>
  );
}
