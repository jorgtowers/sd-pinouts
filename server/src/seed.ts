import { pool, generatePinLabel } from './db.js';
import { hashPassword } from './auth.js';

interface PinSeed {
  pinNumber: number; // 1..80
  pinType: string;
  category: string;
  subcategory: string;
  functionLabel: string;
  wireColor: string;
  voltageNote: string;
  circuitCode?: string;
  notes?: string;
  validated?: boolean;
}

const DEFAULT_PIN_TYPES = [
  { key: 'power_12v', label: 'Positivo +12V', short_label: '+12V', voltage_hint: '+12V Bat / Ign', color_hex: '#DC2626', is_dark_surface: false, sort_order: 1 },
  { key: 'power_8v', label: 'Positivo +8V', short_label: '+8V', voltage_hint: '+8V Ref', color_hex: '#EA580C', is_dark_surface: false, sort_order: 2 },
  { key: 'power_5v', label: 'Positivo +5V Ref', short_label: '+5V', voltage_hint: '+5.0V Ref', color_hex: '#D97706', is_dark_surface: false, sort_order: 3 },
  { key: 'ground', label: 'Negativo / Masa 12V', short_label: 'GND', voltage_hint: '0V GND', color_hex: '#1E293B', is_dark_surface: true, sort_order: 4 },
  { key: 'signal_5v', label: 'Señal 5V', short_label: 'SIG 5V', voltage_hint: '0-5V', color_hex: '#2563EB', is_dark_surface: false, sort_order: 5 },
  { key: 'signal', label: 'Señal / Sensor', short_label: 'SEÑAL', voltage_hint: 'Analógica / AC', color_hex: '#0891B2', is_dark_surface: false, sort_order: 6 },
  { key: 'control', label: 'Control / Actuador', short_label: 'CTRL', voltage_hint: 'PWM / Pulso', color_hex: '#7C3AED', is_dark_surface: false, sort_order: 7 },
  { key: 'comm', label: 'Datos / CAN / OBD2', short_label: 'DATOS', voltage_hint: 'CAN / Class 2', color_hex: '#059669', is_dark_surface: false, sort_order: 8 },
  { key: 'unused', label: 'Libre / Sin uso', short_label: 'LIBRE', voltage_hint: '-', color_hex: '#CBD5E1', is_dark_surface: false, sort_order: 99 },
];

const DEFAULT_WIRE_COLORS = [
  { code: 'RED', name: 'Rojo', primary_hex: '#EF4444', stripe_hex: '', sort_order: 1 },
  { code: 'PNK', name: 'Rosado', primary_hex: '#F472B6', stripe_hex: '', sort_order: 2 },
  { code: 'ORN', name: 'Naranja', primary_hex: '#F97316', stripe_hex: '', sort_order: 3 },
  { code: 'YEL', name: 'Amarillo', primary_hex: '#FACC15', stripe_hex: '', sort_order: 4 },
  { code: 'GRN', name: 'Verde', primary_hex: '#22C55E', stripe_hex: '', sort_order: 5 },
  { code: 'LT GRN', name: 'Verde Claro', primary_hex: '#86EFAC', stripe_hex: '', sort_order: 6 },
  { code: 'DK GRN', name: 'Verde Oscuro', primary_hex: '#15803D', stripe_hex: '', sort_order: 7 },
  { code: 'BLU', name: 'Azul', primary_hex: '#3B82F6', stripe_hex: '', sort_order: 8 },
  { code: 'LT BLU', name: 'Azul Claro / Celeste', primary_hex: '#7DD3FC', stripe_hex: '', sort_order: 9 },
  { code: 'DK BLU', name: 'Azul Oscuro', primary_hex: '#1D4ED8', stripe_hex: '', sort_order: 10 },
  { code: 'PPL', name: 'Morado / Púrpura', primary_hex: '#9333EA', stripe_hex: '', sort_order: 11 },
  { code: 'GRY', name: 'Gris', primary_hex: '#94A3B8', stripe_hex: '', sort_order: 12 },
  { code: 'TAN', name: 'Beige / Canela', primary_hex: '#D6B98C', stripe_hex: '', sort_order: 13 },
  { code: 'BRN', name: 'Marrón / Café', primary_hex: '#92400E', stripe_hex: '', sort_order: 14 },
  { code: 'WHT', name: 'Blanco', primary_hex: '#F8FAFC', stripe_hex: '', sort_order: 15 },
  { code: 'BLK', name: 'Negro', primary_hex: '#1E293B', stripe_hex: '', sort_order: 16 },
  { code: 'BLK/WHT', name: 'Negro / Raya Blanca', primary_hex: '#1E293B', stripe_hex: '#F8FAFC', sort_order: 17 },
  { code: 'BRN/WHT', name: 'Marrón / Raya Blanca', primary_hex: '#92400E', stripe_hex: '#F8FAFC', sort_order: 18 },
  { code: 'PNK/BLK', name: 'Rosado / Raya Negra', primary_hex: '#F472B6', stripe_hex: '#1E293B', sort_order: 19 },
  { code: 'ORN/BLK', name: 'Naranja / Raya Negra', primary_hex: '#F97316', stripe_hex: '#1E293B', sort_order: 20 },
  { code: 'YEL/BLK', name: 'Amarillo / Raya Negra', primary_hex: '#FACC15', stripe_hex: '#1E293B', sort_order: 21 },
  { code: 'DK GRN/WHT', name: 'Verde Osc. / Raya Blanca', primary_hex: '#15803D', stripe_hex: '#F8FAFC', sort_order: 22 },
  { code: 'LT GRN/BLK', name: 'Verde Claro / Raya Negra', primary_hex: '#86EFAC', stripe_hex: '#1E293B', sort_order: 23 },
  { code: 'LT BLU/WHT', name: 'Azul Claro / Raya Blanca', primary_hex: '#7DD3FC', stripe_hex: '#F8FAFC', sort_order: 24 },
];

