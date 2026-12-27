# Despliegue en Vercel + Supabase — PinoutLab (`sd-pinouts`)

Frontend (**React + Vite**) y API (**Express serverless**) en un solo proyecto de **Vercel**, conectado a su propia base de datos PostgreSQL en **Supabase**, completamente **independiente del proyecto SDErp**.

## Arquitectura

```text
Vercel (proyecto independiente: sd-pinouts)
├── client/dist     → SPA estática (React + Vite)
├── api/health.js   → Ping ligero (/api/health)
├── api/warm.js     → Precalentamiento Express + pool BD (/api/warm)
└── api/index.js    → API Express serverless (/api/*)
         │
         ▼
Supabase PostgreSQL (proyecto propio, Transaction pooler :6543 + SSL)
```

---

## 1. Crear proyecto propio en Supabase (aparte de SDErp)

1. Entra a [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**.
2. Crea un proyecto nuevo dedicado a esta app (por ejemplo `sd-pinouts`), guarda bien el **Database Password** y anota su **Project Ref** (lo ves en **Project Settings → General → Reference ID**).
3. Ve a **Project Settings → Database → Connect → Connection string → Transaction pooler** (puerto **6543**, host `*.pooler.supabase.com`).
   > En Vercel serverless **no** uses la conexión directa `db.xxx.supabase.co:5432` — usa siempre el **Transaction pooler (`:6543`)**.

### Migrar datos existentes desde tu Docker local a Supabase (`Pinouts-DB`)

Si ya tienes ECUs, conectores, pines validados y colores cargados en tu PostgreSQL local (`pinouts_postgres`), migra todo a Supabase **antes** del primer arranque (o usando `--upsert`):

```powershell
# 1. Configura la conexión al Transaction pooler de Pinouts-DB (no se sube a Git)
copy server\.env.supabase.example server\.env.supabase
# Edita server\.env.supabase con los datos de tu proyecto Pinouts-DB

# 2. Comparar tablas local vs Supabase
npm run db:sync:compare

# 3. Aplicar esquema y migrar todas las tablas (preserva IDs y ajusta secuencias)
npm run db:sync:supabase

# (Si Supabase ya tenía filas del seed y quieres sobreescribir con tu BD local)
npm run db:sync:supabase:upsert
```

### Inicializar tablas y datos base desde cero (sin Docker)

- **Automático (sin pasos extra):** al hacer el primer deploy en Vercel, `api/index.js` y `api/warm.js` ejecutan automáticamente `schema.sql` + `seedIfEmpty()` de forma idempotente (crea todas las tablas, planes, usuarios base, tipos de pin, colores de cable y la ECU demo Chevrolet Blazer 2001).
- **Manual / desde tu PC (recomendado para verificar antes del primer tráfico):**
  ```powershell
  # Opción 1: Aplicar esquema + seed directo con Node/tsx
  copy server\.env.supabase.example server\.env.supabase
  # Edita server\.env.supabase con la URL del Transaction pooler de TU proyecto Supabase
  npm run db:setup:supabase

  # Opción 2: Usar Supabase CLI para migraciones versionadas
  npm run supabase:login
  node scripts/supabase-link.mjs <TU_PROJECT_REF>
  npm run supabase:db:push
  ```

---

## 2. Crear proyecto propio en Vercel (aparte de SDErp)

1. Entra a [vercel.com](https://vercel.com) → **Add New… → Project**.
2. Importa el repositorio `jorgtowers/sd-pinouts`.
3. Configuración del proyecto:
   - **Root Directory:** `./` (raíz del repositorio; ya incluye `vercel.json`)
   - **Framework Preset:** `Other` (detectado por `vercel.json`)
   - **Build Command / Output Directory:** gestionados automáticamente por `vercel.json` (`npm run vercel:build` → `client/dist`).

---

## 3. Variables de entorno en Vercel

En tu proyecto de Vercel → **Settings → Environment Variables** (marca **Production** y **Preview**).

`DB_PORT=6543`, `DB_DATABASE=postgres` y `DB_SSL=true` ya vienen por defecto en `vercel.json`.

### Conexión a Supabase (elige Opción A o Opción B)

#### Opción A — Cadena única (más rápida)

| Variable | Valor |
|----------|-------|
| `DATABASE_URL` | `postgresql://postgres.<TU_PROJECT_REF>:<TU_DB_PASSWORD>@aws-0-<region>.pooler.supabase.com:6543/postgres` |

#### Opción B — Variables separadas (mismo estilo que SDErp)

| Variable | Valor |
|----------|-------|
| `DB_HOST` | `aws-0-<region>.pooler.supabase.com` |
| `DB_USERNAME` | `postgres.<TU_PROJECT_REF>` |
| `DB_PASSWORD` | *(Database password de tu proyecto Supabase)* |

### Opcional — Migraciones automáticas en cada deploy (`supabase db push`)

Si agregas estas variables, `scripts/vercel-build.mjs` ejecutará `supabase link` + `supabase db push` automáticamente en cada despliegue:

| Variable | Descripción |
|----------|-------------|
| `SUPABASE_PROJECT_REF` | Reference ID de **tu proyecto PinoutLab** en Supabase |
| `SUPABASE_ACCESS_TOKEN` | Token personal desde [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens) |
| `SUPABASE_DB_PASSWORD` | Mismo valor que `DB_PASSWORD` |

> **Nota:** Esta app no usa el SDK cliente de Supabase, por lo que **no** necesitas configurar `NEXT_PUBLIC_SUPABASE_URL` ni `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

Referencia completa: [`.env.vercel.example`](../.env.vercel.example)

---

## 4. Desplegar y verificar

Puedes desplegar haciendo `git push` a `main` (deploy automático en Vercel) o desde CLI:

```powershell
npx vercel          # preview
npx vercel --prod   # producción
```

### Endpoints de verificación

1. **Ping rápido de Vercel (sin BD):**
   `https://<tu-proyecto>.vercel.app/api/health`
2. **Precalentamiento + conexión a Supabase + seed inicial:**
   `https://<tu-proyecto>.vercel.app/api/warm`
3. **Aplicación web:**
   `https://<tu-proyecto>.vercel.app`

### Credenciales iniciales (creadas automáticamente por el seed)

| Rol | Correo | Contraseña |
|-----|--------|------------|
| Administrador | `admin@pinoutlab.com` | `Admin123!` |
| Suscriptor demo | `suscriptor@pinoutlab.com` | `Demo123!` |
| Técnico demo | `tecnico@pinoutlab.com` | `Demo123!` |

> Cambia la contraseña de `admin@pinoutlab.com` desde tu perfil tras el primer inicio de sesión en producción.

---

## 5. Rendimiento y buenas prácticas

- **Precalentamiento (reduce cold starts):** configura un ping cada 5 minutos a `https://<tu-proyecto>.vercel.app/api/warm` (por ejemplo en cron-job.org o UptimeRobot).
- **Acelerar cold starts después del primer deploy:** una vez confirmes que todas las tablas y el seed inicial ya existen en Supabase, puedes agregar `DB_AUTO_INIT=false` en Vercel para omitir `schema.sql` y `seedIfEmpty()` en cada arranque en frío (solo ejecutará `SELECT 1`).
- **Desarrollo local sin cambios:** localmente sigue funcionando igual con Docker (`docker compose up -d`, `npm run dev:server`, `npm run dev:client`).
