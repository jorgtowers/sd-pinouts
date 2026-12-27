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

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'connected' });
  } catch {
    res.status(500).json({ ok: false, database: 'disconnected' });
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

async function bootstrap() {
  const maxRetries = 10;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await initDatabase();
      await seedIfEmpty();
      break;
    } catch (err) {
      if (attempt === maxRetries) {
        console.error('No se pudo conectar a PostgreSQL:', err);
        process.exit(1);
      }
      console.log(`Esperando a PostgreSQL (intento ${attempt}/${maxRetries})...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  app.listen(PORT, () => {
    console.log(`PinoutLab API corriendo en http://localhost:${PORT}`);
  });
}

bootstrap();