const BLAZER_2001_BLUE_PINS: PinSeed[] = [
  { pinNumber: 1, pinType: 'ground', category: 'Alimentación y Masas', subcategory: 'Masas PCM', functionLabel: 'Masa PCM', wireColor: 'BLK/WHT', voltageNote: '0V GND', circuitCode: 'CKT 451', notes: 'Tierra principal de computadora al bloque', validated: true },
  { pinNumber: 2, pinType: 'power_12v', category: 'Encendido', subcategory: 'Sensor CKP', functionLabel: 'CKP Alimentación +12V', wireColor: 'LT GRN', voltageNote: '+12V Ign', circuitCode: 'CKT 1867', notes: 'Alimentación sensor CKP desde PCM', validated: true },
  { pinNumber: 3, pinType: 'signal_5v', category: 'Encendido', subcategory: 'Sensor CMP', functionLabel: 'CMP Señal Árbol Levas', wireColor: 'BRN/WHT', voltageNote: '0-5V Pulso', circuitCode: 'CKT 630', notes: 'Señal efecto Hall sensor CMP', validated: true },
  { pinNumber: 8, pinType: 'power_5v', category: 'Alimentación y Masas', subcategory: 'Referencia +5V', functionLabel: 'Ref +5V Sensores (TPS/CMP)', wireColor: 'GRY', voltageNote: '+5.0V Ref', circuitCode: 'CKT 2701', notes: 'Referencia regulada 5V para TPS/CMP', validated: true },
  { pinNumber: 11, pinType: 'signal', category: 'Encendido', subcategory: 'Detonación', functionLabel: 'Sensor Detonación (KS)', wireColor: 'DK BLU', voltageNote: 'AC mV', circuitCode: 'CKT 496', notes: 'Señal sensor Knock' },
  { pinNumber: 12, pinType: 'signal_5v', category: 'Encendido', subcategory: 'Sensor CKP', functionLabel: 'CKP Señal 3X Cigüeñal', wireColor: 'YEL', voltageNote: '0-5V Pulso', circuitCode: 'CKT 573', notes: 'Pulso cuadrado 3X de sensor CKP', validated: true },
  { pinNumber: 19, pinType: 'power_12v', category: 'Alimentación y Masas', subcategory: '+12V Ignición', functionLabel: 'Ignición +12V (IGN 1)', wireColor: 'PNK', voltageNote: '+12V Ign', circuitCode: 'CKT 439', notes: 'Positivo bajo llave (Fusible ECM 1)', validated: true },
  { pinNumber: 20, pinType: 'power_12v', category: 'Alimentación y Masas', subcategory: '+12V Batería', functionLabel: 'Batería +12V Constante', wireColor: 'ORN', voltageNote: '+12V Bat', circuitCode: 'CKT 440', notes: 'Alimentación directa batería (memoria PCM)', validated: true },
  { pinNumber: 21, pinType: 'ground', category: 'Encendido', subcategory: 'Sensor CKP', functionLabel: 'CKP Masa / Baja Ref', wireColor: 'PPL', voltageNote: '0V Ref', circuitCode: 'CKT 574', notes: 'Retorno de tierra del sensor CKP', validated: true },
  { pinNumber: 23, pinType: 'ground', category: 'Encendido', subcategory: 'Sensor CMP', functionLabel: 'CMP Masa / Baja Ref', wireColor: 'PNK/BLK', voltageNote: '0V Ref', circuitCode: 'CKT 632', notes: 'Tierra sensor CMP', validated: true },
  { pinNumber: 25, pinType: 'signal', category: 'Sensores de Motor', subcategory: 'Oxígeno O2', functionLabel: 'O2 B1S1 Señal Alta', wireColor: 'PPL', voltageNote: '0.1-0.9V', circuitCode: 'CKT 412', notes: 'Sensor oxígeno Banco 1 Sensor 1' },
  { pinNumber: 28, pinType: 'ground', category: 'Sensores de Motor', subcategory: 'Oxígeno O2', functionLabel: 'O2 B1S1 Masa Baja', wireColor: 'TAN', voltageNote: '0V Ref', circuitCode: 'CKT 413', notes: 'Retorno sensor oxígeno B1S1' },
  { pinNumber: 36, pinType: 'control', category: 'Inyección', subcategory: 'Inyectores', functionLabel: 'Inyector Cilindro 1', wireColor: 'BLK', voltageNote: '12V Pulso GND', circuitCode: 'CKT 1744', notes: 'Control por pulso negativo' },
  { pinNumber: 37, pinType: 'control', category: 'Inyección', subcategory: 'Inyectores', functionLabel: 'Inyector Cilindro 6', wireColor: 'YEL/BLK', voltageNote: '12V Pulso GND', circuitCode: 'CKT 846', notes: 'Control por pulso negativo' },
  { pinNumber: 40, pinType: 'ground', category: 'Alimentación y Masas', subcategory: 'Masas PCM', functionLabel: 'Masa PCM', wireColor: 'BLK/WHT', voltageNote: '0V GND', circuitCode: 'CKT 451', notes: 'Tierra principal PCM', validated: true },
  { pinNumber: 43, pinType: 'control', category: 'Inyección', subcategory: 'Inyectores', functionLabel: 'Inyector Cilindro 3', wireColor: 'PNK/BLK', voltageNote: '12V Pulso GND', circuitCode: 'CKT 1746', notes: 'Control por pulso negativo' },
  { pinNumber: 44, pinType: 'control', category: 'Inyección', subcategory: 'Inyectores', functionLabel: 'Inyector Cilindro 4', wireColor: 'LT BLU/BLK', voltageNote: '12V Pulso GND', circuitCode: 'CKT 844', notes: 'Control por pulso negativo' },
  { pinNumber: 48, pinType: 'power_5v', category: 'Alimentación y Masas', subcategory: 'Referencia +5V', functionLabel: 'Ref +5V MAP / EGR', wireColor: 'GRY', voltageNote: '+5.0V Ref', circuitCode: 'CKT 416', notes: 'Referencia regulada 5V para MAP', validated: true },
  { pinNumber: 54, pinType: 'ground', category: 'Alimentación y Masas', subcategory: 'Masas Sensores', functionLabel: 'Masa Sensores (MAP/ECT)', wireColor: 'ORN/BLK', voltageNote: '0V Ref', circuitCode: 'CKT 469', notes: 'Baja referencia compartida MAP/TPS', validated: true },
  { pinNumber: 57, pinType: 'power_12v', category: 'Alimentación y Masas', subcategory: '+12V Batería', functionLabel: 'Batería +12V Constante', wireColor: 'ORN', voltageNote: '+12V Bat', circuitCode: 'CKT 1440', notes: 'Alimentación +12V constante respaldo', validated: true },
  { pinNumber: 58, pinType: 'comm', category: 'Comunicación', subcategory: 'OBD2 / Class 2', functionLabel: 'Datos Seriales Class 2', wireColor: 'PPL', voltageNote: '0-7V Datos', circuitCode: 'CKT 1049', notes: 'Comunicación OBD2 Pin 2 (J1850 VPW)', validated: true },
  { pinNumber: 60, pinType: 'ground', category: 'Alimentación y Masas', subcategory: 'Masas PCM', functionLabel: 'Masa PCM Secundaria', wireColor: 'BLK', voltageNote: '0V GND', circuitCode: 'CKT 450', notes: 'Tierra chasis/motor' },
  { pinNumber: 74, pinType: 'signal_5v', category: 'Sensores de Motor', subcategory: 'Temperatura', functionLabel: 'ECT Señal Temp. Refrigerante', wireColor: 'YEL', voltageNote: '0.5-4.5V', circuitCode: 'CKT 410', notes: 'Termistor NTC temperatura motor' },
  { pinNumber: 75, pinType: 'power_12v', category: 'Alimentación y Masas', subcategory: '+12V Ignición', functionLabel: 'Ignición +12V PCM', wireColor: 'PNK', voltageNote: '+12V Ign', circuitCode: 'CKT 339', notes: 'Alimentación de ignición secundaria', validated: true },
  { pinNumber: 76, pinType: 'control', category: 'Inyección', subcategory: 'Inyectores', functionLabel: 'Inyector Cilindro 2', wireColor: 'LT GRN/BLK', voltageNote: '12V Pulso GND', circuitCode: 'CKT 1745', notes: 'Control por pulso negativo' },
  { pinNumber: 77, pinType: 'control', category: 'Inyección', subcategory: 'Inyectores', functionLabel: 'Inyector Cilindro 5', wireColor: 'BLK/WHT', voltageNote: '12V Pulso GND', circuitCode: 'CKT 845', notes: 'Control por pulso negativo' },
];

