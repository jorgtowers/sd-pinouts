import * as XLSX from 'xlsx';
import type { PinTypeMeta } from '../constants/pinTypes';
import type {
  EcuConnector,
  VehicleDetail,
  WireColorDefinition,
  WireColorTranslation,
} from '../types';

export function normText(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

const FREE_PIN_MARKERS = new Set([
  '-',
  '--',
  '---',
  '—',
  '–',
  'N/A',
  'NA',
  'N/C',
  'NC',
  'NONE',
  'NINGUNO',
  'NINGUNA',
  'VACIO',
  'VACIA',
  'LIBRE',
  'NO USADO',
  'NO UTILIZADO',
  'SIN USO',
  'SIN CONEXION',
  'NOT USED',
  'UNUSED',
  'EMPTY',
]);

export function isFreeMarker(raw: unknown): boolean {
  const n = normText(raw);
  if (!n) return false;
  if (FREE_PIN_MARKERS.has(n)) return true;
  if (/^[-–—_.]+$/.test(n)) return true;
  return false;
}

export interface WireTranslationResult {
  raw: string;
  code: string;
  status: 'empty' | 'free' | 'valid' | 'translated' | 'unknown';
  unknownTerms: string[];
}

/**
 * Translates any Spanish / manufacturer / two-tone wire color string into
 * a standardized wire code using PostgreSQL wire_color_definitions & wire_color_translations.
 * Examples:
 *  - "--" -> { status: 'free', code: '' }
 *  - "Negro / Blanco" -> { status: 'translated', code: 'BLK/WHT' }
 *  - "Verde claro con raya negra" -> { status: 'translated', code: 'LT GRN/BLK' }
 *  - "BLK/WHT" -> { status: 'valid', code: 'BLK/WHT' }
 */
export function translateWireColor(
  rawColor: string,
  wireColors: WireColorDefinition[],
  translations: WireColorTranslation[]
): WireTranslationResult {
  const cleaned = normText(rawColor);
  if (!cleaned) {
    return { raw: rawColor, code: '', status: 'empty', unknownTerms: [] };
  }

  if (isFreeMarker(cleaned)) {
    return { raw: rawColor, code: '', status: 'free', unknownTerms: [] };
  }

  const knownCodes = new Set<string>();
  const codeByName = new Map<string, string>();
  for (const wc of wireColors) {
    const c = normText(wc.code);
    knownCodes.add(c);
    codeByName.set(normText(wc.name), wc.code.toUpperCase());
  }

  const transMap = new Map<string, string>();
  for (const tr of translations) {
    transMap.set(normText(tr.source_term), tr.target_code.trim().toUpperCase());
  }

  const lookupSingle = (term: string): { code: string; translated: boolean } | null => {
    const t = term.trim();
    if (!t) return null;
    if (knownCodes.has(t)) return { code: t, translated: false };
    const direct = transMap.get(t) ?? codeByName.get(t);
    if (direct) return { code: direct, translated: direct !== t };

    // Strip parenthetical clarifications e.g. "CANELA (TAN)" -> "CANELA" or "TAN"
    const parenMatch = t.match(/^(.+?)\s*\((.+?)\)\s*$/);
    if (parenMatch) {
      const outside = parenMatch[1].trim();
      const inside = parenMatch[2].trim();
      if (knownCodes.has(inside)) return { code: inside, translated: true };
      const mappedOut = transMap.get(outside) ?? codeByName.get(outside);
      if (mappedOut) return { code: mappedOut, translated: true };
      const mappedIn = transMap.get(inside) ?? codeByName.get(inside);
      if (mappedIn) return { code: mappedIn, translated: true };
    }
    return null;
  };

  // 1 & 2. Direct match as existing standard wire code, translation, or parenthetical alias
  const directRes = lookupSingle(cleaned);
  if (directRes) {
    return {
      raw: rawColor,
      code: directRes.code,
      status: directRes.translated ? 'translated' : 'valid',
      unknownTerms: [],
    };
  }

  // 3. Split two-tone / compound syntax:
  // "Negro/Blanco", "Negro - Blanco", "Verde claro con raya negra", "Azul franja amarilla", "Rojo y negro"
  const normalizedSep = cleaned
    .replace(/\bCON\s+(RAYA|FRANJA|LINEA|TRAZO|LISTA)\b/g, '/')
    .replace(/\b(RAYA|FRANJA|LINEA|TRAZO|LISTA)\b/g, '/')
    .replace(/\bCON\b/g, '/')
    .replace(/\bY\b/g, '/')
    .replace(/\s*[+\-,|]\s*/g, '/')
    .replace(/\s*\/\s*/g, '/');

  const parts = normalizedSep
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const resolvedParts: string[] = [];
    const unknownTerms: string[] = [];
    let anyTranslated = false;

    for (const part of parts.slice(0, 2)) {
      const hit = lookupSingle(part);
      if (hit) {
        resolvedParts.push(hit.code);
        if (hit.translated) anyTranslated = true;
      } else {
        resolvedParts.push(part);
        unknownTerms.push(part);
      }
    }

    const joined = resolvedParts.join('/');
    if (unknownTerms.length > 0) {
      return { raw: rawColor, code: joined, status: 'unknown', unknownTerms };
    }
    return {
      raw: rawColor,
      code: joined,
      status: anyTranslated || joined !== cleaned ? 'translated' : 'valid',
      unknownTerms: [],
    };
  }

  return {
    raw: rawColor,
    code: cleaned,
    status: 'unknown',
    unknownTerms: [cleaned],
  };
}

