# Supabase — PinoutLab (`sd-pinouts`)

Esta carpeta configura las migraciones SQL para un proyecto de Supabase **propio e independiente** de SDErp.

## Comandos rápidos

```powershell
# 1. Iniciar sesión en Supabase CLI
npm run supabase:login

# 2. Enlazar con el Project Ref de TU nuevo proyecto PinoutLab
node scripts/supabase-link.mjs <TU_SUPABASE_PROJECT_REF>

# 3. Aplicar migraciones a Supabase
npm run supabase:db:push

# 4. (Opcional) Cargar datos iniciales / usuarios demo desde local
copy server\.env.supabase.example server\.env.supabase
# Edita server\.env.supabase con los datos de tu proyecto Supabase
npm run db:setup:supabase
```

Consulta la guía completa en [deploy/VERCEL.md](../deploy/VERCEL.md).
