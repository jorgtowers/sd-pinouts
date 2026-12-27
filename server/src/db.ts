import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

function shouldUseSsl(connectionTarget: string): boolean {
  const envSsl = process.env.DB_SSL?.trim().toLowerCase();
  if (envSsl === 'false' || envSsl === '0') return false;
  if (envSsl === 'true' || envSsl === '1') return true;
  return (
    /supabase\.(co|com)/i.test(connectionTarget) ||
    /sslmode=(require|verify-ca|verify-full)/i.test(connectionTarget)
  );
}

function stripSslModeParam(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.delete('sslmode');
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function buildPoolConfig(): pg.PoolConfig {
  const isServerless = process.env.VERCEL === '1';
  const baseLimits: pg.PoolConfig = {
    max: Number(process.env.DB_POOL_MAX || (isServerless ? 5 : 10)),
    idleTimeoutMillis: isServerless ? 10_000 : 30_000,
    connectionTimeoutMillis: 10_000,
  };

  const rawDatabaseUrl = process.env.DATABASE_URL?.trim();
  if (rawDatabaseUrl) {
    const useSsl = shouldUseSsl(rawDatabaseUrl);
    return {
      ...baseLimits,
      connectionString: useSsl ? stripSslModeParam(rawDatabaseUrl) : rawDatabaseUrl,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }

  const dbHost = process.env.DB_HOST?.trim();
  if (dbHost) {
    const useSsl = shouldUseSsl(dbHost);
    return {
      ...baseLimits,
      host: dbHost,
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USERNAME?.trim() || process.env.DB_USER?.trim() || 'postgres',
      password: process.env.DB_PASSWORD ?? '',
      database: process.env.DB_DATABASE?.trim() || process.env.DB_NAME?.trim() || 'postgres',
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }

  return {
    ...baseLimits,
    connectionString: 'postgresql://pinouts:pinouts_secret@localhost:5434/pinouts_db',
  };
}

export const pool = new Pool(buildPoolConfig());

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
