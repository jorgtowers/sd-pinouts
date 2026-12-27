/**
 * Compara la BD local (Docker) con Supabase (Pinouts-DB) y sincroniza esquema + datos
 * respetando el orden de llaves foráneas (FK) y ajustando secuencias SERIAL.
 *
 * Configuración:
 *   Local  → server/.env          (Docker localhost:5434)
 *   Remoto → server/.env.supabase (Transaction pooler Supabase :6543)
 *
 * Uso:
 *   node scripts/sync-local-to-supabase.mjs                  # solo comparar
 *   node scripts/sync-local-to-supabase.mjs --sync           # aplicar schema + insertar faltantes
 *   node scripts/sync-local-to-supabase.mjs --sync --upsert  # aplicar schema + insertar y actualizar con datos locales
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverRoot = path.join(root, 'server');
const pg = require(path.join(serverRoot, 'node_modules', 'pg'));

/** Orden estricto por dependencias FK (padres antes que hijos). Se omite user_sessions (efímera). */
const TABLE_ORDER = [
  'subscription_plans',
  'users',
  'pin_type_definitions',
  'wire_color_definitions',
  'wire_color_translations',
  'vehicles',
  'user_vehicle_access',
  'ecu_connectors',
  'ecu_pins',
  'component_connectors',
  'component_pins',
];