export interface ParsedImportItem {
  rowNumber: number;
  ecu_connector_id: number;
  connectorCode: string;
  pin_label: string;
  pin_type?: string;
  wire_color: string;
  raw_wire_color: string;
  wire_status: WireTranslationResult['status'];
  is_free_pin: boolean;
  function_label: string;
  notes: string;
  voltage_note: string;
  circuit_code: string;
  category: string;
  subcategory: string;
  validated?: boolean;
}

export interface ParseExcelResult {
  items: ParsedImportItem[];
  skippedEmpty: number;
  freePinsCount: number;
  translatedCount: number;
  unrecognizedTerms: string[];
  warnings: string[];
  detectedColumns: string[];
  hasConnectorColumn: boolean;
}

export function downloadExcelTemplate(opts: {
  vehicle: VehicleDetail;
  connectors: EcuConnector[];
  pinTypes: PinTypeMeta[];
  wireColors: WireColorDefinition[];
  translations: WireColorTranslation[];
  includeCurrentData: boolean;
}): void {
  const { vehicle, connectors, pinTypes, wireColors, translations, includeCurrentData } = opts;

  const pinTypeByKey = new Map(pinTypes.map((p) => [p.key, p]));

  const rows: Array<Record<string, string>> = [];
  for (const conn of connectors) {
    for (const pin of conn.pins) {
      const meta = pinTypeByKey.get(pin.pin_type);
      const hasData =
        includeCurrentData && (pin.pin_type !== 'unused' || Boolean(pin.function_label));
      rows.push({
        CONECTOR: conn.code,
        PIN: pin.pin_label,
        COLOR: hasData ? pin.wire_color : '',
        FUNCION: hasData ? pin.function_label : '',
        DESCRIPCION: hasData ? pin.notes : '',
        TIPO: hasData && meta && meta.key !== 'unused' ? meta.shortLabel : '',
        VOLTAJE: hasData ? pin.voltage_note : '',
        CIRCUITO: hasData ? pin.circuit_code : '',
        CATEGORIA: hasData ? pin.category : '',
        SUBCATEGORIA: hasData ? pin.subcategory : '',
        VALIDADO: hasData ? (pin.validated ? 'SI' : 'NO') : '',
      });
    }
  }

  const wb = XLSX.utils.book_new();

  const wsPinouts = XLSX.utils.json_to_sheet(rows, {
    header: [
      'CONECTOR',
      'PIN',
      'COLOR',
      'FUNCION',
      'DESCRIPCION',
      'TIPO',
      'VOLTAJE',
      'CIRCUITO',
      'CATEGORIA',
      'SUBCATEGORIA',
      'VALIDADO',
    ],
  });

  wsPinouts['!cols'] = [
    { wch: 11 },
    { wch: 8 },
    { wch: 18 },
    { wch: 30 },
    { wch: 34 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 20 },
    { wch: 18 },
    { wch: 10 },
  ];

  XLSX.utils.book_append_sheet(wb, wsPinouts, 'Pinouts');

  // Sheet 2: Guide of valid Types, Wire Colors, and Spanish Translations
  const maxLen = Math.max(pinTypes.length, wireColors.length, Math.min(translations.length, 45));
  const guideRows: Array<Record<string, string>> = [];
  for (let i = 0; i < maxLen; i++) {
    const pt = pinTypes[i];
    const wc = wireColors[i];
    const tr = translations[i];
    guideRows.push({
      TIPO_CODIGO: pt ? pt.shortLabel : '',
      TIPO_NOMBRE: pt ? pt.label : '',
      ' ': '',
      CABLE_CODIGO: wc ? wc.code : '',
      CABLE_NOMBRE: wc ? wc.name : '',
      '  ': '',
      ESPANOL_ACEPTADO: tr ? tr.source_term : '',
      TRADUCE_A: tr ? tr.target_code : '',
    });
  }

  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 3 },
    { wch: 14 },
    { wch: 24 },
    { wch: 3 },
    { wch: 18 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Guia_Tipos_y_Colores');

  const slug = `${vehicle.make}-${vehicle.model}-${vehicle.year}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  const suffix = connectors.length === 1 ? `-${connectors[0].code.toLowerCase()}` : '-completa';
  XLSX.writeFile(wb, `plantilla-pinout-${slug}${suffix}.xlsx`);
}

function resolvePinType(
  rawType: string,
  functionLabel: string,
  voltageNote: string,
  notes: string,
  pinTypes: PinTypeMeta[],
  autoInfer: boolean
): string | undefined {
  const t = normText(rawType);
  if (t) {
    for (const pt of pinTypes) {
      if (
        normText(pt.key) === t ||
        normText(pt.shortLabel) === t ||
        normText(pt.label) === t
      ) {
        return pt.key;
      }
    }
    if (t.includes('12V') && (t.includes('POS') || t.includes('+') || t.includes('BAT') || t.includes('IGN'))) return 'power_12v';
    if (t.includes('8V')) return 'power_8v';
    if (t.includes('5V') && (t.includes('REF') || t.includes('+') || t.includes('POS'))) return 'power_5v';
    if (t.includes('GND') || t.includes('MASA') || t.includes('TIERRA') || t.includes('NEG')) return 'ground';
    if (t.includes('5V') && t.includes('SEN')) return 'signal_5v';
    if (t.includes('CAN') || t.includes('OBD') || t.includes('DATO') || t.includes('COM')) return 'comm';
    if (t.includes('CTRL') || t.includes('CONTROL') || t.includes('SALIDA') || t.includes('ACTUADOR')) return 'control';
    if (t.includes('SEN') || t.includes('SIG')) return 'signal';
    if (t.includes('LIBRE') || t.includes('VACIO') || t.includes('NO USADO')) return 'unused';
  }

  if (!autoInfer) return undefined;

  const text = normText(`${functionLabel} ${voltageNote} ${notes}`);
  if (!text) return undefined;

  if (/\b(GND|MASA|TIERRA|NEGATIVO|BAJA REF|LOW REF|RETORNO)\b/.test(text)) return 'ground';
  if (/(\+?\s*12\s*V|BATERIA|IGNICION|IGN\s*1|ALIMENTACION\s*12|B\+)/.test(text)) return 'power_12v';
  if (/(\+?\s*8\s*V)/.test(text)) return 'power_8v';
  if (/(REF\s*\+?5\s*V|\+5(\.0)?\s*V\s*REF|REFERENCIA\s*\+?5)/.test(text)) return 'power_5v';
  if (/\b(CAN|OBD|OBD2|CLASS\s*2|K-LINE|LIN|DATOS|SERIAL|COMUNICACION)\b/.test(text)) return 'comm';
  if (/\b(INYECTOR|BOBINA|RELE|RELAY|IAC|VALVULA|SOLENOIDE|BOMBA|CONTROL|PWM|MIL|CHECK ENGINE|ELECTROVENTILADOR)\b/.test(text)) return 'control';
  if (/(0-5V|0\.5-4\.5V|5V|CKP|CMP|TPS|MAP|MAF|ECT|IAT)/.test(text)) return 'signal_5v';

  return 'signal';
}

function findColumnKey(headers: string[], aliases: string[]): string | null {
  const normAliases = aliases.map(normText);
  for (const h of headers) {
    const nh = normText(h).replace(/[°._-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (normAliases.includes(nh)) return h;
  }
  return null;
}

export async function parseExcelPinoutsFile(opts: {
  file: File;
  connectors: EcuConnector[];
  defaultConnectorId: number | null;
  pinTypes: PinTypeMeta[];
  wireColors: WireColorDefinition[];
  translations: WireColorTranslation[];
  autoInferType: boolean;
}): Promise<ParseExcelResult> {
  const {
    file,
    connectors,
    defaultConnectorId,
    pinTypes,
    wireColors,
    translations,
    autoInferType,
  } = opts;

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('El archivo no contiene hojas válidas.');
  }

  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  if (rawRows.length === 0) {
    throw new Error('La hoja de Excel está vacía.');
  }

  const headers = Object.keys(rawRows[0]);
  const colConnector = findColumnKey(headers, ['CONECTOR', 'CONNECTOR', 'PLUG', 'CON']);
  const colPin = findColumnKey(headers, ['PIN', 'N PIN', 'NO PIN', 'NUM PIN', 'NUMERO', 'CAVIDAD', 'TERMINAL']);
  const colColor = findColumnKey(headers, ['COLOR', 'COLOR CABLE', 'CABLE', 'WIRE', 'WIRE COLOR', 'COLOR DE CABLE']);
  const colFunc = findColumnKey(headers, ['FUNCION', 'LEYENDA', 'FUNCTION', 'NOMBRE', 'SENAL', 'USO']);
  const colDesc = findColumnKey(headers, ['DESCRIPCION', 'NOTAS', 'OBSERVACIONES', 'DETALLE', 'DESCRIPTION', 'NOTES', 'COMENTARIO']);
  const colType = findColumnKey(headers, ['TIPO', 'TIPO ELECTRICO', 'TYPE', 'CLASE']);
  const colVolt = findColumnKey(headers, ['VOLTAJE', 'VOLTAGE', 'MEDICION', 'TENSION']);
  const colCircuit = findColumnKey(headers, ['CIRCUITO', 'CIRCUIT', 'CKT', 'CODIGO CIRCUITO']);
  const colCat = findColumnKey(headers, ['CATEGORIA', 'CATEGORY', 'GRUPO', 'SISTEMA']);
  const colSubcat = findColumnKey(headers, ['SUBCATEGORIA', 'SUBCATEGORY', 'SUBGRUPO', 'SUBSISTEMA']);
  const colVal = findColumnKey(headers, ['VALIDADO', 'VALIDATED', 'VERIFICADO', 'OK']);

  if (!colPin) {
    throw new Error(
      `No se encontró la columna obligatoria "PIN". Columnas detectadas: ${headers.join(', ')}`
    );
  }

  const connByCode = new Map<string, EcuConnector>();
  const connByName = new Map<string, EcuConnector>();
  const connById = new Map<number, EcuConnector>();
  const pinSetByConn = new Map<number, Set<string>>();
  const duplicateCodes = new Set<string>();

  for (const c of connectors) {
    const codeKey = normText(c.code);
    if (connByCode.has(codeKey)) {
      duplicateCodes.add(codeKey);
    } else {
      connByCode.set(codeKey, c);
    }
    connByName.set(normText(c.name), c);
    connById.set(c.id, c);
    pinSetByConn.set(c.id, new Set(c.pins.map((p) => normText(p.pin_label))));
  }

  const fallbackConn =
    (defaultConnectorId ? connById.get(defaultConnectorId) : undefined) ??
    (connectors.length === 1 ? connectors[0] : undefined);

  const items: ParsedImportItem[] = [];
  const warnings: string[] = [];
  if (duplicateCodes.size > 0) {
    warnings.push(
      `Atención: esta ECU tiene códigos de conector duplicados (${Array.from(duplicateCodes).join(', ')}). Edita el código de cada conector para evitar sobrescrituras.`
    );
  }
  const unrecognizedSet = new Set<string>();
  let skippedEmpty = 0;
  let freePinsCount = 0;
  let translatedCount = 0;

  rawRows.forEach((row, idx) => {
    const excelRow = idx + 2;
    const rawPin = String(row[colPin] ?? '').trim();
    if (!rawPin) {
      skippedEmpty += 1;
      return;
    }

    const rawColor = colColor ? String(row[colColor] ?? '').trim() : '';
    const rawFunc = colFunc ? String(row[colFunc] ?? '').trim() : '';
    const rawDesc = colDesc ? String(row[colDesc] ?? '').trim() : '';
    const rawType = colType ? String(row[colType] ?? '').trim() : '';
    const voltageNote = colVolt ? String(row[colVolt] ?? '').trim() : '';
    const circuitCode = colCircuit ? String(row[colCircuit] ?? '').trim() : '';
    const category = colCat ? String(row[colCat] ?? '').trim() : '';
    const subcategory = colSubcat ? String(row[colSubcat] ?? '').trim() : '';
    const rawVal = colVal ? normText(row[colVal]) : '';

    const hasAnyField = Boolean(
      rawColor ||
        rawFunc ||
        rawDesc ||
        rawType ||
        voltageNote ||
        circuitCode ||
        category ||
        subcategory ||
        rawVal
    );
    if (!hasAnyField) {
      skippedEmpty += 1;
      return;
    }

    // Resolve target connector
    let targetConn: EcuConnector | undefined;
    if (colConnector) {
      const rawConn = normText(row[colConnector]);
      if (rawConn) {
        targetConn =
          connByCode.get(rawConn) ??
          connByName.get(rawConn) ??
          connectors.find((c) => normText(c.name).includes(rawConn) || rawConn.includes(normText(c.code)));
      }
    }
    if (!targetConn) targetConn = fallbackConn;

    if (!targetConn) {
      warnings.push(
        `Fila ${excelRow} (Pin ${rawPin}): conector "${colConnector ? row[colConnector] : ''}" no reconocido.`
      );
      return;
    }

    const validPins = pinSetByConn.get(targetConn.id);
    if (!validPins?.has(normText(rawPin))) {
      warnings.push(
        `Fila ${excelRow}: el Pin "${rawPin}" no existe en ${targetConn.code} (${targetConn.name}).`
      );
      return;
    }

    // Translate and validate wire color
    const wireRes = translateWireColor(rawColor, wireColors, translations);
    const funcIsFree = !rawFunc || isFreeMarker(rawFunc);
    const descIsFree = !rawDesc || isFreeMarker(rawDesc);

    // Rule requested by user: if COLOR says "--" (or free marker), the pin is FREE (unused)!
    const isFreePin = wireRes.status === 'free' && funcIsFree;

    if (wireRes.status === 'translated') {
      translatedCount += 1;
    } else if (wireRes.status === 'unknown') {
      wireRes.unknownTerms.forEach((t) => unrecognizedSet.add(t));
      warnings.push(
        `Fila ${excelRow} (${targetConn.code}-${rawPin}): color "${rawColor}" no está en la tabla de traducciones.`
      );
    }

    if (isFreePin) {
      freePinsCount += 1;
      items.push({
        rowNumber: excelRow,
        ecu_connector_id: targetConn.id,
        connectorCode: targetConn.code,
        pin_label: rawPin,
        pin_type: 'unused',
        wire_color: '',
        raw_wire_color: rawColor,
        wire_status: 'free',
        is_free_pin: true,
        function_label: '',
        notes: descIsFree ? '' : rawDesc,
        voltage_note: '',
        circuit_code: '',
        category: '',
        subcategory: '',
        validated: false,
      });
      return;
    }

    const cleanFunc = isFreeMarker(rawFunc) ? '' : rawFunc;
    const cleanDesc = isFreeMarker(rawDesc) ? '' : rawDesc;

    const resolvedType = resolvePinType(
      rawType,
      cleanFunc,
      voltageNote,
      cleanDesc,
      pinTypes,
      autoInferType
    );

    const validated =
      rawVal === 'SI' || rawVal === 'S' || rawVal === 'TRUE' || rawVal === '1' || rawVal === 'YES'
        ? true
        : rawVal === 'NO' || rawVal === 'N' || rawVal === 'FALSE' || rawVal === '0'
          ? false
          : undefined;

    items.push({
      rowNumber: excelRow,
      ecu_connector_id: targetConn.id,
      connectorCode: targetConn.code,
      pin_label: rawPin,
      pin_type: resolvedType,
      wire_color: wireRes.code,
      raw_wire_color: rawColor,
      wire_status: wireRes.status,
      is_free_pin: false,
      function_label: cleanFunc,
      notes: cleanDesc,
      voltage_note: isFreeMarker(voltageNote) ? '' : voltageNote,
      circuit_code: isFreeMarker(circuitCode) ? '' : circuitCode,
      category,
      subcategory,
      validated,
    });
  });

  return {
    items,
    skippedEmpty,
    freePinsCount,
    translatedCount,
    unrecognizedTerms: Array.from(unrecognizedSet).sort(),
    warnings,
    detectedColumns: headers,
    hasConnectorColumn: Boolean(colConnector),
  };
}
