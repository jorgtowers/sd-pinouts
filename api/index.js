let serverModulePromise;

function loadServerModule() {
  if (!serverModulePromise) {
    serverModulePromise = import('../server/dist/app.js').catch((err) => {
      serverModulePromise = null;
      throw err;
    });
  }
  return serverModulePromise;
}

module.exports = async (req, res) => {
  try {
    const { getApp } = await loadServerModule();
    const app = await getApp();
    return app(req, res);
  } catch (error) {
    console.error('PinoutLab API bootstrap failed:', error);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'API initialization failed',
        detail: error?.message ?? String(error),
        hint: 'Verifica DATABASE_URL o DB_HOST/DB_USERNAME/DB_PASSWORD en Vercel (pooler Supabase, puerto 6543, DB_SSL=true)',
      });
    }
  }
};
