const path = require('path');
const express = require('express');
const config = require('./config');
const { pool, withTransaction, waitForDatabase } = require('./db');
const { migrate } = require('./migrate');
const ProductRepository = require('./repositories/ProductRepository');
const TransactionRepository = require('./repositories/TransactionRepository');
const { InventoryService } = require('./services/InventoryService');
const { createApiRouter } = require('./routes/api');

async function main() {
  await waitForDatabase();
  await migrate(pool);

  // Wire the layers together: repositories -> service -> routes.
  const inventory = new InventoryService({
    productRepository: new ProductRepository(pool),
    transactionRepository: new TransactionRepository(pool),
    withTransaction,
    lowStockThreshold: config.lowStockThreshold,
  });

  const app = express();
  app.use(express.json());

  // Front end and its libraries are served locally, so the app also works offline.
  app.use(express.static(path.join(__dirname, '..', 'public')));
  const modules = path.join(__dirname, '..', 'node_modules');
  app.use('/vendor/bootstrap', express.static(path.join(modules, 'bootstrap', 'dist')));
  app.use('/vendor/fontawesome', express.static(path.join(modules, '@fortawesome', 'fontawesome-free')));

  app.use('/api', createApiRouter({ inventory, pool, config }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

  // Errors from the service (400, 404) are shown to the user; anything else is logged.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body must be valid JSON.' });
    }
    const status = err.status || 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : err.message });
  });

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`${config.storeName} running on port ${config.port}`);
  });

  // Stop cleanly when Docker sends SIGTERM (docker stop / compose down).
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
