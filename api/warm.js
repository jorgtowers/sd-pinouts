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

/** Precalienta Express + pool de BD Supabase para reducir cold starts. */
module.exports = async (_req, res) => {
  const started = Date.now();
  try {
    const { getApp } = await loadServerModule();
    await getApp();
    res.status(200).json({
      status: 'warm',
      service: 'pinoutlab',
      ms: Date.now() - started,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('PinoutLab warm failed:', error);
    res.status(500).json({
      status: 'error',
      detail: error?.message ?? String(error),
      ms: Date.now() - started,
    });
  }
};
