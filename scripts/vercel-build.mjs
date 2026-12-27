/**
 * Build de producción para Vercel (PinoutLab / sd-pinouts):
 * 1. Compila API Express (server/dist + schema.sql)
 * 2. Compila frontend Vite (client/dist)
 * 3. Si hay credenciales de Supabase en Vercel (proyecto independiente de SDErp),
 *    aplica migraciones pendientes en supabase/migrations/
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function run(command, options = {}) {
  console.log(`\n> ${command}`);
  execSync(command, { cwd: root, stdio: 'inherit', ...options });
}

function pushSupabaseMigrations() {
  const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
  const projectRef = process.env.SUPABASE_PROJECT_REF?.trim();
  const dbPassword =
    process.env.SUPABASE_DB_PASSWORD?.trim() || process.env.DB_PASSWORD?.trim();

  if (!token || !projectRef || !dbPassword) {
    console.log(
      '\nSupabase migrations: omitido (configura SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF y SUPABASE_DB_PASSWORD/DB_PASSWORD en Vercel si deseas migraciones automáticas en build).'
    );
    return;
  }

  const migrationsDir = path.join(root, 'supabase', 'migrations');
  if (!fs.existsSync(migrationsDir)) {
    console.warn('\nSupabase: no hay carpeta supabase/migrations.');
    return;
  }

  console.log(`\nSupabase: enlazando proyecto ${projectRef} y aplicando migraciones...`);
  try {
    run(
      `npx supabase link --project-ref ${projectRef} -p "${dbPassword.replace(/"/g, '')}" --yes`,
      { env: { ...process.env, SUPABASE_ACCESS_TOKEN: token } }
    );
    run('npx supabase db push --yes', {
      env: { ...process.env, SUPABASE_ACCESS_TOKEN: token },
    });
    console.log('\nSupabase: migraciones aplicadas.');
  } catch (error) {
    console.warn('\nSupabase: db push falló (el deploy continúa):', error.message);
  }
}

console.log('PinoutLab Vercel build');
run('npm run build --prefix server');
run('npm run build --prefix client');

if (process.env.VERCEL === '1') {
  pushSupabaseMigrations();
}

console.log('\nBuild completado.');