const BLAZER_2001_RED_PINS: PinSeed[] = [
  { pinNumber: 1, pinType: 'ground', category: 'Alimentación y Masas', subcategory: 'Masas PCM', functionLabel: 'Masa PCM (C2)', wireColor: 'BLK/WHT', voltageNote: '0V GND', circuitCode: 'CKT 451', notes: 'Tierra principal conector Rojo', validated: true },
  { pinNumber: 9, pinType: 'control', category: 'Inyección', subcategory: 'Bomba Combustible', functionLabel: 'Control Relé Bomba Comb.', wireColor: 'DK GRN/WHT', voltageNote: '+12V Activo', circuitCode: 'CKT 465', notes: 'Activa bobina del relé de bomba de gasolina', validated: true },
  { pinNumber: 10, pinType: 'control', category: 'Encendido', subcategory: 'Módulo / Bobina', functionLabel: 'Control Encendido IC (Módulo)', wireColor: 'WHT', voltageNote: '0-5V Pulso', circuitCode: 'CKT 423', notes: 'Disparo al módulo de encendido / bobina', validated: true },
  { pinNumber: 24, pinType: 'signal_5v', category: 'Sensores de Motor', subcategory: 'Admisión / Aire', functionLabel: 'TPS Señal Mariposa', wireColor: 'DK BLU', voltageNote: '0.5-4.5V', circuitCode: 'CKT 417', notes: '0.5V ralentí -> 4.5V acelerador a fondo', validated: true },
  { pinNumber: 25, pinType: 'signal_5v', category: 'Sensores de Motor', subcategory: 'Temperatura', functionLabel: 'IAT Señal Temp. Aire', wireColor: 'TAN', voltageNote: '0.5-4.5V', circuitCode: 'CKT 472', notes: 'Sensor temperatura de aire de admisión' },
  { pinNumber: 26, pinType: 'ground', category: 'Sensores de Motor', subcategory: 'Admisión / Aire', functionLabel: 'TPS Baja Referencia', wireColor: 'BLK', voltageNote: '0V Ref', circuitCode: 'CKT 452', notes: 'Masa de referencia sensor TPS', validated: true },
  { pinNumber: 31, pinType: 'signal_5v', category: 'Sensores de Motor', subcategory: 'Admisión / Aire', functionLabel: 'MAF Señal Flujo Aire', wireColor: 'YEL', voltageNote: 'Frec. 2-10kHz', circuitCode: 'CKT 492', notes: 'Señal de frecuencia digital 5V MAF', validated: true },
  { pinNumber: 32, pinType: 'signal_5v', category: 'Sensores de Motor', subcategory: 'Admisión / Aire', functionLabel: 'MAP Señal Presión Múltiple', wireColor: 'LT GRN', voltageNote: '1.0-4.8V', circuitCode: 'CKT 432', notes: 'Señal analógica vacío/presión múltiple', validated: true },
  { pinNumber: 40, pinType: 'ground', category: 'Alimentación y Masas', subcategory: 'Masas PCM', functionLabel: 'Masa PCM (C2)', wireColor: 'BLK/WHT', voltageNote: '0V GND', circuitCode: 'CKT 451', notes: 'Tierra conector Rojo', validated: true },
  { pinNumber: 46, pinType: 'control', category: 'Tablero / Testigos', subcategory: 'Check Engine', functionLabel: 'Luz MIL (Check Engine)', wireColor: 'BRN/WHT', voltageNote: 'Pulso GND', circuitCode: 'CKT 419', notes: 'Control testigo tablero' },
  { pinNumber: 48, pinType: 'power_5v', category: 'Alimentación y Masas', subcategory: 'Referencia +5V', functionLabel: 'Ref +5V Sensores Aux.', wireColor: 'GRY', voltageNote: '+5.0V Ref', circuitCode: 'CKT 2700', notes: 'Alimentación 5V sensores conector C2' },
  { pinNumber: 76, pinType: 'control', category: 'Control Ralentí', subcategory: 'Válvula IAC', functionLabel: 'IAC Bobina A Alta', wireColor: 'LT BLU/WHT', voltageNote: '12V Stepper', circuitCode: 'CKT 1747', notes: 'Válvula ralentí IAC' },
  { pinNumber: 77, pinType: 'control', category: 'Control Ralentí', subcategory: 'Válvula IAC', functionLabel: 'IAC Bobina A Baja', wireColor: 'LT BLU/BLK', voltageNote: '12V Stepper', circuitCode: 'CKT 1748', notes: 'Válvula ralentí IAC' },
  { pinNumber: 78, pinType: 'control', category: 'Control Ralentí', subcategory: 'Válvula IAC', functionLabel: 'IAC Bobina B Alta', wireColor: 'LT GRN/WHT', voltageNote: '12V Stepper', circuitCode: 'CKT 1749', notes: 'Válvula ralentí IAC' },
  { pinNumber: 79, pinType: 'control', category: 'Control Ralentí', subcategory: 'Válvula IAC', functionLabel: 'IAC Bobina B Baja', wireColor: 'LT GRN/BLK', voltageNote: '12V Stepper', circuitCode: 'CKT 1750', notes: 'Válvula ralentí IAC' },
  { pinNumber: 80, pinType: 'ground', category: 'Alimentación y Masas', subcategory: 'Masas Sensores', functionLabel: 'Masa Baja Ref (ECT/IAT)', wireColor: 'BLK', voltageNote: '0V Ref', circuitCode: 'CKT 452', notes: 'Retorno de tierra sensores ECT/IAT', validated: true },
];

