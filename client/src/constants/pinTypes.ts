import type {
  PinTypeDefinition,
  ShellColorKey,
  ValidationStatus,
  WireColorDefinition,
} from '../types';

export interface PinTypeMeta {
  id?: number;
  key: string;
  label: string;
  shortLabel: string;
  voltageHint: string;
  solidHex: string;
  bgHex: string;
  borderHex: string;
  textHex: string;
  isDarkSurface: boolean;
  isSystem?: boolean;
}

function clamp(n: number, min = 0, max = 255): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 59, g: 130, b: 246 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function mixHex(hex1: string, hex2: string, weight2: number): string {
  const c1 = hexToRgb(hex1);
  const c2 = hexToRgb(hex2);
  const w1 = 1 - weight2;
  return rgbToHex(
    c1.r * w1 + c2.r * weight2,
    c1.g * w1 + c2.g * weight2,
    c1.b * w1 + c2.b * weight2
  );
}

/**
 * Computes soft background, border, and crisp contrast text color
 * from any custom user-selected hex color.
 */
export function buildPinTypeMeta(def: PinTypeDefinition): PinTypeMeta {
  if (def.key === 'unused') {
    return {
      id: def.id,
      key: def.key,
      label: def.label,
      shortLabel: def.short_label,
      voltageHint: def.voltage_hint,
      solidHex: def.color_hex || '#CBD5E1',
      bgHex: '#FFFFFF',
      borderHex: '#E2E8F0',
      textHex: '#94A3B8',
      isDarkSurface: false,
      isSystem: def.is_system,
    };
  }

  const solid = def.color_hex || '#3B82F6';

  if (def.is_dark_surface) {
    return {
      id: def.id,
      key: def.key,
      label: def.label,
      shortLabel: def.short_label,
      voltageHint: def.voltage_hint,
      solidHex: solid,
      bgHex: solid,
      borderHex: mixHex(solid, '#000000', 0.35),
      textHex: '#F8FAFC',
      isDarkSurface: true,
      isSystem: def.is_system,
    };
  }

  return {
    id: def.id,
    key: def.key,
    label: def.label,
    shortLabel: def.short_label,
    voltageHint: def.voltage_hint,
    solidHex: solid,
    bgHex: mixHex(solid, '#FFFFFF', 0.84),
    borderHex: mixHex(solid, '#FFFFFF', 0.42),
    textHex: mixHex(solid, '#0F172A', 0.42),
    isDarkSurface: false,
    isSystem: def.is_system,
  };
}

export const FALLBACK_UNUSED_META: PinTypeMeta = {
  key: 'unused',
  label: 'Libre / Sin uso',
  shortLabel: 'LIBRE',
  voltageHint: '-',
  solidHex: '#CBD5E1',
  bgHex: '#FFFFFF',
  borderHex: '#E2E8F0',
  textHex: '#94A3B8',
  isDarkSurface: false,
  isSystem: true,
};

export function getPinTypeMeta(
  key: string,
  pinTypeMap: Map<string, PinTypeMeta>
): PinTypeMeta {
  return pinTypeMap.get(key) ?? pinTypeMap.get('unused') ?? FALLBACK_UNUSED_META;
}

export const CUSTOM_COLOR_SWATCHES = [
  '#DC2626',
  '#EA580C',
  '#D97706',
  '#65A30D',
  '#059669',
  '#0D9488',
  '#0891B2',
  '#0284C7',
  '#2563EB',
  '#4F46E5',
  '#7C3AED',
  '#9333EA',
  '#C026D3',
  '#DB2777',
  '#E11D48',
  '#1E293B',
  '#475569',
  '#78350F',
];

export const SUGGESTED_CATEGORIES: Record<string, string[]> = {
  'Inyección': ['Inyectores', 'Bomba Combustible', 'Regulador Presión'],
  'Encendido': ['Sensor CKP', 'Sensor CMP', 'Módulo / Bobina', 'Detonación'],
  'Alimentación y Masas': ['+12V Batería', '+12V Ignición', 'Referencia +5V', 'Referencia +8V', 'Masas PCM', 'Masas Sensores'],
  'Sensores de Motor': ['Admisión / Aire', 'Temperatura', 'Oxígeno O2', 'Presión Aceite'],
  'Control Ralentí': ['Válvula IAC', 'Cuerpo Aceleración'],
  'Comunicación': ['OBD2 / Class 2', 'CAN Bus', 'K-Line', 'Inmovilizador'],
  'Transmisión': ['Solenoides', 'Sensor Velocidad VSS', 'Interruptor Rango'],
  'Tablero / Testigos': ['Check Engine', 'Tacómetro', 'Velocímetro'],
  'Refrigeración / A/C': ['Electroventilador', 'Presión A/C', 'Embrague A/C'],
};

