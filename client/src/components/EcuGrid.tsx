import { useMemo } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  CircleDashed,
  Pencil,
  Trash2,
  Sparkles,
} from 'lucide-react';
import {
  SHELL_COLORS,
  getPinTypeMeta,
  parseWireColorSwatches,
  type PinTypeMeta,
} from '../constants/pinTypes';
import type {
  ActiveGroupHighlight,
  ComponentConnector,
  EcuConnector,
  EcuPin,
  PinTypeKey,
  WireColorDefinition,
} from '../types';
import { buildGridMatrix } from '../utils/pinGrid';

export type CellDensity = 'compact' | 'normal' | 'large';

interface EcuGridProps {
  connector: EcuConnector;
  mirrored: boolean;
  density: CellDensity;
  pinTypeMap: Map<string, PinTypeMeta>;
  wireColorMap: Map<string, WireColorDefinition>;
  activeHighlight: ActiveGroupHighlight | null;
  allComponents: ComponentConnector[];
  activeTypeFilter: PinTypeKey | null;
  selectedPinId: number | null;
  brushType: PinTypeKey | null;
  pasteModeActive: boolean;
  canEdit: boolean;
  monochrome?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onToggleValidated?: (connector: EcuConnector) => void;
  onPinClick: (pin: EcuPin) => void;
  onEditConnector: (connector: EcuConnector) => void;
  onDeleteConnector: (connector: EcuConnector) => void;
}