export async function seedPinTypesIfEmpty(): Promise<void> {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM pin_type_definitions');
  if (rows[0].count > 0) return;

  for (const pt of DEFAULT_PIN_TYPES) {
    await pool.query(
      `INSERT INTO pin_type_definitions
         (key, label, short_label, voltage_hint, color_hex, is_dark_surface, is_system, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7)
       ON CONFLICT (key) DO NOTHING`,
      [pt.key, pt.label, pt.short_label, pt.voltage_hint, pt.color_hex, pt.is_dark_surface, pt.sort_order]
    );
  }
}

/**
 * Non-destructive backfill: if the Blazer 2001 already exists from before categories
 * were added, populate category & subcategory only on pins where category is empty.
 */
export async function backfillBlazerCategories(): Promise<void> {
  const vRes = await pool.query(
    "SELECT id FROM vehicles WHERE make = 'Chevrolet' AND model = 'Blazer' AND year = 2001 LIMIT 1"
  );
  if (vRes.rows.length === 0) return;
  const vehicleId = vRes.rows[0].id;

  const connsRes = await pool.query(
    'SELECT id, code FROM ecu_connectors WHERE vehicle_id = $1',
    [vehicleId]
  );

  for (const conn of connsRes.rows) {
    const seedList =
      conn.code === 'C1'
        ? BLAZER_2001_BLUE_PINS
        : conn.code === 'C2'
          ? BLAZER_2001_RED_PINS
          : [];

    for (const s of seedList) {
      await pool.query(
        `UPDATE ecu_pins
         SET category = $1, subcategory = $2
         WHERE ecu_connector_id = $3
           AND pin_label = $4
           AND (category IS NULL OR category = '')`,
        [s.category, s.subcategory, conn.id, String(s.pinNumber)]
      );
    }
  }
}