function loadEnv(filePath) {
  const env = {};
  if (!fs.existsSync(filePath)) return env;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

function shouldUseSsl(env, target) {
  const sslRaw = env.DB_SSL?.toLowerCase();
  if (sslRaw === 'false' || sslRaw === '0') return false;
  if (sslRaw === 'true' || sslRaw === '1') return true;
  return /supabase\.(co|com)/i.test(target) || /sslmode=(require|verify-ca|verify-full)/i.test(target);
}

function stripSslModeParam(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.delete('sslmode');
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function buildClientConfig(env, label) {
  if (env.DATABASE_URL) {
    const useSsl = shouldUseSsl(env, env.DATABASE_URL);
    return {
      connectionString: useSsl ? stripSslModeParam(env.DATABASE_URL) : env.DATABASE_URL,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }

  const host = env.DB_HOST;
  const user = env.DB_USERNAME || env.DB_USER;
  const password = env.DB_PASSWORD;
  const database = env.DB_DATABASE || env.DB_NAME || 'postgres';

  if (!host || !user || password === undefined) {
    throw new Error(
      `${label}: faltan DATABASE_URL o DB_HOST/DB_USERNAME/DB_PASSWORD. ` +
        (label === 'Remoto'
          ? 'Copia server/.env.supabase.example → server/.env.supabase y completa las credenciales de Pinouts-DB.'
          : 'Revisa server/.env')
    );
  }

  const useSsl = shouldUseSsl(env, host);
  return {
    host,
    port: Number.parseInt(env.DB_PORT || '5432', 10),
    user,
    password,
    database,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

function describeTarget(env) {
  if (env.DATABASE_URL) {
    try {
      const u = new URL(env.DATABASE_URL);
      return `${u.hostname}:${u.port || 5432}${u.pathname}`;
    } catch {
      return 'DATABASE_URL';
    }
  }
  return `${env.DB_HOST}:${env.DB_PORT || 5432}/${env.DB_DATABASE || 'postgres'}`;
}

function quoteIdent(name) {
  return `"${name.replace(/"/g, '""')}"`;
}

async function listPublicTables(client) {
  const { rows } = await client.query(`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  `);
  return new Set(rows.map((r) => r.tablename));
}

async function fetchOrderedRows(client, table) {
  if (table === 'users') {
    const { rows } = await client.query(
      'SELECT * FROM "users" ORDER BY parent_subscriber_id NULLS FIRST, id ASC'
    );
    return rows;
  }
  const { rows } = await client.query(`SELECT * FROM ${quoteIdent(table)} ORDER BY id ASC`);
  return rows;
}

async function upsertRow(client, table, row, doUpsert) {
  const columns = Object.keys(row);
  const values = columns.map((col) => row[col]);
  const colList = columns.map(quoteIdent).join(', ');
  const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');

  if (doUpsert) {
    const updateCols = columns
      .filter((col) => col !== 'id')
      .map((col) => `${quoteIdent(col)} = EXCLUDED.${quoteIdent(col)}`)
      .join(', ');
    await client.query(
      `INSERT INTO ${quoteIdent(table)} (${colList}) VALUES (${placeholders})
       ON CONFLICT ("id") DO UPDATE SET ${updateCols}`,
      values
    );
  } else {
    await client.query(
      `INSERT INTO ${quoteIdent(table)} (${colList}) VALUES (${placeholders})
       ON CONFLICT DO NOTHING`,
      values
    );
  }
}

async function resetSequence(client, table) {
  await client.query(
    `SELECT setval(
       pg_get_serial_sequence($1, 'id'),
       COALESCE((SELECT MAX(id) FROM ${quoteIdent(table)}), 1),
       EXISTS (SELECT 1 FROM ${quoteIdent(table)})
     )`,
    [`public.${table}`]
  );
}

function printReport(reports) {
  console.log('\n┌─────────────────────────────┬────────┬─────────┬─────────┬──────────┐');
  console.log('│ Tabla                       │ Local  │ Supabase│ Faltan  │ Estado   │');
  console.log('├─────────────────────────────┼────────┼─────────┼─────────┼──────────┤');
  for (const r of reports) {
    const status = r.error
      ? 'ERROR'
      : r.missing === 0 && r.local === r.remote
        ? 'OK'
        : r.missing > 0
          ? 'FALTA'
          : 'DIFF';
    const name = r.table.padEnd(27).slice(0, 27);
    console.log(
      `│ ${name} │ ${String(r.local).padStart(6)} │ ${String(r.remote).padStart(7)} │ ${String(r.missing).padStart(7)} │ ${status.padEnd(8)} │`
    );
    if (r.error) {
      console.log(`│   └ ${r.error.slice(0, 70)}`);
    }
  }
  console.log('└─────────────────────────────┴────────┴─────────┴─────────┴──────────┘');
}

async function main() {
  const doSync = process.argv.includes('--sync');
  const doUpsert = process.argv.includes('--upsert');

  const localEnv = loadEnv(path.join(serverRoot, '.env'));
  const remoteEnv = loadEnv(path.join(serverRoot, '.env.supabase'));

  const local = new pg.Client(buildClientConfig(localEnv, 'Local'));
  const remote = new pg.Client(buildClientConfig(remoteEnv, 'Remoto'));

  console.log('Conectando…');
  console.log(`  Local:  ${describeTarget(localEnv)}`);
  console.log(`  Remoto: ${describeTarget(remoteEnv)}`);

  await local.connect();
  await remote.connect();

  if (doSync) {
    const schemaPath = path.join(serverRoot, 'src', 'schema.sql');
    console.log('Asegurando esquema en Supabase (schema.sql)…');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await remote.query(schemaSql);
  }

  const localTables = await listPublicTables(local);
  const remoteTables = await listPublicTables(remote);

  const reports = [];
  let totalSynced = 0;

  for (const table of TABLE_ORDER) {
    const report = { table, local: 0, remote: 0, missing: 0, synced: 0, error: null };

    try {
      if (!localTables.has(table)) {
        report.error = 'No existe en local';
        reports.push(report);
        continue;
      }
      if (!remoteTables.has(table)) {
        report.error = 'No existe en Supabase (ejecuta con --sync primero)';
        reports.push(report);
        continue;
      }

      const [localRows, remoteRows] = await Promise.all([
        fetchOrderedRows(local, table),
        fetchOrderedRows(remote, table),
      ]);

      report.local = localRows.length;
      report.remote = remoteRows.length;

      const remoteIds = new Set(remoteRows.map((row) => String(row.id)));
      const missingRows = localRows.filter((row) => !remoteIds.has(String(row.id)));
      report.missing = missingRows.length;

      if (doSync) {
        const rowsToWrite = doUpsert ? localRows : missingRows;
        for (const row of rowsToWrite) {
          await upsertRow(remote, table, row, doUpsert);
          report.synced += 1;
          totalSynced += 1;
        }
        await resetSequence(remote, table);
        const after = await remote.query(`SELECT COUNT(*)::int AS c FROM ${quoteIdent(table)}`);
        report.remote = after.rows[0].c;
        report.missing = Math.max(0, report.local - report.remote);
      }

      reports.push(report);
    } catch (err) {
      report.error = err.message;
      reports.push(report);
    }
  }

  printReport(reports);

  const totalMissing = reports.reduce((sum, r) => sum + (r.missing || 0), 0);

  if (doSync) {
    console.log(
      `\n✓ Sincronización completada (${doUpsert ? 'upsert' : 'solo faltantes'}): ${totalSynced} filas procesadas en Supabase.`
    );
  } else if (totalMissing > 0) {
    console.log(`\n→ Hay ${totalMissing} filas en local que faltan en Supabase.`);
    console.log('  Ejecuta: npm run db:sync:supabase');
  } else {
    console.log('\n✓ Local y Supabase están alineados por conteo de filas.');
  }

  await local.end();
  await remote.end();
}

main().catch((err) => {
  console.error('\nError:', err.message);
  process.exit(1);
});