export function EcuGrid({
  connector,
  mirrored,
  density,
  pinTypeMap,
  wireColorMap,
  activeHighlight,
  allComponents,
  activeTypeFilter,
  selectedPinId,
  brushType,
  pasteModeActive,
  canEdit,
  monochrome = false,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
  onToggleValidated,
  onPinClick,
  onEditConnector,
  onDeleteConnector,
}: EcuGridProps) {
  const shell = monochrome
    ? {
        label: SHELL_COLORS[connector.shell_color]?.label ?? 'Neutro',
        hex: '#475569',
        frameBg: '#F8FAFC',
        frameBorder: '#CBD5E1',
        badgeBg: '#E2E8F0',
        badgeText: '#1E293B',
      }
    : SHELL_COLORS[connector.shell_color] ?? SHELL_COLORS.blue;

  const matrix = useMemo(
    () => buildGridMatrix(connector.rows, connector.cols, connector.pins, mirrored),
    [connector.rows, connector.cols, connector.pins, mirrored]
  );

  // Map ecu_pin_id -> list of component codes linked to it (for subtle dot / tooltip)
  const linkedComponentsMap = useMemo(() => {
    const map = new Map<number, Array<{ code: string; pinLabel: string; color: string }>>();
    for (const comp of allComponents) {
      for (const cp of comp.pins) {
        if (!cp.ecu_pin_id) continue;
        const arr = map.get(cp.ecu_pin_id) ?? [];
        arr.push({ code: comp.code, pinLabel: cp.pin_label, color: comp.accent_color });
        map.set(cp.ecu_pin_id, arr);
      }
    }
    return map;
  }, [allComponents]);

  // Illuminated pins on THIS connector for the active highlight (component, category, circuit, or search)
  const illuminatedOnThisConnector = useMemo(() => {
    if (!activeHighlight) return [];
    const results: Array<{ ecuPin: EcuPin; badge: string }> = [];
    for (const pin of connector.pins) {
      const badge = activeHighlight.pinBadges.get(pin.id);
      if (badge !== undefined) results.push({ ecuPin: pin, badge });
    }
    return results;
  }, [activeHighlight, connector.pins]);

  const configuredCount = useMemo(
    () => connector.pins.filter((p) => p.pin_type !== 'unused').length,
    [connector.pins]
  );
  const validatedCount = useMemo(
    () => connector.pins.filter((p) => p.validated).length,
    [connector.pins]
  );

  const cellSizeClass =
    density === 'compact'
      ? 'w-8 h-11 text-[10px]'
      : density === 'large'
        ? 'w-14 h-16 text-xs'
        : 'w-10 h-13 text-[11px]';

  const topLeftLabel = matrix[0]?.[0]?.pin_label ?? '';
  const topRightLabel = matrix[0]?.[connector.cols - 1]?.pin_label ?? '';
  const bottomLeftLabel = matrix[connector.rows - 1]?.[0]?.pin_label ?? '';
  const bottomRightLabel = matrix[connector.rows - 1]?.[connector.cols - 1]?.pin_label ?? '';

  return (
    <section
      className="rounded-2xl border-2 bg-white shadow-xs overflow-hidden transition-all"
      style={{ borderColor: shell.frameBorder }}
    >
      {/* Connector Header */}
      <div
        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b"
        style={{ backgroundColor: shell.frameBg, borderColor: `${shell.frameBorder}40` }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-3 h-8 rounded-full shrink-0"
            style={{ backgroundColor: shell.hex }}
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900">{connector.name}</h3>
              <span
                className="font-mono-tech text-[11px] font-semibold px-2 py-0.5 rounded-md"
                style={{ backgroundColor: shell.badgeBg, color: shell.badgeText }}
              >
                {connector.rows * connector.cols} pines · {connector.rows}×{connector.cols}
              </span>
              {canEdit && onToggleValidated ? (
                <button
                  type="button"
                  onClick={() => onToggleValidated(connector)}
                  title={
                    connector.validated
                      ? 'Conector validado (clic para cambiar a sin validar)'
                      : 'Sin validar (clic para marcar este conector como validado)'
                  }
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                    connector.validated
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-white/80 border-slate-300 text-slate-500 hover:bg-white hover:text-slate-800'
                  }`}
                >
                  {connector.validated ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <CircleDashed className="w-3 h-3 text-slate-400" />
                  )}
                  {connector.validated ? 'Validado' : 'Sin validar'}
                </button>
              ) : (
                connector.validated && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-700">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Validado
                  </span>
                )
              )}
              {activeHighlight && illuminatedOnThisConnector.length > 0 && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full text-white"
                  style={{ backgroundColor: activeHighlight.accentColor }}
                >
                  <Sparkles className="w-3 h-3" />
                  {illuminatedOnThisConnector.length} pin(es) · {activeHighlight.title}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {configuredCount} documentados · {validatedCount} validados
              {connector.notes ? ` · ${connector.notes}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono-tech font-semibold border ${
              mirrored
                ? 'bg-violet-50 border-violet-300 text-violet-800'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            {mirrored ? (
              <>
                <ArrowLeftRight className="w-3.5 h-3.5 text-violet-600" />
                ESPEJO · CONECTOR ({topLeftLabel} ← {topRightLabel})
              </>
            ) : (
              <>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                PINOUT ECU ({topLeftLabel} → {topRightLabel})
              </>
            )}
          </div>

          {canEdit && (
            <>
              {(onMoveUp || onMoveDown) && (
                <div className="inline-flex items-center rounded-lg border border-slate-200/90 bg-white/80 p-0.5">
                  <button
                    type="button"
                    disabled={!canMoveUp}
                    onClick={onMoveUp}
                    title="Subir este conector"
                    className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canMoveDown}
                    onClick={onMoveDown}
                    title="Bajar este conector"
                    className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => onEditConnector(connector)}
                title="Configurar filas, columnas, color y numeración"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/80 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteConnector(connector)}
                title="Eliminar conector de la ECU"
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Pin Matrix Canvas */}
      <div className="p-4 bg-white">
        <div className="ecu-scroll overflow-x-auto pb-2">
          <div className="inline-block min-w-max">
            <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="flex flex-col gap-1">
                {matrix.map((row, rIdx) => (
                  <div key={rIdx} className="flex items-center gap-1">
                    {row.map((pin, cIdx) => {
                      if (!pin) {
                        return (
                          <div
                            key={`empty-${rIdx}-${cIdx}`}
                            className={`${cellSizeClass} rounded-md border border-dashed border-slate-200`}
                          />
                        );
                      }

                      const meta = getPinTypeMeta(pin.pin_type, pinTypeMap);
                      const highlightBadge = activeHighlight?.pinBadges.get(pin.id);
                      const isIlluminated = highlightBadge !== undefined;
                      const isDimmedByHighlight = Boolean(activeHighlight && !isIlluminated);
                      const isDimmedByType = Boolean(
                        !activeHighlight && activeTypeFilter && pin.pin_type !== activeTypeFilter
                      );
                      const isDimmed = isDimmedByHighlight || isDimmedByType;
                      const isSelected = selectedPinId === pin.id;
                      const wire = parseWireColorSwatches(pin.wire_color, wireColorMap);
                      const linkedList = linkedComponentsMap.get(pin.id) ?? [];

                      const tooltipLines = [
                        `${connector.code} · Pin ${pin.pin_label} (${meta.label})`,
                        pin.category
                          ? `Categoría: ${pin.category}${pin.subcategory ? ` / ${pin.subcategory}` : ''}`
                          : '',
                        pin.function_label ? `Función: ${pin.function_label}` : '',
                        pin.voltage_note ? `Voltaje: ${pin.voltage_note}` : '',
                        pin.wire_color ? `Cable: ${pin.wire_color}` : '',
                        pin.circuit_code ? `Circuito: ${pin.circuit_code}` : '',
                        linkedList.length > 0
                          ? `Conectores: ${linkedList.map((l) => `${l.code}-${l.pinLabel}`).join(', ')}`
                          : '',
                        pin.validated ? '✓ Validado' : '',
                      ].filter(Boolean);

                      const cellBg = monochrome
                        ? pin.pin_type === 'unused'
                          ? '#FFFFFF'
                          : '#F1F5F9'
                        : meta.bgHex;
                      const cellBorder = isIlluminated
                        ? monochrome
                          ? '#0F172A'
                          : activeHighlight!.accentColor
                        : isSelected
                          ? '#0F172A'
                          : monochrome
                            ? pin.pin_type === 'unused'
                              ? '#E2E8F0'
                              : '#64748B'
                            : meta.borderHex;
                      const cellText = monochrome
                        ? pin.pin_type === 'unused'
                          ? '#94A3B8'
                          : '#0F172A'
                        : meta.textHex;
                      const glowHex = monochrome
                        ? '#0F172A'
                        : activeHighlight?.accentColor ?? '#0EA5E9';

                      return (
                        <button
                          key={pin.id}
                          type="button"
                          onClick={() => onPinClick(pin)}
                          title={tooltipLines.join('\n')}
                          style={
                            {
                              backgroundColor: cellBg,
                              borderColor: cellBorder,
                              color: cellText,
                              '--glow-color': glowHex,
                            } as React.CSSProperties
                          }
                          className={`${cellSizeClass} relative rounded-md border flex flex-col items-center justify-between py-1 px-0.5 transition-all select-none ${
                            pasteModeActive
                              ? 'cursor-copy'
                              : brushType
                                ? 'cursor-crosshair'
                                : 'cursor-pointer'
                          } ${
                            isIlluminated
                              ? 'pin-illuminated z-20 scale-105 border-2'
                              : isSelected
                                ? 'ring-2 ring-slate-900 z-10 scale-105'
                                : 'hover:scale-105 hover:z-10'
                          } ${isDimmed ? 'opacity-25 hover:opacity-85' : 'opacity-100'}`}
                        >
                          {/* Top color accent bar */}
                          {!monochrome && pin.pin_type !== 'unused' && !meta.isDarkSurface && (
                            <span
                              className="w-full h-1 rounded-full shrink-0"
                              style={{ backgroundColor: meta.solidHex }}
                            />
                          )}

                          {/* Pin Number / Letter */}
                          <span className="font-mono-tech font-bold leading-none">
                            {pin.pin_label}
                          </span>

                          {/* Bottom tag */}
                          {isIlluminated && highlightBadge ? (
                            <span
                              className="text-[7.5px] font-bold leading-none px-1 py-0.5 rounded-xs text-white truncate max-w-full"
                              style={{
                                backgroundColor: monochrome
                                  ? '#0F172A'
                                  : activeHighlight!.accentColor,
                              }}
                            >
                              {highlightBadge}
                            </span>
                          ) : density === 'large' && pin.function_label ? (
                            <span className="text-[8px] leading-tight truncate max-w-full opacity-90 px-0.5">
                              {pin.function_label}
                            </span>
                          ) : pin.pin_type !== 'unused' ? (
                            <span className="text-[7.5px] font-semibold leading-none opacity-80 truncate max-w-full">
                              {meta.shortLabel}
                            </span>
                          ) : (
                            <span className="h-2" />
                          )}

                          {/* Wire color micro-dot (top-right) — hidden in monochrome basic tier */}
                          {!monochrome && wire && (
                            <span
                              className="w-2 h-2 rounded-full border border-black/25 absolute -top-0.5 -right-0.5"
                              style={{
                                background: wire.stripe
                                  ? `linear-gradient(135deg, ${wire.primary} 50%, ${wire.stripe} 50%)`
                                  : wire.primary,
                              }}
                            />
                          )}

                          {/* Validated micro-check (top-left) */}
                          {pin.validated && (
                            <span
                              className={`w-2.5 h-2.5 rounded-full text-white flex items-center justify-center absolute -top-1 -left-1 shadow-xs ${
                                monochrome ? 'bg-slate-700' : 'bg-emerald-500'
                              }`}
                            >
                              <Check className="w-1.5 h-1.5 stroke-[3]" />
                            </span>
                          )}

                          {/* Linked component tiny dot (bottom-right) */}
                          {!monochrome && !activeHighlight && linkedList.length > 0 && (
                            <span
                              className="w-1.5 h-1.5 rounded-full absolute bottom-0.5 right-0.5"
                              style={{ backgroundColor: linkedList[0].color }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Orientation Corner Reference Footer */}
            <div className="mt-2 px-1 flex items-center justify-between text-[10px] font-mono-tech text-slate-400">
              <span>
                Izquierda: Pin {topLeftLabel}
                {connector.rows > 1 ? ` / ${bottomLeftLabel}` : ''}
              </span>
              <span className="text-slate-500">
                {mirrored
                  ? 'Vista Espejo: mirando de frente las cavidades del conector del arnés'
                  : 'Vista ECU: mirando de frente los pines macho de la computadora'}
              </span>
              <span>
                Derecha: Pin {topRightLabel}
                {connector.rows > 1 ? ` / ${bottomRightLabel}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Illuminated Pins Quick Legend Strip */}
        {activeHighlight && illuminatedOnThisConnector.length > 0 && (
          <div
            className="mt-3 rounded-xl p-3 border"
            style={{
              backgroundColor: `${activeHighlight.accentColor}0D`,
              borderColor: `${activeHighlight.accentColor}45`,
            }}
          >
            <div className="text-[11px] font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <Sparkles
                className="w-3.5 h-3.5"
                style={{ color: activeHighlight.accentColor }}
              />
              Pines alumbrados en {connector.code} ({activeHighlight.title}):
            </div>
            <div className="flex flex-wrap gap-2">
              {illuminatedOnThisConnector.map(({ ecuPin, badge }) => {
                const meta = getPinTypeMeta(ecuPin.pin_type, pinTypeMap);
                return (
                  <button
                    key={ecuPin.id}
                    type="button"
                    onClick={() => onPinClick(ecuPin)}
                    className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs hover:border-slate-400 transition-colors cursor-pointer shadow-2xs"
                  >
                    {badge && (
                      <span
                        className="font-mono-tech text-[10px] font-bold px-1.5 py-0.5 rounded-md text-white"
                        style={{ backgroundColor: activeHighlight.accentColor }}
                      >
                        {badge}
                      </span>
                    )}
                    <span className="font-mono-tech font-bold text-slate-900">
                      Pin {ecuPin.pin_label}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: meta.solidHex }}
                    />
                    <span className="text-slate-700 font-medium">
                      {ecuPin.function_label || meta.label}
                    </span>
                    {ecuPin.circuit_code && (
                      <span className="font-mono-tech text-[10px] text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                        {ecuPin.circuit_code}
                      </span>
                    )}
                    {ecuPin.voltage_note && (
                      <span className="font-mono-tech text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                        {ecuPin.voltage_note}
                      </span>
                    )}
                    {ecuPin.wire_color && (
                      <span className="font-mono-tech text-[10px] text-slate-500">
                        ({ecuPin.wire_color})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