export interface ShellColorMeta {
  key: ShellColorKey;
  label: string;
  hex: string;
  frameBg: string;
  frameBorder: string;
  badgeBg: string;
  badgeText: string;
}

export const SHELL_COLORS: Record<ShellColorKey, ShellColorMeta> = {
  blue: {
    key: 'blue',
    label: 'Azul',
    hex: '#2563EB',
    frameBg: '#EFF6FF',
    frameBorder: '#3B82F6',
    badgeBg: '#DBEAFE',
    badgeText: '#1D4ED8',
  },
  red: {
    key: 'red',
    label: 'Rojo',
    hex: '#DC2626',
    frameBg: '#FEF2F2',
    frameBorder: '#EF4444',
    badgeBg: '#FEE2E2',
    badgeText: '#B91C1C',
  },
  black: {
    key: 'black',
    label: 'Negro',
    hex: '#0F172A',
    frameBg: '#F1F5F9',
    frameBorder: '#334155',
    badgeBg: '#E2E8F0',
    badgeText: '#0F172A',
  },
  gray: {
    key: 'gray',
    label: 'Gris',
    hex: '#64748B',
    frameBg: '#F8FAFC',
    frameBorder: '#94A3B8',
    badgeBg: '#E2E8F0',
    badgeText: '#334155',
  },
  green: {
    key: 'green',
    label: 'Verde',
    hex: '#059669',
    frameBg: '#ECFDF5',
    frameBorder: '#10B981',
    badgeBg: '#D1FAE5',
    badgeText: '#047857',
  },
  white: {
    key: 'white',
    label: 'Blanco / Natural',
    hex: '#CBD5E1',
    frameBg: '#FFFFFF',
    frameBorder: '#94A3B8',
    badgeBg: '#F1F5F9',
    badgeText: '#475569',
  },
  yellow: {
    key: 'yellow',
    label: 'Amarillo',
    hex: '#D97706',
    frameBg: '#FFFBEB',
    frameBorder: '#F59E0B',
    badgeBg: '#FEF3C7',
    badgeText: '#B45309',
  },
  brown: {
    key: 'brown',
    label: 'Marrón',
    hex: '#92400E',
    frameBg: '#FEF3C7',
    frameBorder: '#B45309',
    badgeBg: '#FDE68A',
    badgeText: '#78350F',
  },
};

export const VALIDATION_STATUS_META: Record<
  ValidationStatus,
  { label: string; bg: string; text: string; dot: string }
> = {
  validado: {
    label: 'Validado',
    bg: 'bg-emerald-50 border-emerald-200',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
  },
  en_progreso: {
    label: 'En validación',
    bg: 'bg-amber-50 border-amber-200',
    text: 'text-amber-700',
    dot: 'bg-amber-500',
  },
  borrador: {
    label: 'Borrador',
    bg: 'bg-slate-100 border-slate-200',
    text: 'text-slate-600',
    dot: 'bg-slate-400',
  },
};

export const WIRE_COLOR_HEX: Record<string, string> = {
  BLK: '#1E293B',
  WHT: '#F8FAFC',
  RED: '#EF4444',
  PNK: '#F472B6',
  ORN: '#F97316',
  YEL: '#FACC15',
  GRN: '#22C55E',
  'LT GRN': '#86EFAC',
  'DK GRN': '#15803D',
  BLU: '#3B82F6',
  'LT BLU': '#7DD3FC',
  'DK BLU': '#1D4ED8',
  PPL: '#9333EA',
  GRY: '#94A3B8',
  TAN: '#D6B98C',
  BRN: '#92400E',
};

export function parseWireColorSwatches(
  wireColor: string,
  wireColorMap?: Map<string, WireColorDefinition>
): { primary: string; stripe?: string } | null {
  const clean = wireColor.trim().toUpperCase();
  if (!clean) return null;

  // 1. Exact match in user-defined/seeded wire color catalog from PostgreSQL
  if (wireColorMap) {
    const exact = wireColorMap.get(clean);
    if (exact) {
      return {
        primary: exact.primary_hex,
        stripe: exact.stripe_hex || undefined,
      };
    }
  }

  // 2. Fallback: split two-tone wire syntax "COLOR1/COLOR2"
  const parts = clean.split('/').map((s) => s.trim());
  const firstDef = wireColorMap?.get(parts[0]);
  const primary = firstDef?.primary_hex ?? WIRE_COLOR_HEX[parts[0]];
  if (!primary) return null;

  let stripe: string | undefined;
  if (parts[1]) {
    const secondDef = wireColorMap?.get(parts[1]);
    stripe = secondDef?.primary_hex ?? WIRE_COLOR_HEX[parts[1]];
  }
  return { primary, stripe };
}

export const COMPONENT_ACCENT_PRESETS = [
  '#0EA5E9',
  '#8B5CF6',
  '#F59E0B',
  '#10B981',
  '#EF4444',
  '#EC4899',
  '#06B6D4',
  '#6366F1',
];
