import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Cargar .env.supabase si existe y se solicita con --supabase, o .env por defecto
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');
const useSupabaseEnv = process.argv.includes('--supabase');
const envFile = useSupabaseEnv
  ? path.join(serverRoot, '.env.supabase')
  : path.join(serverRoot, '.env');

if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile, override: true });
  console.log(`Variables cargadas desde ${path.basename(envFile)}`);
} else {
  dotenv.config();
}

const { initDatabase, pool } = await import('./db.js');
const { seedIfEmpty } = await import('./seed.js');

async function main() {
  try {
    console.log('Aplicando schema.sql...');
    await initDatabase();
    console.log('Ejecutando seed inicial (si faltan datos)...');
    await seedIfEmpty();
    console.log('Base de datos PinoutLab lista.');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Error configurando la base de datos:', err);
  process.exit(1);
});