export async function seedWireColorsIfEmpty(): Promise<void> {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM wire_color_definitions');
  if (rows[0].count === 0) {
    for (const wc of DEFAULT_WIRE_COLORS) {
      await pool.query(
        `INSERT INTO wire_color_definitions (code, name, primary_hex, stripe_hex, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO NOTHING`,
        [wc.code, wc.name, wc.primary_hex, wc.stripe_hex, wc.sort_order]
      );
    }
  }

  // Seed comprehensive Spanish / DIN / SAE wire color translation table if empty
  const trRes = await pool.query('SELECT COUNT(*)::int AS count FROM wire_color_translations');
  if (trRes.rows[0].count === 0) {
    const DEFAULT_TRANSLATIONS: Array<[string, string, string]> = [
      // Español completo
      ['NEGRO', 'BLK', 'Español'],
      ['NEGRA', 'BLK', 'Español'],
      ['BLANCO', 'WHT', 'Español'],
      ['BLANCA', 'WHT', 'Español'],
      ['ROJO', 'RED', 'Español'],
      ['ROJA', 'RED', 'Español'],
      ['ROSADO', 'PNK', 'Español'],
      ['ROSADA', 'PNK', 'Español'],
      ['ROSA', 'PNK', 'Español'],
      ['NARANJA', 'ORN', 'Español'],
      ['ANARANJADO', 'ORN', 'Español'],
      ['ANARANJADA', 'ORN', 'Español'],
      ['AMARILLO', 'YEL', 'Español'],
      ['AMARILLA', 'YEL', 'Español'],
      ['VERDE', 'GRN', 'Español'],
      ['VERDE CLARO', 'LT GRN', 'Español'],
      ['VERDE CLARA', 'LT GRN', 'Español'],
      ['VERDE LIMON', 'LT GRN', 'Español'],
      ['VERDE OSCURO', 'DK GRN', 'Español'],
      ['VERDE OSCURA', 'DK GRN', 'Español'],
      ['AZUL', 'BLU', 'Español'],
      ['AZUL CLARO', 'LT BLU', 'Español'],
      ['CELESTE', 'LT BLU', 'Español'],
      ['TURQUESA', 'LT BLU', 'Español'],
      ['AZUL OSCURO', 'DK BLU', 'Español'],
      ['AZUL MARINO', 'DK BLU', 'Español'],
      ['MORADO', 'PPL', 'Español'],
      ['MORADA', 'PPL', 'Español'],
      ['VIOLETA', 'PPL', 'Español'],
      ['PURPURA', 'PPL', 'Español'],
      ['LILA', 'PPL', 'Español'],
      ['GRIS', 'GRY', 'Español'],
      ['PLOMO', 'GRY', 'Español'],
      ['PLATEADO', 'GRY', 'Español'],
      ['PLATA', 'GRY', 'Español'],
      ['BEIGE', 'TAN', 'Español'],
      ['CREMA', 'TAN', 'Español'],
      ['CANELA', 'TAN', 'Español'],
      ['HABANO', 'TAN', 'Español'],
      ['ARENA', 'TAN', 'Español'],
      ['MARRON', 'BRN', 'Español'],
      ['CAFE', 'BRN', 'Español'],
      ['PARDO', 'BRN', 'Español'],
      ['CHOCOLATE', 'BRN', 'Español'],
      ['CASTANO', 'BRN', 'Español'],
      // Abreviaturas comunes en español y otros fabricantes (Ford, Toyota, Nissan, VW, GM)
      ['NEG', 'BLK', 'Abrev. ES'],
      ['NG', 'BLK', 'Abrev. ES'],
      ['BLA', 'WHT', 'Abrev. ES'],
      ['BLC', 'WHT', 'Abrev. ES'],
      ['ROJ', 'RED', 'Abrev. ES'],
      ['RJ', 'RED', 'Abrev. ES'],
      ['ROS', 'PNK', 'Abrev. ES'],
      ['NAR', 'ORN', 'Abrev. ES'],
      ['AMA', 'YEL', 'Abrev. ES'],
      ['AM', 'YEL', 'Abrev. ES'],
      ['VER', 'GRN', 'Abrev. ES'],
      ['VD', 'GRN', 'Abrev. ES'],
      ['AZU', 'BLU', 'Abrev. ES'],
      ['AZ', 'BLU', 'Abrev. ES'],
      ['CEL', 'LT BLU', 'Abrev. ES'],
      ['MOR', 'PPL', 'Abrev. ES'],
      ['VIO', 'PPL', 'Abrev. ES'],
      ['GRI', 'GRY', 'Abrev. ES'],
      ['MAR', 'BRN', 'Abrev. ES'],
      ['CAF', 'BRN', 'Abrev. ES'],
      // Códigos cortos de 1-2 letras (Toyota/Nissan/Honda/VW)
      ['BK', 'BLK', 'Código corto'],
      ['B', 'BLK', 'Código corto'],
      ['WH', 'WHT', 'Código corto'],
      ['W', 'WHT', 'Código corto'],
      ['RD', 'RED', 'Código corto'],
      ['R', 'RED', 'Código corto'],
      ['PK', 'PNK', 'Código corto'],
      ['OG', 'ORN', 'Código corto'],
      ['OR', 'ORN', 'Código corto'],
      ['O', 'ORN', 'Código corto'],
      ['YE', 'YEL', 'Código corto'],
      ['YL', 'YEL', 'Código corto'],
      ['Y', 'YEL', 'Código corto'],
      ['GN', 'GRN', 'Código corto'],
      ['G', 'GRN', 'Código corto'],
      ['LG', 'LT GRN', 'Código corto'],
      ['DG', 'DK GRN', 'Código corto'],
      ['BU', 'BLU', 'Código corto'],
      ['BL', 'BLU', 'Código corto'],
      ['L', 'BLU', 'Código corto (Toyota/Nissan)'],
      ['LB', 'LT BLU', 'Código corto'],
      ['SB', 'LT BLU', 'Sky Blue'],
      ['DB', 'DK BLU', 'Código corto'],
      ['PU', 'PPL', 'Código corto'],
      ['VT', 'PPL', 'Violet'],
      ['V', 'PPL', 'Violet'],
      ['GY', 'GRY', 'Código corto'],
      ['GR', 'GRY', 'Gray'],
      ['BN', 'BRN', 'Código corto'],
      ['BR', 'BRN', 'Brown'],
      ['TN', 'TAN', 'Tan'],
      ['BLACK', 'BLK', 'Inglés'],
      ['WHITE', 'WHT', 'Inglés'],
      ['YELLOW', 'YEL', 'Inglés'],
      ['GREEN', 'GRN', 'Inglés'],
      ['LIGHT GREEN', 'LT GRN', 'Inglés'],
      ['DARK GREEN', 'DK GRN', 'Inglés'],
      ['BLUE', 'BLU', 'Inglés'],
      ['LIGHT BLUE', 'LT BLU', 'Inglés'],
      ['DARK BLUE', 'DK BLU', 'Inglés'],
      ['PURPLE', 'PPL', 'Inglés'],
      ['VIOLET', 'PPL', 'Inglés'],
      ['GRAY', 'GRY', 'Inglés'],
      ['GREY', 'GRY', 'Inglés'],
      ['PINK', 'PNK', 'Inglés'],
      ['ORANGE', 'ORN', 'Inglés'],
      ['BROWN', 'BRN', 'Inglés'],
    ];

    for (const [src, target, notes] of DEFAULT_TRANSLATIONS) {
      await pool.query(
        `INSERT INTO wire_color_translations (source_term, target_code, notes)
         VALUES ($1, $2, $3)
         ON CONFLICT (source_term) DO NOTHING`,
        [src, target, notes]
      );
    }
  }
}

