// Creates the tables on first start and adds sample products when empty.
// Safe to run every time: nothing is recreated if it already exists.

const SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(100)  NOT NULL,
  category    VARCHAR(50)   NOT NULL,
  price       NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  stock       INTEGER       NOT NULL CHECK (stock >= 0),
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_transactions (
  id            SERIAL PRIMARY KEY,
  product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name  VARCHAR(100) NOT NULL,
  type          VARCHAR(3)   NOT NULL CHECK (type IN ('in', 'out')),
  quantity      INTEGER      NOT NULL CHECK (quantity > 0),
  note          VARCHAR(200),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
`;

const SAMPLE_PRODUCTS = [
  ['Lucky Me Pancit Canton', 'Food', 16.0, 48],
  ['Coke Mismo 290ml', 'Beverages', 20.0, 24],
  ['Piattos Cheese', 'Snacks', 18.5, 4],
  ['Safeguard Bar Soap', 'Toiletries', 42.0, 12],
  ['Joy Dishwashing Sachet', 'Household', 8.0, 30],
  ['Kopiko Brown Coffee', 'Beverages', 9.0, 0],
];

async function migrate(pool) {
  await pool.query(SCHEMA);
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM products');
  if (rows[0].count === 0) {
    for (const p of SAMPLE_PRODUCTS) {
      await pool.query(
        'INSERT INTO products (name, category, price, stock) VALUES ($1, $2, $3, $4)',
        p
      );
    }
    console.log(`Added ${SAMPLE_PRODUCTS.length} sample products`);
  }
}

module.exports = { migrate };
