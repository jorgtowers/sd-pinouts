/**
 * Enlaza este repositorio con su propio proyecto de Supabase (aparte de SDErp).
 * Uso:
 *   SUPABASE_PROJECT_REF=tu_project_ref npm run supabase:link
 *   o: node scripts/supabase-link.mjs tu_project_ref
 */
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectRef = process.argv[2]?.trim() || process.env.SUPABASE_PROJECT_REF?.trim();

if (!projectRef) {
  console.error(
    'Falta el Project Ref de Supabase.\nUso: node scripts/supabase-link.mjs <project-ref>\n  o: $env:SUPABASE_PROJECT_REF="<project-ref>"; npm run supabase:link'
  );
  process.exit(1);
}

execSync(`npx supabase link --project-ref ${projectRef}`, {
  cwd: root,
  stdio: 'inherit',
});
