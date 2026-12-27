import dotenv from 'dotenv';
import { app, ensureInitialized } from './app.js';

dotenv.config();

const PORT = Number(process.env.PORT || 4000);

async function bootstrap() {
  const maxRetries = 10;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await ensureInitialized();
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