export async function seedPlansAndUsersIfEmpty(): Promise<number | null> {
  const DEFAULT_PLANS = [
    {
      code: 'starter_20',
      name: 'Plan Inicial',
      price_usd: 20,
      pricing_mode: 'per_ecu',
      price_per_ecu_usd: 20,
      max_ecus: null,
      allow_colors: false,
      allow_connectors: false,
      allow_wiring_diagram: false,
      allow_export: false,
      allow_print: true,
      allow_create: false,
      allow_edit: false,
      max_technicians: 1,
      description:
        '$20/mes por cada ECU elegida (sin límite de cantidad): vista normal completa y reporte básico imprimible en blanco y negro (sin colores en impresión, sin diagrama ni descargas).',
      sort_order: 1,
    },
    {
      code: 'pro_40',
      name: 'Plan Profesional Color',
      price_usd: 100,
      pricing_mode: 'fixed',
      price_per_ecu_usd: 20,
      max_ecus: null,
      allow_colors: true,
      allow_connectors: true,
      allow_wiring_diagram: false,
      allow_export: true,
      allow_print: true,
      allow_create: false,
      allow_edit: false,
      max_technicians: 5,
      description:
        'Sin límite de ECUs aprobadas: impresión y descarga completa (PNG/SVG) de reportes, conectores y pines a colores (sin diagrama interactivo de cableado).',
      sort_order: 2,
    },
    {
      code: 'unlimited_100',
      name: 'Plan Ilimitado',
      price_usd: 200,
      pricing_mode: 'fixed',
      price_per_ecu_usd: 20,
      max_ecus: null,
      allow_colors: true,
      allow_connectors: true,
      allow_wiring_diagram: true,
      allow_export: true,
      allow_print: true,
      allow_create: false,
      allow_edit: false,
      max_technicians: null,
      description:
        'Sin límite de ECUs aprobadas: nivel premium total — incluye Diagrama de Cableado Interactivo + impresión y descarga completa (PNG/SVG) a colores.',
      sort_order: 3,
    },
  ];

  for (const p of DEFAULT_PLANS) {
    await pool.query(
      `INSERT INTO subscription_plans
         (code, name, price_usd, pricing_mode, price_per_ecu_usd, max_ecus, allow_colors, allow_connectors, allow_wiring_diagram, allow_export, allow_print, allow_create, allow_edit, max_technicians, description, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       ON CONFLICT (code) DO NOTHING`,
      [
        p.code,
        p.name,
        p.price_usd,
        p.pricing_mode,
        p.price_per_ecu_usd,
        p.max_ecus,
        p.allow_colors,
        p.allow_connectors,
        p.allow_wiring_diagram,
        p.allow_export,
        p.allow_print,
        p.allow_create,
        p.allow_edit,
        p.max_technicians,
        p.description,
        p.sort_order,
      ]
    );
  }

  const plansRes = await pool.query('SELECT id, code FROM subscription_plans');
  const planByCode = new Map<string, number>();
  for (const r of plansRes.rows) planByCode.set(r.code, r.id);

  const usersCountRes = await pool.query('SELECT COUNT(*)::int AS count FROM users');
  let adminId: number | null = null;

  if (usersCountRes.rows[0].count === 0) {
    const adminRes = await pool.query(
      `INSERT INTO users
         (full_name, email, password_hash, role, is_active, plan_id, subscription_status, can_create, can_edit, can_export, notes)
       VALUES ($1, $2, $3, 'admin', TRUE, $4, 'active', TRUE, TRUE, TRUE, $5)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [
        'Administrador Principal',
        'admin@pinoutlab.com',
        hashPassword('Admin123!'),
        planByCode.get('unlimited_100') ?? null,
        'Cuenta administradora del sistema',
      ]
    );
    if (adminRes.rows.length > 0) {
      adminId = adminRes.rows[0].id;
    } else {
      const existingAdmin = await pool.query("SELECT id FROM users WHERE email = 'admin@pinoutlab.com'");
      adminId = existingAdmin.rows[0]?.id ?? null;
    }

    const subRes = await pool.query(
      `INSERT INTO users
         (full_name, email, password_hash, role, is_active, plan_id, subscription_status, subscription_expires_at, can_create, can_edit, can_export, notes)
       VALUES ($1, $2, $3, 'subscriber', TRUE, $4, 'active', NOW() + INTERVAL '30 days', TRUE, TRUE, TRUE, $5)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [
        'Taller Demo (Suscriptor)',
        'suscriptor@pinoutlab.com',
        hashPassword('Demo123!'),
        planByCode.get('starter_20') ?? null,
        'Cuenta suscriptor de demostración (Plan Inicial $20 - 10 ECUs)',
      ]
    );
    let subscriberId: number | null = subRes.rows[0]?.id ?? null;
    if (!subscriberId) {
      const existingSub = await pool.query("SELECT id FROM users WHERE email = 'suscriptor@pinoutlab.com'");
      subscriberId = existingSub.rows[0]?.id ?? null;
    }

    await pool.query(
      `INSERT INTO users
         (full_name, email, password_hash, role, is_active, plan_id, subscription_status, parent_subscriber_id, can_create, can_edit, can_export, notes)
       VALUES ($1, $2, $3, 'technician', TRUE, $4, 'active', $5, FALSE, FALSE, FALSE, $6)
       ON CONFLICT (email) DO NOTHING`,
      [
        'Carlos Técnico (Solo Lectura)',
        'tecnico@pinoutlab.com',
        hashPassword('Demo123!'),
        planByCode.get('starter_20') ?? null,
        subscriberId,
        'Técnico asociado al Taller Demo (permisos configurables por Admin o Suscriptor)',
      ]
    );

    console.log('Planes ($20/$40/$100) y usuarios base creados (admin, suscriptor, tecnico)');
  } else {
    const aRes = await pool.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1");
    adminId = aRes.rows[0]?.id ?? null;
  }

  // Ensure existing seeded Blazer 2001 has owner_id & is_public_catalog=TRUE so all roles can view it
  if (adminId) {
    await pool.query(
      `UPDATE vehicles
       SET owner_id = COALESCE(owner_id, $1),
           is_public_catalog = CASE WHEN make = 'Chevrolet' AND model = 'Blazer' AND year = 2001 THEN TRUE ELSE is_public_catalog END
       WHERE owner_id IS NULL`,
      [adminId]
    );
  }

  return adminId;
}

