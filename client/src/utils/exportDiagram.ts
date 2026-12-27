import {
  SHELL_COLORS,
  getPinTypeMeta,
  type PinTypeMeta,
} from '../constants/pinTypes';
import type {
  ActiveGroupHighlight,
  ComponentConnector,
  EcuConnector,
  EcuPin,
  VehicleDetail,
} from '../types';
import { buildGridMatrix } from './pinGrid';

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

export interface ExportOptions {
  vehicle: VehicleDetail;
  connectors: EcuConnector[];
  pinTypes: PinTypeMeta[];
  pinTypeMap: Map<string, PinTypeMeta>;
  mirrored: boolean;
  includeBothViews: boolean;
  activeComponent: ComponentConnector | null;
  activeHighlight: ActiveGroupHighlight | null;
}

export function buildPinoutSvg(opts: ExportOptions): string {
  const {
    vehicle,
    connectors,
    pinTypes,
    pinTypeMap,
    mirrored,
    includeBothViews,
    activeComponent,
    activeHighlight,
  } = opts;

  const pad = 32;
  const maxCols = Math.max(12, ...connectors.map((c) => c.cols));
  const cellW = maxCols >= 36 ? 34 : maxCols >= 20 ? 44 : 58;
  const cellH = 44;
  const cellGap = 3;

  const gridInnerWidth = maxCols * (cellW + cellGap) - cellGap;
  const width = Math.max(1120, gridInnerWidth + pad * 2 + 44);

  const ecuPinLookup = new Map<number, { connector: EcuConnector; pin: EcuPin }>();
  for (const conn of vehicle.ecu_connectors) {
    for (const pin of conn.pins) {
      ecuPinLookup.set(pin.id, { connector: conn, pin });
    }
  }

  const parts: string[] = [];
  let y = pad;

  const title = `${vehicle.make} ${vehicle.model} ${vehicle.year}`;
  const subtitleParts = [
    vehicle.engine,
    vehicle.ecu_code,
    activeHighlight ? `Filtro activo: ${activeHighlight.title}` : '',
  ].filter(Boolean);
  const subtitle = subtitleParts.join('  ·  ');

  const viewModeLabel = includeBothViews
    ? 'VISTA COMPLETA: PINOUT ECU + VERSIÓN ESPEJO CONECTOR'
    : mirrored
      ? 'VISTA ESPEJO (CARA CONECTOR ARNÉS · DER → IZQ)'
      : 'VISTA ECU (FRENTE PINES · IZQ → DER)';

  parts.push(`
    <rect x="${pad}" y="${y}" width="${width - pad * 2}" height="74" rx="12" fill="#0F172A" />
    <text x="${pad + 22}" y="${y + 31}" fill="#FFFFFF" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="22" font-weight="700">${escXml(title)}</text>
    <text x="${pad + 22}" y="${y + 54}" fill="#94A3B8" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="13">${escXml(subtitle || 'Documentación de Pinout Automotriz')}</text>
    <rect x="${width - pad - 380}" y="${y + 20}" width="358" height="34" rx="8" fill="${mirrored && !includeBothViews ? '#7C3AED' : '#1E293B'}" stroke="#334155" stroke-width="1" />
    <text x="${width - pad - 201}" y="${y + 42}" text-anchor="middle" fill="#F8FAFC" font-family="JetBrains Mono, Consolas, monospace" font-size="11.5" font-weight="600">${escXml(viewModeLabel)}</text>
  `);
  y += 92;

  // Multi-line Color Legend Strip (supports any number of custom user colors!)
  const legendItems: Array<{ meta: PinTypeMeta; x: number; row: number }> = [];
  let curX = pad + 16;
  let curRow = 0;
  const maxLegendX = width - pad - 16;
  for (const meta of pinTypes) {
    const itemW = meta.label.length * 6.6 + 38;
    if (curX + itemW > maxLegendX && curX > pad + 16) {
      curRow += 1;
      curX = pad + 16;
    }
    legendItems.push({ meta, x: curX, row: curRow });
    curX += itemW;
  }
  const legendRows = curRow + 1;
  const legendH = 16 + legendRows * 24 + 6;

  parts.push(
    `<rect x="${pad}" y="${y}" width="${width - pad * 2}" height="${legendH}" rx="8" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1" />`
  );
  for (const item of legendItems) {
    const ly = y + 12 + item.row * 24;
    parts.push(`
      <rect x="${item.x}" y="${ly}" width="14" height="14" rx="3" fill="${item.meta.solidHex}" stroke="${item.meta.borderHex}" stroke-width="1" />
      <text x="${item.x + 20}" y="${ly + 11}" fill="#334155" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11" font-weight="600">${escXml(item.meta.label)}</text>
    `);
  }
  y += legendH + 16;

  const renderEcuConnectorBlock = (conn: EcuConnector, isMirror: boolean) => {
    const shell = SHELL_COLORS[conn.shell_color] ?? SHELL_COLORS.blue;
    const matrix = buildGridMatrix(conn.rows, conn.cols, conn.pins, isMirror);
    const blockGridW = conn.cols * (cellW + cellGap) - cellGap;
    const blockH = 56 + conn.rows * (cellH + cellGap) + 28;
    const startX = pad + 22;

    parts.push(`
      <rect x="${pad}" y="${y}" width="${width - pad * 2}" height="${blockH}" rx="12" fill="${shell.frameBg}" stroke="${shell.frameBorder}" stroke-width="2" />
      <rect x="${pad + 14}" y="${y + 12}" width="10" height="24" rx="4" fill="${shell.hex}" />
      <text x="${pad + 34}" y="${y + 29}" fill="#0F172A" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="15" font-weight="700">${escXml(conn.name)} (${conn.rows * conn.cols} pines · ${conn.rows}x${conn.cols})${conn.validated ? ' · ✓ VALIDADO' : ''}</text>
      <rect x="${width - pad - 275}" y="${y + 12}" width="260" height="24" rx="6" fill="${isMirror ? '#EDE9FE' : '#FFFFFF'}" stroke="${isMirror ? '#8B5CF6' : '#CBD5E1'}" stroke-width="1" />
      <text x="${width - pad - 145}" y="${y + 28}" text-anchor="middle" fill="${isMirror ? '#5B21B6' : '#334155'}" font-family="JetBrains Mono, Consolas, monospace" font-size="10.5" font-weight="600">${isMirror ? '⇄ ESPEJO · CONECTOR (DER → IZQ)' : '→ PINOUT ECU (IZQ → DER)'}</text>
    `);

    const gy = y + 48;
    parts.push(`
      <rect x="${startX - 8}" y="${gy - 6}" width="${blockGridW + 16}" height="${conn.rows * (cellH + cellGap) + 12}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" />
    `);

    for (let r = 0; r < conn.rows; r++) {
      for (let c = 0; c < conn.cols; c++) {
        const pin = matrix[r][c];
        const cx = startX + c * (cellW + cellGap);
        const cy = gy + r * (cellH + cellGap);

        if (!pin) continue;

        const meta = getPinTypeMeta(pin.pin_type, pinTypeMap);
        const badge = activeHighlight?.pinBadges.get(pin.id);
        const isHighlighted = badge !== undefined;
        const isDimmed = Boolean(activeHighlight && !isHighlighted);

        const fill = pin.pin_type === 'unused' ? '#F8FAFC' : meta.bgHex;
        const stroke = isHighlighted ? activeHighlight!.accentColor : meta.borderHex;
        const strokeW = isHighlighted ? 2.8 : 1;
        const opacity = isDimmed ? '0.26' : '1';

        parts.push(`<g opacity="${opacity}">`);
        parts.push(
          `<rect x="${cx}" y="${cy}" width="${cellW}" height="${cellH}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />`
        );

        if (pin.pin_type !== 'unused' && !meta.isDarkSurface) {
          parts.push(
            `<rect x="${cx + 1}" y="${cy + 1}" width="${cellW - 2}" height="5" rx="2" fill="${meta.solidHex}" />`
          );
        }

        parts.push(
          `<text x="${cx + cellW / 2}" y="${cy + 21}" text-anchor="middle" fill="${meta.textHex}" font-family="JetBrains Mono, Consolas, monospace" font-size="11" font-weight="700">${escXml(pin.pin_label)}</text>`
        );

        const subText = isHighlighted && badge
          ? badge
          : pin.pin_type !== 'unused'
            ? meta.shortLabel
            : '';

        if (subText) {
          parts.push(
            `<text x="${cx + cellW / 2}" y="${cy + 36}" text-anchor="middle" fill="${isHighlighted ? activeHighlight!.accentColor : meta.textHex}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="${isHighlighted ? '8' : '7.5'}" font-weight="700">${escXml(truncate(subText, 7))}</text>`
          );
        }
        parts.push(`</g>`);
      }
    }

    const footerY = gy + conn.rows * (cellH + cellGap) + 18;
    const leftPin = matrix[0]?.[0]?.pin_label ?? '';
    const rightPin = matrix[0]?.[conn.cols - 1]?.pin_label ?? '';
    const bottomLeft = matrix[conn.rows - 1]?.[0]?.pin_label ?? '';
    const bottomRight = matrix[conn.rows - 1]?.[conn.cols - 1]?.pin_label ?? '';
    parts.push(`
      <text x="${startX}" y="${footerY}" fill="#475569" font-family="JetBrains Mono, Consolas, monospace" font-size="10">Izq: [${escXml(leftPin)} / ${escXml(bottomLeft)}]</text>
      <text x="${startX + blockGridW}" y="${footerY}" text-anchor="end" fill="#475569" font-family="JetBrains Mono, Consolas, monospace" font-size="10">Der: [${escXml(rightPin)} / ${escXml(bottomRight)}]</text>
    `);

    y += blockH + 18;
  };

  for (const conn of connectors) {
    if (includeBothViews) {
      renderEcuConnectorBlock(conn, false);
      renderEcuConnectorBlock(conn, true);
    } else {
      renderEcuConnectorBlock(conn, mirrored);
    }
  }

  // Case 1: External Component Connector is highlighted
  if (activeComponent && activeHighlight?.mode === 'component') {
    const compCellW = 74;
    const compCellH = 54;
    const compGridW = activeComponent.cols * (compCellW + 6) - 6;
    const compBoxH = Math.max(120, 62 + activeComponent.rows * (compCellH + 6));
    const halfW = (width - pad * 2 - 16) / 2;

    const renderCompGrid = (ox: number, titleText: string, isMirror: boolean) => {
      const m = buildGridMatrix(activeComponent.rows, activeComponent.cols, activeComponent.pins, isMirror);
      parts.push(`
        <rect x="${ox}" y="${y}" width="${halfW}" height="${compBoxH}" rx="10" fill="#FFFFFF" stroke="${activeComponent.accent_color}" stroke-width="1.8" />
        <text x="${ox + 16}" y="${y + 24}" fill="#0F172A" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="13" font-weight="700">${escXml(titleText)}</text>
      `);
      const gx = ox + Math.max(16, (halfW - compGridW) / 2);
      const gy = y + 40;
      for (let r = 0; r < activeComponent.rows; r++) {
        for (let c = 0; c < activeComponent.cols; c++) {
          const cp = m[r][c];
          if (!cp) continue;
          const linked = cp.ecu_pin_id ? ecuPinLookup.get(cp.ecu_pin_id) : undefined;
          const pType = linked?.pin.pin_type ?? cp.pin_type;
          const meta = getPinTypeMeta(pType, pinTypeMap);
          const cx = gx + c * (compCellW + 6);
          const cy = gy + r * (compCellH + 6);

          parts.push(`
            <rect x="${cx}" y="${cy}" width="${compCellW}" height="${compCellH}" rx="6" fill="${meta.bgHex}" stroke="${meta.borderHex}" stroke-width="1.6" />
            <text x="${cx + compCellW / 2}" y="${cy + 20}" text-anchor="middle" fill="${meta.textHex}" font-family="JetBrains Mono, Consolas, monospace" font-size="13" font-weight="700">${escXml(cp.pin_label)}</text>
            <text x="${cx + compCellW / 2}" y="${cy + 36}" text-anchor="middle" fill="${meta.textHex}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="9" font-weight="600">${escXml(linked ? `${linked.connector.code}-${linked.pin.pin_label}` : meta.shortLabel)}</text>
            <text x="${cx + compCellW / 2}" y="${cy + 48}" text-anchor="middle" fill="${meta.textHex}" font-family="JetBrains Mono, Consolas, monospace" font-size="8">${escXml(truncate(cp.wire_color || linked?.pin.wire_color || '', 10))}</text>
          `);
        }
      }
    };

    renderCompGrid(pad, `${activeComponent.code} — ${activeComponent.name} (Vista Normal)`, false);
    renderCompGrid(pad + halfW + 16, `${activeComponent.code} — Versión Espejo (Arnés)`, true);
    y += compBoxH + 18;

    const rowH = 26;
    const tableH = 38 + activeComponent.pins.length * rowH + 10;
    parts.push(`
      <rect x="${pad}" y="${y}" width="${width - pad * 2}" height="${tableH}" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2" />
      <rect x="${pad}" y="${y}" width="${width - pad * 2}" height="34" rx="10" fill="#F1F5F9" />
      <text x="${pad + 16}" y="${y + 22}" fill="#334155" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="700">Pin ${escXml(activeComponent.code)}</text>
      <text x="${pad + 110}" y="${y + 22}" fill="#334155" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="700">Pin ECU</text>
      <text x="${pad + 240}" y="${y + 22}" fill="#334155" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="700">Tipo Eléctrico</text>
      <text x="${pad + 410}" y="${y + 22}" fill="#334155" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="700">Voltaje</text>
      <text x="${pad + 530}" y="${y + 22}" fill="#334155" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="700">Cable</text>
      <text x="${pad + 640}" y="${y + 22}" fill="#334155" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="700">Función / Leyenda</text>
    `);

    activeComponent.pins.forEach((cp, idx) => {
      const ry = y + 36 + idx * rowH;
      const linked = cp.ecu_pin_id ? ecuPinLookup.get(cp.ecu_pin_id) : undefined;
      const pType = linked?.pin.pin_type ?? cp.pin_type;
      const meta = getPinTypeMeta(pType, pinTypeMap);
      if (idx > 0) {
        parts.push(`<line x1="${pad + 12}" y1="${ry}" x2="${width - pad - 12}" y2="${ry}" stroke="#F1F5F9" stroke-width="1" />`);
      }
      parts.push(`
        <text x="${pad + 16}" y="${ry + 18}" fill="#0F172A" font-family="JetBrains Mono, Consolas, monospace" font-size="11.5" font-weight="700">${escXml(activeComponent.code)}-${escXml(cp.pin_label)}</text>
        <text x="${pad + 110}" y="${ry + 18}" fill="#1D4ED8" font-family="JetBrains Mono, Consolas, monospace" font-size="11.5" font-weight="700">${escXml(linked ? `${linked.connector.code} · Pin ${linked.pin.pin_label}` : 'Externo / Chasis')}</text>
        <rect x="${pad + 240}" y="${ry + 6}" width="10" height="10" rx="2" fill="${meta.solidHex}" />
        <text x="${pad + 256}" y="${ry + 18}" fill="#334155" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11">${escXml(meta.label)}</text>
        <text x="${pad + 410}" y="${ry + 18}" fill="#475569" font-family="JetBrains Mono, Consolas, monospace" font-size="11">${escXml(cp.voltage_note || linked?.pin.voltage_note || '-')}</text>
        <text x="${pad + 530}" y="${ry + 18}" fill="#475569" font-family="JetBrains Mono, Consolas, monospace" font-size="11">${escXml(cp.wire_color || linked?.pin.wire_color || '-')}</text>
        <text x="${pad + 640}" y="${ry + 18}" fill="#0F172A" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="11">${escXml(truncate(cp.function_label || linked?.pin.function_label || '-', 48))}</text>
      `);
    });
    y += tableH + 18;
  } else {
    // Case 2: Category / Circuit / Search highlight OR Full ECU configured pins legend
    const listPins: Array<{ connCode: string; pin: EcuPin }> = [];
    for (const conn of connectors) {
      for (const pin of conn.pins) {
        if (activeHighlight) {
          if (activeHighlight.pinBadges.has(pin.id)) {
            listPins.push({ connCode: conn.code, pin });
          }
        } else if (pin.pin_type !== 'unused' || pin.function_label) {
          listPins.push({ connCode: conn.code, pin });
        }
      }
    }

    if (listPins.length > 0) {
      const colCount = listPins.length > 10 ? 2 : 1;
      const rowsPerCol = Math.ceil(listPins.length / colCount);
      const rowH = 24;
      const tableH = 42 + rowsPerCol * rowH + 12;
      const colW = (width - pad * 2 - 24 - (colCount - 1) * 16) / colCount;
      const heading = activeHighlight
        ? `Pines Alumbrados — ${activeHighlight.title} (${listPins.length})`
        : `Leyenda de Pines Documentados (${listPins.length})`;

      parts.push(`
        <rect x="${pad}" y="${y}" width="${width - pad * 2}" height="${tableH}" rx="10" fill="#FFFFFF" stroke="${activeHighlight ? activeHighlight.accentColor : '#E2E8F0'}" stroke-width="${activeHighlight ? '1.8' : '1.2'}" />
        <text x="${pad + 16}" y="${y + 25}" fill="#0F172A" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="13" font-weight="700">${escXml(heading)}</text>
      `);

      listPins.forEach((item, idx) => {
        const col = Math.floor(idx / rowsPerCol);
        const row = idx % rowsPerCol;
        const rx = pad + 16 + col * (colW + 16);
        const ry = y + 42 + row * rowH;
        const meta = getPinTypeMeta(item.pin.pin_type, pinTypeMap);
        const catInfo = item.pin.category
          ? `[${item.pin.category}${item.pin.subcategory ? `/${item.pin.subcategory}` : ''}] `
          : '';

        parts.push(`
          <rect x="${rx}" y="${ry + 3}" width="10" height="10" rx="2" fill="${meta.solidHex}" />
          <text x="${rx + 16}" y="${ry + 12}" fill="#0F172A" font-family="JetBrains Mono, Consolas, monospace" font-size="10.5" font-weight="700">${escXml(item.connCode)}-${escXml(item.pin.pin_label)}</text>
          <text x="${rx + 78}" y="${ry + 12}" fill="#334155" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="10.5">${escXml(truncate(`${catInfo}${item.pin.function_label || meta.label}`, colCount === 1 ? 68 : 34))}</text>
          <text x="${rx + colW - 190}" y="${ry + 12}" fill="#0F766E" font-family="JetBrains Mono, Consolas, monospace" font-size="10">${escXml(truncate(item.pin.circuit_code, 10))}</text>
          <text x="${rx + colW - 105}" y="${ry + 12}" fill="#64748B" font-family="JetBrains Mono, Consolas, monospace" font-size="10">${escXml(truncate(item.pin.wire_color, 10))}</text>
          <text x="${rx + colW - 8}" y="${ry + 12}" text-anchor="end" fill="#475569" font-family="JetBrains Mono, Consolas, monospace" font-size="10">${escXml(truncate(item.pin.voltage_note, 12))}</text>
        `);
      });

      y += tableH + 18;
    }
  }

  const dateStr = new Date().toLocaleDateString('es-ES');
  parts.push(`
    <text x="${pad}" y="${y + 8}" fill="#94A3B8" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="10">Generado con PinoutLab · ${escXml(dateStr)}</text>
  `);
  const totalHeight = y + 26;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalHeight}" viewBox="0 0 ${width} ${totalHeight}">
  <rect width="100%" height="100%" fill="#F8FAFC" />
  ${parts.join('\n')}
</svg>`;
}

export function downloadSvg(opts: ExportOptions, filename: string): void {
  const svgString = buildPinoutSvg(opts);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadPng(opts: ExportOptions, filename: string): Promise<void> {
  const svgString = buildPinoutSvg(opts);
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
    ctx.fillStyle = '#F8FAFC';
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
