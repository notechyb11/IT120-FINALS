// HTTP routes. Each route only reads the request, calls the service,
// and sends back JSON. No SQL and no business rules live here.

const express = require('express');
const { CATEGORIES } = require('../services/InventoryService');

function parseId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    const err = new Error('Invalid product id.');
    err.status = 400;
    throw err;
  }
  return id;
}

// Lets async route handlers pass their errors to the error handler.
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

function createApiRouter({ inventory, pool, config }) {
  const router = express.Router();

  // Health check: proves the web container can reach the database container.
  router.get('/health', wrap(async (req, res) => {
    const { rows } = await pool.query('SELECT NOW() AS time, version() AS version');
    res.json({
      status: 'ok',
      store: config.storeName,
      database: 'connected',
      databaseHost: config.db.host,
      databaseVersion: rows[0].version.split(' ').slice(0, 2).join(' '),
      databaseTime: rows[0].time,
    });
  }));

  router.get('/config', (req, res) => {
    res.json({ storeName: config.storeName, lowStockThreshold: config.lowStockThreshold, categories: CATEGORIES });
  });

  router.get('/summary', wrap(async (req, res) => {
    res.json(await inventory.getSummary());
  }));

  router.get('/products', wrap(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();
    res.json(await inventory.listProducts({ search, category }));
  }));

  router.get('/products/:id', wrap(async (req, res) => {
    res.json(await inventory.getProduct(parseId(req)));
  }));

  router.post('/products', wrap(async (req, res) => {
    res.status(201).json(await inventory.addProduct(req.body));
  }));

  router.put('/products/:id', wrap(async (req, res) => {
    res.json(await inventory.updateProduct(parseId(req), req.body));
  }));

  router.delete('/products/:id', wrap(async (req, res) => {
    await inventory.deleteProduct(parseId(req));
    res.status(204).end();
  }));

  router.post('/products/:id/stock', wrap(async (req, res) => {
    res.status(201).json(await inventory.recordStockMovement(parseId(req), req.body));
  }));

  router.get('/transactions', wrap(async (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit || '10', 10) || 10, 1), 100);
    res.json(await inventory.recentTransactions(limit));
  }));

  return router;
}

module.exports = { createApiRouter };