export async function seedIfEmpty(): Promise<void> {
  const adminId = await seedPlansAndUsersIfEmpty();
  await seedPinTypesIfEmpty();
  await seedWireColorsIfEmpty();

  const { rows: existing } = await pool.query('SELECT COUNT(*)::int AS count FROM vehicles');
  if (existing[0].count > 0) {
    await backfillBlazerCategories();
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const vehicleRes = await client.query(
      `INSERT INTO vehicles (make, model, year, engine, ecu_code, validation_status, notes, owner_id, is_public_catalog)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
       RETURNING id`,
      [
        'Chevrolet',
        'Blazer',
        2001,
        '4.3L V6 Vortec (VIN W)',
        'GM PCM 12200411 (0411)',
        'en_progreso',
        'PCM de 2 conectores de 80 pines cada uno (C1 Azul y C2 Rojo). Disposición: 2 filas x 40 columnas, Pin 1 arriba izquierda a Pin 80 abajo derecha. Datos base precargados para validar en vehículo/banco.',
        adminId,
      ]
    );
    const vehicleId: number = vehicleRes.rows[0].id;

    const createEcuConnector = async (
      name: string,
      code: string,
      shellColor: string,
      sortOrder: number,
      notes: string,
      seedPins: PinSeed[]
    ): Promise<Map<number, number>> => {
      const connRes = await client.query(
        `INSERT INTO ecu_connectors
           (vehicle_id, name, code, shell_color, rows, cols, numbering_type, numbering_direction, sort_order, notes)
         VALUES ($1, $2, $3, $4, 2, 40, 'numeric', 'row_ltr', $5, $6)
         RETURNING id`,
        [vehicleId, name, code, shellColor, sortOrder, notes]
      );
      const connectorId: number = connRes.rows[0].id;

      const seedMap = new Map<number, PinSeed>();
      for (const p of seedPins) seedMap.set(p.pinNumber, p);

      const pinNumberToId = new Map<number, number>();

      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 40; c++) {
          const pinNum = r * 40 + c + 1;
          const label = generatePinLabel(r, c, 2, 40, 'numeric', 'row_ltr');
          const seed = seedMap.get(pinNum);

          const pinRes = await client.query(
            `INSERT INTO ecu_pins
               (ecu_connector_id, row_index, col_index, pin_label, pin_type, category, subcategory, function_label, wire_color, voltage_note, circuit_code, notes, validated)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
             RETURNING id`,
            [
              connectorId,
              r,
              c,
              label,
              seed?.pinType ?? 'unused',
              seed?.category ?? '',
              seed?.subcategory ?? '',
              seed?.functionLabel ?? '',
              seed?.wireColor ?? '',
              seed?.voltageNote ?? '',
              seed?.circuitCode ?? '',
              seed?.notes ?? '',
              seed?.validated ?? false,
            ]
          );
          pinNumberToId.set(pinNum, pinRes.rows[0].id);
        }
      }

      return pinNumberToId;
    };

    const bluePins = await createEcuConnector(
      'C1 - Conector Azul',
      'C1',
      'blue',
      0,
      'Conector principal azul (80 pines). Maneja alimentaciones +12V, masas, CKP, CMP, Class 2 OBD2 e inyectores.',
      BLAZER_2001_BLUE_PINS
    );

    const redPins = await createEcuConnector(
      'C2 - Conector Rojo',
      'C2',
      'red',
      1,
      'Conector secundario rojo (80 pines). Maneja TPS, MAP, MAF, IAT, IAC, módulo de encendido y relé de bomba.',
      BLAZER_2001_RED_PINS
    );

    const createComponent = async (cfg: {
      name: string;
      code: string;
      accentColor: string;
      rows: number;
      cols: number;
      numberingType: 'alpha' | 'numeric';
      notes: string;
      sortOrder: number;
      pins: Array<{
        rowIndex: number;
        colIndex: number;
        pinLabel: string;
        ecuPinId: number | null;
        pinType: string;
        functionLabel: string;
        wireColor: string;
        voltageNote: string;
        notes?: string;
      }>;
    }) => {
      const compRes = await client.query(
        `INSERT INTO component_connectors
           (vehicle_id, name, code, accent_color, rows, cols, numbering_type, notes, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          vehicleId,
          cfg.name,
          cfg.code,
          cfg.accentColor,
          cfg.rows,
          cfg.cols,
          cfg.numberingType,
          cfg.notes,
          cfg.sortOrder,
        ]
      );
      const compId: number = compRes.rows[0].id;

      for (const p of cfg.pins) {
        await client.query(
          `INSERT INTO component_pins
             (component_connector_id, row_index, col_index, pin_label, ecu_pin_id, pin_type, function_label, wire_color, voltage_note, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            compId,
            p.rowIndex,
            p.colIndex,
            p.pinLabel,
            p.ecuPinId,
            p.pinType,
            p.functionLabel,
            p.wireColor,
            p.voltageNote,
            p.notes ?? '',
          ]
        );
      }
    };

    await createComponent({
      name: 'Sensor CKP (Posición Cigüeñal)',
      code: 'CKP',
      accentColor: '#0EA5E9',
      rows: 1,
      cols: 3,
      numberingType: 'alpha',
      notes: 'Sensor efecto Hall 3 cables ubicado en la tapa de distribución delantera.',
      sortOrder: 0,
      pins: [
        { rowIndex: 0, colIndex: 0, pinLabel: 'A', ecuPinId: bluePins.get(2) ?? null, pinType: 'power_12v', functionLabel: 'Alimentación +12V CKP', wireColor: 'LT GRN', voltageNote: '+12V Ign' },
        { rowIndex: 0, colIndex: 1, pinLabel: 'B', ecuPinId: bluePins.get(21) ?? null, pinType: 'ground', functionLabel: 'Masa / Baja Ref CKP', wireColor: 'PPL', voltageNote: '0V GND' },
        { rowIndex: 0, colIndex: 2, pinLabel: 'C', ecuPinId: bluePins.get(12) ?? null, pinType: 'signal_5v', functionLabel: 'Señal 3X CKP', wireColor: 'YEL', voltageNote: '0-5V Pulso' },
      ],
    });

    await createComponent({
      name: 'Sensor CMP (Posición Árbol de Levas)',
      code: 'CMP',
      accentColor: '#8B5CF6',
      rows: 1,
      cols: 3,
      numberingType: 'alpha',
      notes: 'Ubicado en el distribuidor. Trabaja en sincronía con el CKP.',
      sortOrder: 1,
      pins: [
        { rowIndex: 0, colIndex: 0, pinLabel: 'A', ecuPinId: bluePins.get(8) ?? null, pinType: 'power_5v', functionLabel: 'Ref +5V / Alim. CMP', wireColor: 'GRY', voltageNote: '+5V Ref' },
        { rowIndex: 0, colIndex: 1, pinLabel: 'B', ecuPinId: bluePins.get(23) ?? null, pinType: 'ground', functionLabel: 'Masa CMP', wireColor: 'PNK/BLK', voltageNote: '0V GND' },
        { rowIndex: 0, colIndex: 2, pinLabel: 'C', ecuPinId: bluePins.get(3) ?? null, pinType: 'signal_5v', functionLabel: 'Señal CMP', wireColor: 'BRN/WHT', voltageNote: '0-5V Pulso' },
      ],
    });

    await createComponent({
      name: 'Sensor TPS (Posición Mariposa)',
      code: 'TPS',
      accentColor: '#F59E0B',
      rows: 1,
      cols: 3,
      numberingType: 'alpha',
      notes: 'Potenciómetro de 3 pines en el cuerpo de aceleración.',
      sortOrder: 2,
      pins: [
        { rowIndex: 0, colIndex: 0, pinLabel: 'A', ecuPinId: bluePins.get(8) ?? null, pinType: 'power_5v', functionLabel: 'Referencia +5V TPS', wireColor: 'GRY', voltageNote: '+5.0V' },
        { rowIndex: 0, colIndex: 1, pinLabel: 'B', ecuPinId: redPins.get(26) ?? null, pinType: 'ground', functionLabel: 'Baja Referencia TPS', wireColor: 'BLK', voltageNote: '0V GND' },
        { rowIndex: 0, colIndex: 2, pinLabel: 'C', ecuPinId: redPins.get(24) ?? null, pinType: 'signal_5v', functionLabel: 'Señal TPS', wireColor: 'DK BLU', voltageNote: '0.5-4.5V' },
      ],
    });

    await createComponent({
      name: 'Sensor MAP (Presión Absoluta)',
      code: 'MAP',
      accentColor: '#10B981',
      rows: 1,
      cols: 3,
      numberingType: 'alpha',
      notes: 'Montado sobre el pleno de admisión.',
      sortOrder: 3,
      pins: [
        { rowIndex: 0, colIndex: 0, pinLabel: 'A', ecuPinId: bluePins.get(54) ?? null, pinType: 'ground', functionLabel: 'Masa MAP', wireColor: 'ORN/BLK', voltageNote: '0V GND' },
        { rowIndex: 0, colIndex: 1, pinLabel: 'B', ecuPinId: redPins.get(32) ?? null, pinType: 'signal_5v', functionLabel: 'Señal MAP', wireColor: 'LT GRN', voltageNote: '1.0-4.8V' },
        { rowIndex: 0, colIndex: 2, pinLabel: 'C', ecuPinId: bluePins.get(48) ?? null, pinType: 'power_5v', functionLabel: 'Referencia +5V MAP', wireColor: 'GRY', voltageNote: '+5.0V' },
      ],
    });

    await createComponent({
      name: 'Alimentación Banco / OBD2',
      code: 'BANCO',
      accentColor: '#EF4444',
      rows: 2,
      cols: 3,
      numberingType: 'numeric',
      notes: 'Conexión rápida mínima para energizar y escanear el PCM 0411 en banco de pruebas.',
      sortOrder: 4,
      pins: [
        { rowIndex: 0, colIndex: 0, pinLabel: '1', ecuPinId: bluePins.get(20) ?? null, pinType: 'power_12v', functionLabel: '+12V Batería (C1-20)', wireColor: 'ORN', voltageNote: '+12V Bat' },
        { rowIndex: 0, colIndex: 1, pinLabel: '2', ecuPinId: bluePins.get(57) ?? null, pinType: 'power_12v', functionLabel: '+12V Batería (C1-57)', wireColor: 'ORN', voltageNote: '+12V Bat' },
        { rowIndex: 0, colIndex: 2, pinLabel: '3', ecuPinId: bluePins.get(19) ?? null, pinType: 'power_12v', functionLabel: '+12V Ignición (C1-19)', wireColor: 'PNK', voltageNote: '+12V Ign' },
        { rowIndex: 1, colIndex: 0, pinLabel: '4', ecuPinId: bluePins.get(1) ?? null, pinType: 'ground', functionLabel: 'Masa PCM (C1-1)', wireColor: 'BLK/WHT', voltageNote: '0V GND' },
        { rowIndex: 1, colIndex: 1, pinLabel: '5', ecuPinId: bluePins.get(40) ?? null, pinType: 'ground', functionLabel: 'Masa PCM (C1-40)', wireColor: 'BLK/WHT', voltageNote: '0V GND' },
        { rowIndex: 1, colIndex: 2, pinLabel: '6', ecuPinId: bluePins.get(58) ?? null, pinType: 'comm', functionLabel: 'OBD2 Pin 2 Class 2', wireColor: 'PPL', voltageNote: 'J1850 VPW' },
      ],
    });

    await client.query('COMMIT');
    console.log('Seed inicial cargado: Chevrolet Blazer 2001 (PCM 0411 - C1 Azul / C2 Rojo)');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
