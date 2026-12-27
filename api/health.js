/** Ping ligero sin inicializar BD — útil para verificar que las funciones Vercel responden. */
module.exports = (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'pinoutlab',
    layer: 'vercel-serverless-function',
    timestamp: new Date().toISOString(),
  });
};
