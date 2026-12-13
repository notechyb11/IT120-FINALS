// All settings come from environment variables, so the same Docker image
// can run anywhere without code changes. Passwords are never hard-coded.

const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  storeName: process.env.STORE_NAME || 'Tres Tindahan',
  lowStockThreshold: parseInt(process.env.LOW_STOCK_THRESHOLD || '5', 10),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'tindahan',
    user: process.env.DB_USER || 'tindahan',
    password: process.env.DB_PASSWORD,
  },
};

if (!config.db.password) {
  console.error('DB_PASSWORD is not set. Copy .env.example to .env and set a password.');
  process.exit(1);
}

module.exports = config;
