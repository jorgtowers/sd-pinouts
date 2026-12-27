import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase, pool } from './db.js';
import { seedIfEmpty } from './seed.js';
import { requireAuth } from './auth.js';
import { authRouter } from './routes/auth.js';
import { adminRouter } from './routes/admin.js';
import { vehiclesRouter } from './routes/vehicles.js';
import { ecuConnectorsRouter } from './routes/ecuConnectors.js';
import { pinsRouter } from './routes/pins.js';
import { componentConnectorsRouter } from './routes/componentConnectors.js';
import { pinTypesRouter } from './routes/pinTypes.js';
import { wireColorsRouter } from './routes/wireColors.js';

dotenv.config();

export const app = express();

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.use((req, res, next) => {
  const started = Date.now();
  res.on('finish', () => {
    const elapsed = Date.now() - started;
    if (elapsed > 800) {
      console.warn(`[slow] ${req.method} ${req.originalUrl} ${res.statusCode} (${elapsed}ms)`);
    }
  });
  next();
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'connected' });
  } catch (err) {
    res.status(500).json({
      ok: false,
      database: 'disconnected',
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

// Auth & Admin routes
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);

// Protected workspace routes
app.use('/api/vehicles', requireAuth, vehiclesRouter);
app.use('/api/ecu-connectors', requireAuth, ecuConnectorsRouter);
app.use('/api/pins', requireAuth, pinsRouter);
app.use('/api/component-connectors', requireAuth, componentConnectorsRouter);
app.use('/api/pin-types', requireAuth, pinTypesRouter);
app.use('/api/wire-colors', requireAuth, wireColorsRouter);

let initPromise: Promise<void> | null = null;

/**
 * Inicializa esquema y seed base una sola vez por instancia (compatible con serverless).
 * Si DB_AUTO_INIT=false, solo verifica la conexión con SELECT 1.
 */
export async function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      if (process.env.DB_AUTO_INIT?.trim().toLowerCase() === 'false') {
        await pool.query('SELECT 1');
        return;
      }
      await initDatabase();
      await seedIfEmpty();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function getApp() {
  await ensureInitialized();
  return app;
}
