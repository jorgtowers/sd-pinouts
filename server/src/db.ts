import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

export const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    'postgresql://pinouts:pinouts_secret@localhost:5434/pinouts_db',
});

export function indexToAlpha(index: number): string {
  let n = index;
  let result = '';
  do {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return result;
}

export function generatePinLabel(
  rowIndex: number,
  colIndex: number,
  rows: number,
  cols: number,
  numberingType: string,
  numberingDirection: string = 'row_ltr'
): string {
  let seqIndex: number;
  if (numberingDirection === 'row_rtl') {
    seqIndex = rowIndex * cols + (cols - 1 - colIndex);
  } else if (numberingDirection === 'col_ttb') {
    seqIndex = colIndex * rows + rowIndex;
  } else {
    // row_ltr: Pin 1 top-left, continuing left-to-right row by row, last pin bottom-right
    seqIndex = rowIndex * cols + colIndex;
  }

  if (numberingType === 'alpha') {
    return indexToAlpha(seqIndex);
  }
  if (numberingType === 'alphanumeric') {
    return `${indexToAlpha(rowIndex)}${colIndex + 1}`;
  }
  return String(seqIndex + 1);
}

export async function initDatabase(): Promise<void> {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(__dirname, 'schema.sql'),
    path.join(__dirname, '..', 'src', 'schema.sql'),
  ];
  const schemaPath = candidates.find((p) => fs.existsSync(p));
  if (!schemaPath) {
    throw new Error('No se encontró schema.sql');
  }
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  await pool.query(schemaSql);
}
