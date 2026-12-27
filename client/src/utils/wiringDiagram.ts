import {
  SHELL_COLORS,
  getPinTypeMeta,
  parseWireColorSwatches,
  type PinTypeMeta,
} from '../constants/pinTypes';
import type {
  ComponentConnector,
  ComponentPin,
  EcuConnector,
  EcuPin,
  VehicleDetail,
  WireColorDefinition,
} from '../types';

function escXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(str: string, max: number): string {
  if (!str) return '';
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

/**
 * Builds a clean Manhattan orthogonal SVG path with subtle rounded corners
 * from (x1, y1) horizontally to trackX, vertically to y2, then horizontally to (x2, y2).
 */
function buildOrthogonalPath(
  x1: number,
  y1: number,
  trackX: number,
  x2: number,
  y2: number
): string {
  const dy = y2 - y1;
  if (Math.abs(dy) < 2) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  const r = Math.min(9, Math.abs(dy) / 2, Math.abs(trackX - x1) / 2, Math.abs(x2 - trackX) / 2);
  const dirY = dy > 0 ? 1 : -1;
  const dirX1 = trackX >= x1 ? 1 : -1;
  const dirX2 = x2 >= trackX ? 1 : -1;

  return [
    `M ${x1} ${y1}`,
    `L ${trackX - dirX1 * r} ${y1}`,
    `Q ${trackX} ${y1} ${trackX} ${y1 + dirY * r}`,
    `L ${trackX} ${y2 - dirY * r}`,
    `Q ${trackX} ${y2} ${trackX + dirX2 * r} ${y2}`,
    `L ${x2} ${y2}`,
  ].join(' ');
}

export interface WiringDiagramOptions {
  vehicle: VehicleDetail;
  selectedComponentIds: number[];
  pinTypeMap: Map<string, PinTypeMeta>;
  wireColorMap: Map<string, WireColorDefinition>;
  theme: 'light' | 'dark';
  showWireLabels: boolean;
  showCircuitCodes: boolean;
}

interface WireEdge {
  id: string;
  ecuPinId: number | null;
  ecuConnectorCode: string;
  ecuPinLabel: string;
  compConnectorId: number;
  compCode: string;
  compPin: ComponentPin;
  wireCode: string;
  primaryHex: string;
  stripeHex?: string;
  pinTypeKey: string;
  circuitCode: string;
  voltageNote: string;
  functionLabel: string;
  y1: number;
  y2: number;
  trackX: number;
}

export function buildWiringSchematicSvg(opts: WiringDiagramOptions): string {
  const {
    vehicle,
    selectedComponentIds,
    pinTypeMap,
    wireColorMap,
    theme,
    showWireLabels,
    showCircuitCodes,
  } = opts;

  const isDark = theme === 'dark';
  const bgCanvas = isDark ? '#0B1120' : '#F8FAFC';
  const cardBg = isDark ? '#111827' : '#FFFFFF';
  const cardBorder = isDark ? '#334155' : '#CBD5E1';
  const textPrimary = isDark ? '#F8FAFC' : '#0F172A';
  const textSecondary = isDark ? '#94A3B8' : '#475569';
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const wireOutline = isDark ? '#020617' : '#1E293B';

  const selectedSet = new Set(selectedComponentIds);
  const components: ComponentConnector[] = vehicle.component_connectors.filter((c) =>
    selectedSet.size > 0 ? selectedSet.has(c.id) : true
  );

  // Build ECU pin lookup
  const ecuPinLookup = new Map<number, { connector: EcuConnector; pin: EcuPin }>();
  for (const conn of vehicle.ecu_connectors) {
    for (const pin of conn.pins) {
      ecuPinLookup.set(pin.id, { connector: conn, pin });
    }
  }

  // Gather which ECU pins are used by the selected components
  const usedEcuPinIdsByConnector = new Map<number, Set<number>>();
  for (const comp of components) {
    for (const cp of comp.pins) {
      if (!cp.ecu_pin_id) continue;
      const found = ecuPinLookup.get(cp.ecu_pin_id);
      if (!found) continue;
      const set = usedEcuPinIdsByConnector.get(found.connector.id) ?? new Set<number>();
      set.add(found.pin.id);
      usedEcuPinIdsByConnector.set(found.connector.id, set);
    }
  }

  // Geometry constants
  const pad = 34;
  const headerH = 76;
  const ecuX = pad;
  const ecuW = 315;
  const ecuRightX = ecuX + ecuW;

  const corridorW = 470;
  const compX = ecuRightX + corridorW;
  const compW = 315;
  const width = compX + compW + pad;

  const bodyStartY = pad + headerH + 22;

  // Layout RIGHT side (Component Connector blocks)
  const compPinY = new Map<number, number>(); // component_pin.id -> y
  const compBlocks: Array<{
    comp: ComponentConnector;
    y: number;
    h: number;
    pinRows: Array<{ cp: ComponentPin; y: number }>;
  }> = [];

  const compPinRowH = 42;
  let rightY = bodyStartY;
  for (const comp of components) {
    const headerBlockH = 46;
    const h = headerBlockH + Math.max(1, comp.pins.length) * compPinRowH + 14;
    const pinRows: Array<{ cp: ComponentPin; y: number }> = [];
    comp.pins.forEach((cp, idx) => {
      const py = rightY + headerBlockH + idx * compPinRowH + compPinRowH / 2;
      compPinY.set(cp.id, py);
      pinRows.push({ cp, y: py });
    });
    compBlocks.push({ comp, y: rightY, h, pinRows });
    rightY += h + 22;
  }

  // Layout LEFT side (ECU Connectors containing only the connected pins, cleanly grouped)
  const ecuPinY = new Map<number, number>(); // ecu_pin.id -> y
  const ecuBlocks: Array<{
    conn: EcuConnector;
    y: number;
    h: number;
    pinRows: Array<{ pin: EcuPin; y: number }>;
  }> = [];

  const ecuPinRowH = 42;
  let leftY = bodyStartY + 46; // Room for main ECU title bar
  for (const conn of vehicle.ecu_connectors) {
    const usedIds = usedEcuPinIdsByConnector.get(conn.id);
    if (!usedIds || usedIds.size === 0) continue;

    const usedPins = conn.pins.filter((p) => usedIds.has(p.id));
    const subHeaderH = 34;
    const h = subHeaderH + usedPins.length * ecuPinRowH + 10;
    const pinRows: Array<{ pin: EcuPin; y: number }> = [];

    usedPins.forEach((pin, idx) => {
      const py = leftY + subHeaderH + idx * ecuPinRowH + ecuPinRowH / 2;
      ecuPinY.set(pin.id, py);
      pinRows.push({ pin, y: py });
    });

    ecuBlocks.push({ conn, y: leftY, h, pinRows });
    leftY += h + 16;
  }

  const ecuTotalH = Math.max(160, leftY - bodyStartY + 8);
  const contentBottomY = Math.max(bodyStartY + ecuTotalH, rightY);

  // Build Wire Edges
  const edges: WireEdge[] = [];
  const ecuPinUseCount = new Map<number, number>();
  const usedWiresForLegend = new Map<
    string,
    { code: string; name: string; primaryHex: string; stripeHex?: string }
  >();

  for (const block of compBlocks) {
    for (const { cp, y: cy } of block.pinRows) {
      const linked = cp.ecu_pin_id ? ecuPinLookup.get(cp.ecu_pin_id) : undefined;
      const wireCode = (cp.wire_color || linked?.pin.wire_color || '').trim().toUpperCase();
      const sw = parseWireColorSwatches(wireCode, wireColorMap);
      const pinTypeKey = linked?.pin.pin_type ?? cp.pin_type;
      const typeMeta = getPinTypeMeta(pinTypeKey, pinTypeMap);

      const primaryHex = sw?.primary ?? typeMeta.solidHex;
      const stripeHex = sw?.stripe;

      if (wireCode) {
        const def = wireColorMap.get(wireCode);
        usedWiresForLegend.set(wireCode, {
          code: wireCode,
          name: def?.name || wireCode,
          primaryHex,
          stripeHex,
        });
      }

      if (linked) {
        const ey = ecuPinY.get(linked.pin.id) ?? cy;
        ecuPinUseCount.set(linked.pin.id, (ecuPinUseCount.get(linked.pin.id) ?? 0) + 1);
        edges.push({
          id: `${linked.pin.id}-${cp.id}`,
          ecuPinId: linked.pin.id,
          ecuConnectorCode: linked.connector.code,
          ecuPinLabel: linked.pin.pin_label,
          compConnectorId: block.comp.id,
          compCode: block.comp.code,
          compPin: cp,
          wireCode: wireCode || typeMeta.shortLabel,
          primaryHex,
          stripeHex,
          pinTypeKey,
          circuitCode: linked.pin.circuit_code || '',
          voltageNote: cp.voltage_note || linked.pin.voltage_note || '',
          functionLabel: cp.function_label || linked.pin.function_label || '',
          y1: ey,
          y2: cy,
          trackX: ecuRightX + corridorW / 2,
        });
      } else {
        // External power/ground stub on left of component pin
        edges.push({
          id: `ext-${cp.id}`,
          ecuPinId: null,
          ecuConnectorCode: '',
          ecuPinLabel: '',
          compConnectorId: block.comp.id,
          compCode: block.comp.code,
          compPin: cp,
          wireCode: wireCode || typeMeta.shortLabel,
          primaryHex,
          stripeHex,
          pinTypeKey,
          circuitCode: '',
          voltageNote: cp.voltage_note || '',
          functionLabel: cp.function_label || '',
          y1: cy,
          y2: cy,
          trackX: compX - 110,
        });
      }
    }
  }

  // Assign non-overlapping vertical tracks in the central corridor for ECU-linked wires
  const linkedEdges = edges.filter((e) => e.ecuPinId !== null);
  const trackMinX = ecuRightX + 95;
  const trackMaxX = compX - 95;
  const trackSpan = Math.max(80, trackMaxX - trackMinX);

  // Sort linked edges by midpoint Y to reduce visual crossings
  const sortedForTracks = [...linkedEdges].sort(
    (a, b) => a.y1 + a.y2 - (b.y1 + b.y2) || a.y1 - b.y1
  );
  sortedForTracks.forEach((edge, idx) => {
    const ratio =
      sortedForTracks.length <= 1 ? 0.5 : idx / (sortedForTracks.length - 1);
    edge.trackX = Math.round(trackMinX + ratio * trackSpan);
  });

  // Legend height calculation
  const legendWires = Array.from(usedWiresForLegend.values());
  const legendCols = 4;
  const legendRows = Math.max(1, Math.ceil(legendWires.length / legendCols));
  const legendY = contentBottomY + 18;
  const legendH = legendWires.length > 0 ? 44 + legendRows * 26 + 12 : 56;
  const totalHeight = legendY + legendH + 34;

  const parts: string[] = [];

  // Subtle blueprint grid background pattern
  parts.push(`
    <defs>
      <pattern id="schematicGrid" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M 24 0 L 0 0 0 24" fill="none" stroke="${gridStroke}" stroke-width="0.6" opacity="0.55" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="${bgCanvas}" />
    <rect width="100%" height="100%" fill="url(#schematicGrid)" />
  `);

  // Header Banner
  const title = `${vehicle.make} ${vehicle.model} ${vehicle.year} — Diagrama de Cableado`;
  const subtitle = [
    vehicle.engine,
    vehicle.ecu_code,
    `${components.length} conector(es) · ${linkedEdges.length} línea(s) a ECU`,
  ]
    .filter(Boolean)
    .join('  ·  ');

  parts.push(`
    <rect x="${pad}" y="${pad}" width="${width - pad * 2}" height="${headerH}" rx="14" fill="#0F172A" stroke="#1E293B" stroke-width="1" />
    <text x="${pad + 22}" y="${pad + 32}" fill="#FFFFFF" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="21" font-weight="700">${escXml(title)}</text>
    <text x="${pad + 22}" y="${pad + 55}" fill="#94A3B8" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="12.5">${escXml(subtitle)}</text>
    <rect x="${width - pad - 245}" y="${pad + 21}" width="223" height="34" rx="8" fill="#1E293B" stroke="#334155" stroke-width="1" />
    <text x="${width - pad - 133}" y="${pad + 42}" text-anchor="middle" fill="#38BDF8" font-family="JetBrains Mono, Consolas, monospace" font-size="11.5" font-weight="700">ESQUEMA DE CABLEADO A COLOR</text>
  `);

  // Empty state guard if no linked pins
  if (components.length === 0 || edges.length === 0) {
    parts.push(`
      <rect x="${pad}" y="${bodyStartY}" width="${width - pad * 2}" height="150" rx="14" fill="${cardBg}" stroke="${cardBorder}" stroke-width="1.5" />
      <text x="${width / 2}" y="${bodyStartY + 72}" text-anchor="middle" fill="${textPrimary}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="15" font-weight="700">No hay conexiones vinculadas para los conectores seleccionados</text>
      <text x="${width / 2}" y="${bodyStartY + 98}" text-anchor="middle" fill="${textSecondary}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="12">Agrega conectores externos (CKP, CMP, TPS...) y vincula sus cavidades a pines de la ECU.</text>
    `);
  } else {
    // 1. LEFT: MAIN ECU HOUSING BOX
    parts.push(`
      <rect x="${ecuX}" y="${bodyStartY}" width="${ecuW}" height="${ecuTotalH}" rx="14" fill="${cardBg}" stroke="${isDark ? '#475569' : '#334155'}" stroke-width="2" />
      <path d="M ${ecuX + 14} ${bodyStartY} L ${ecuX + ecuW - 14} ${bodyStartY} Q ${ecuX + ecuW} ${bodyStartY} ${ecuX + ecuW} ${bodyStartY + 14} L ${ecuX + ecuW} ${bodyStartY + 38} L ${ecuX} ${bodyStartY + 38} L ${ecuX} ${bodyStartY + 14} Q ${ecuX} ${bodyStartY} ${ecuX + 14} ${bodyStartY} Z" fill="#0F172A" />
      <text x="${ecuX + 16}" y="${bodyStartY + 24}" fill="#FFFFFF" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="13" font-weight="700">ECU / PCM · ${escXml(truncate(vehicle.ecu_code || `${vehicle.make} ${vehicle.model}`, 26))}</text>
    `);

    for (const eb of ecuBlocks) {
      const shell = SHELL_COLORS[eb.conn.shell_color] ?? SHELL_COLORS.blue;
      const boxX = ecuX + 10;
      const boxW = ecuW - 20;

      parts.push(`
        <rect x="${boxX}" y="${eb.y}" width="${boxW}" height="${eb.h}" rx="10" fill="${isDark ? '#1E293B' : shell.frameBg}" stroke="${shell.frameBorder}" stroke-width="1.6" />
        <rect x="${boxX + 10}" y="${eb.y + 8}" width="7" height="18" rx="3" fill="${shell.hex}" />
        <text x="${boxX + 24}" y="${eb.y + 21}" fill="${textPrimary}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="12" font-weight="700">${escXml(truncate(eb.conn.name, 26))}${eb.conn.validated ? ' ✓' : ''}</text>
      `);

      for (const { pin, y } of eb.pinRows) {
        const meta = getPinTypeMeta(pin.pin_type, pinTypeMap);
        const rowY = y - 15;
        parts.push(`
          <rect x="${boxX + 8}" y="${rowY}" width="${boxW - 16}" height="30" rx="6" fill="${cardBg}" stroke="${isDark ? '#334155' : '#E2E8F0'}" stroke-width="1" />
          <rect x="${boxX + 12}" y="${rowY + 5}" width="42" height="20" rx="4" fill="${meta.bgHex}" stroke="${meta.borderHex}" stroke-width="1" />
          <text x="${boxX + 33}" y="${rowY + 19}" text-anchor="middle" fill="${meta.textHex}" font-family="JetBrains Mono, Consolas, monospace" font-size="10.5" font-weight="700">${escXml(pin.pin_label)}</text>
          <text x="${boxX + 61}" y="${rowY + 14}" fill="${textPrimary}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="10" font-weight="600">${escXml(truncate(pin.function_label || meta.label, 27))}</text>
          <text x="${boxX + 61}" y="${rowY + 25}" fill="${textSecondary}" font-family="JetBrains Mono, Consolas, monospace" font-size="8.5">${escXml(truncate([meta.shortLabel, pin.voltage_note].filter(Boolean).join(' · '), 28))}</text>
        `);
      }
    }

    // 2. RIGHT: COMPONENT / SENSOR CONNECTOR BOXES
    for (const cb of compBlocks) {
      parts.push(`
        <rect x="${compX}" y="${cb.y}" width="${compW}" height="${cb.h}" rx="12" fill="${cardBg}" stroke="${cb.comp.accent_color}" stroke-width="2" />
        <rect x="${compX}" y="${cb.y}" width="${compW}" height="38" rx="10" fill="${cb.comp.accent_color}" />
        <rect x="${compX}" y="${cb.y + 24}" width="${compW}" height="14" fill="${cb.comp.accent_color}" />
        <text x="${compX + 14}" y="${cb.y + 24}" fill="#FFFFFF" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="12.5" font-weight="700">${escXml(cb.comp.code)} — ${escXml(truncate(cb.comp.name, 24))}${cb.comp.validated ? ' ✓' : ''}</text>
      `);

      for (const { cp, y } of cb.pinRows) {
        const linked = cp.ecu_pin_id ? ecuPinLookup.get(cp.ecu_pin_id) : undefined;
        const pType = linked?.pin.pin_type ?? cp.pin_type;
        const meta = getPinTypeMeta(pType, pinTypeMap);
        const rowY = y - 15;
        const fn = cp.function_label || linked?.pin.function_label || meta.label;
        const volt = cp.voltage_note || linked?.pin.voltage_note || '';

        parts.push(`
          <rect x="${compX + 10}" y="${rowY}" width="${compW - 20}" height="30" rx="6" fill="${isDark ? '#1E293B' : '#F8FAFC'}" stroke="${isDark ? '#334155' : '#E2E8F0'}" stroke-width="1" />
          <rect x="${compX + 14}" y="${rowY + 5}" width="32" height="20" rx="4" fill="${meta.bgHex}" stroke="${meta.borderHex}" stroke-width="1" />
          <text x="${compX + 30}" y="${rowY + 19}" text-anchor="middle" fill="${meta.textHex}" font-family="JetBrains Mono, Consolas, monospace" font-size="11" font-weight="700">${escXml(cp.pin_label)}</text>
          <text x="${compX + 54}" y="${rowY + 14}" fill="${textPrimary}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="10" font-weight="600">${escXml(truncate(fn, 29))}</text>
          <text x="${compX + 54}" y="${rowY + 25}" fill="${textSecondary}" font-family="JetBrains Mono, Consolas, monospace" font-size="8.5">${escXml(truncate([linked ? `← ${linked.connector.code}-${linked.pin.pin_label}` : 'Externo', volt].filter(Boolean).join(' · '), 30))}</text>
        `);
      }
    }

    // 3. CENTER: COLORED WIRES (3-LAYER REALISTIC AUTOMOTIVE WIRE RENDERING)
    // First draw all wire strokes so labels and terminals sit crisply on top
    for (const edge of edges) {
      if (edge.ecuPinId !== null) {
        const d = buildOrthogonalPath(ecuRightX, edge.y1, edge.trackX, compX, edge.y2);
        // Layer 1: dark outer casing outline (makes white/yellow wires pop!)
        parts.push(
          `<path d="${d}" fill="none" stroke="${wireOutline}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />`
        );
        // Layer 2: primary wire insulation color
        parts.push(
          `<path d="${d}" fill="none" stroke="${edge.primaryHex}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" />`
        );
        // Layer 3: optional two-tone stripe
        if (edge.stripeHex) {
          parts.push(
            `<path d="${d}" fill="none" stroke="${edge.stripeHex}" stroke-width="4.6" stroke-dasharray="10 10" stroke-linecap="butt" stroke-linejoin="round" />`
          );
        }
      } else {
        // External connection stub (Battery / Fuse / Chassis Ground)
        const stubX = compX - 88;
        const d = `M ${stubX} ${edge.y2} L ${compX} ${edge.y2}`;
        parts.push(
          `<path d="${d}" fill="none" stroke="${wireOutline}" stroke-width="7" stroke-linecap="round" />`
        );
        parts.push(
          `<path d="${d}" fill="none" stroke="${edge.primaryHex}" stroke-width="4.6" stroke-linecap="round" />`
        );
        if (edge.stripeHex) {
          parts.push(
            `<path d="${d}" fill="none" stroke="${edge.stripeHex}" stroke-width="4.6" stroke-dasharray="8 8" />`
          );
        }

        // Classic electrical symbol at stubX (Ground symbol or +12V Power badge)
        if (edge.pinTypeKey === 'ground') {
          parts.push(`
            <line x1="${stubX}" y1="${edge.y2}" x2="${stubX}" y2="${edge.y2 + 10}" stroke="${textPrimary}" stroke-width="2" />
            <line x1="${stubX - 10}" y1="${edge.y2 + 10}" x2="${stubX + 10}" y2="${edge.y2 + 10}" stroke="${textPrimary}" stroke-width="2" />
            <line x1="${stubX - 6}" y1="${edge.y2 + 14}" x2="${stubX + 6}" y2="${edge.y2 + 14}" stroke="${textPrimary}" stroke-width="1.8" />
            <line x1="${stubX - 3}" y1="${edge.y2 + 18}" x2="${stubX + 3}" y2="${edge.y2 + 18}" stroke="${textPrimary}" stroke-width="1.5" />
            <text x="${stubX - 14}" y="${edge.y2 + 4}" text-anchor="end" fill="${textSecondary}" font-family="JetBrains Mono, Consolas, monospace" font-size="9" font-weight="700">MASA CHASIS</text>
          `);
        } else {
          parts.push(`
            <circle cx="${stubX}" cy="${edge.y2}" r="5.5" fill="${edge.primaryHex}" stroke="${wireOutline}" stroke-width="1.5" />
            <text x="${stubX - 10}" y="${edge.y2 + 3.5}" text-anchor="end" fill="${textSecondary}" font-family="JetBrains Mono, Consolas, monospace" font-size="9" font-weight="700">${escXml(truncate(edge.voltageNote || 'EXTERNO', 14))}</text>
          `);
        }
      }
    }

    // 4. WIRE LABELS (placed cleanly on horizontal arrival segment near component pin, zero overlap!)
    if (showWireLabels) {
      for (const edge of edges) {
        if (edge.ecuPinId === null) continue;
        const labelParts = [edge.wireCode];
        if (showCircuitCodes && edge.circuitCode) labelParts.push(edge.circuitCode);
        const labelText = labelParts.join(' · ');
        const pillW = Math.max(46, Math.min(130, labelText.length * 6.1 + 14));
        // Place pill neatly just before the component terminal (right side of corridor)
        const availRight = compX - edge.trackX;
        const pillCenterX =
          availRight >= pillW + 24
            ? compX - pillW / 2 - 14
            : ecuRightX + pillW / 2 + 14;
        const pillY = (availRight >= pillW + 24 ? edge.y2 : edge.y1) - 10;

        parts.push(`
          <rect x="${pillCenterX - pillW / 2}" y="${pillY}" width="${pillW}" height="18" rx="9" fill="${isDark ? '#0F172A' : '#FFFFFF'}" stroke="${isDark ? '#475569' : '#CBD5E1'}" stroke-width="1.1" />
          <text x="${pillCenterX}" y="${pillY + 12.5}" text-anchor="middle" fill="${textPrimary}" font-family="JetBrains Mono, Consolas, monospace" font-size="9" font-weight="700">${escXml(truncate(labelText, 19))}</text>
        `);
      }
    }

    // 5. TERMINAL PINS & SPLICE DOTS (on top of wires for crisp technical finish)
    for (const eb of ecuBlocks) {
      for (const { pin, y } of eb.pinRows) {
        const useCount = ecuPinUseCount.get(pin.id) ?? 0;
        const meta = getPinTypeMeta(pin.pin_type, pinTypeMap);
        parts.push(
          `<circle cx="${ecuRightX}" cy="${y}" r="5.5" fill="${meta.solidHex}" stroke="${cardBg}" stroke-width="2" />`
        );
        // Splice indicator dot if multiple component wires share this ECU pin
        if (useCount > 1) {
          parts.push(
            `<circle cx="${ecuRightX + 18}" cy="${y}" r="4" fill="${textPrimary}" stroke="${cardBg}" stroke-width="1.5" />`
          );
        }
      }
    }

    for (const cb of compBlocks) {
      for (const { cp, y } of cb.pinRows) {
        const linked = cp.ecu_pin_id ? ecuPinLookup.get(cp.ecu_pin_id) : undefined;
        const meta = getPinTypeMeta(linked?.pin.pin_type ?? cp.pin_type, pinTypeMap);
        parts.push(
          `<circle cx="${compX}" cy="${y}" r="5.5" fill="${meta.solidHex}" stroke="${cardBg}" stroke-width="2" />`
        );
      }
    }
  }

  // 6. BOTTOM WIRE COLOR LEGEND
  parts.push(`
    <rect x="${pad}" y="${legendY}" width="${width - pad * 2}" height="${legendH}" rx="12" fill="${cardBg}" stroke="${cardBorder}" stroke-width="1.2" />
    <text x="${pad + 16}" y="${legendY + 24}" fill="${textPrimary}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="12" font-weight="700">Leyenda de Cables en este Diagrama (${legendWires.length})</text>
  `);

  if (legendWires.length === 0) {
    parts.push(
      `<text x="${pad + 16}" y="${legendY + 42}" fill="${textSecondary}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11">Asigna códigos de color de cable a tus pines para visualizarlos aquí.</text>`
    );
  } else {
    const colW = (width - pad * 2 - 32) / legendCols;
    legendWires.forEach((w, idx) => {
      const col = idx % legendCols;
      const row = Math.floor(idx / legendCols);
      const lx = pad + 16 + col * colW;
      const ly = legendY + 44 + row * 26;

      // Mini cable segment swatch
      parts.push(`
        <line x1="${lx}" y1="${ly}" x2="${lx + 34}" y2="${ly}" stroke="${wireOutline}" stroke-width="7" stroke-linecap="round" />
        <line x1="${lx}" y1="${ly}" x2="${lx + 34}" y2="${ly}" stroke="${w.primaryHex}" stroke-width="4.5" stroke-linecap="round" />
      `);
      if (w.stripeHex) {
        parts.push(
          `<line x1="${lx}" y1="${ly}" x2="${lx + 34}" y2="${ly}" stroke="${w.stripeHex}" stroke-width="4.5" stroke-dasharray="7 7" />`
        );
      }
      parts.push(`
        <text x="${lx + 44}" y="${ly + 4}" fill="${textPrimary}" font-family="JetBrains Mono, Consolas, monospace" font-size="10.5" font-weight="700">${escXml(w.code)}</text>
        <text x="${lx + 114}" y="${ly + 4}" fill="${textSecondary}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="10.5">${escXml(truncate(w.name, 20))}</text>
      `);
    });
  }

  // Footer
  const dateStr = new Date().toLocaleDateString('es-ES');
  parts.push(`
    <text x="${pad}" y="${totalHeight - 12}" fill="${textSecondary}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="10">PinoutLab · Diagrama de Cableado Automotriz · ${escXml(dateStr)}</text>
  `);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalHeight}" viewBox="0 0 ${width} ${totalHeight}">
  ${parts.join('\n')}
</svg>`;
}

export function downloadWiringSvg(opts: WiringDiagramOptions, filename: string): void {
  const svgString = buildWiringSchematicSvg(opts);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadWiringPng(
  opts: WiringDiagramOptions,
  filename: string
): Promise<void> {
  const svgString = buildWiringSchematicSvg(opts);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (e) => reject(e);
      image.src = url;
    });

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');

    ctx.scale(scale, scale);
    ctx.fillStyle = opts.theme === 'dark' ? '#0B1120' : '#F8FAFC';
    ctx.fillRect(0, 0, img.width, img.height);
    ctx.drawImage(img, 0, 0);

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
