// REPOSITORY PATTERN
// ProductRepository is the ONLY place that knows how products are stored.
// Routes and services ask it for products ("find all", "create", "update")
// without writing any SQL themselves. If the database changed (for example
// to MySQL), only this file would need to change.
//
// `db` can be the shared pool or a transaction client: both have .query().

function toProduct(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: parseFloat(row.price),
    stock: row.stock,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

class ProductRepository {
  constructor(db) {
    this.db = db;
  }

  async findAll({ search = '', category = '' } = {}) {
    const { rows } = await this.db.query(
      `SELECT * FROM products
        WHERE ($1 = '' OR name ILIKE '%' || $1 || '%')
          AND ($2 = '' OR category = $2)
        ORDER BY name`,
      [search, category]
    );
    return rows.map(toProduct);
  }

  async findById(id) {
    const { rows } = await this.db.query('SELECT * FROM products WHERE id = $1', [id]);
    return rows[0] ? toProduct(rows[0]) : null;
  }

  // Locks the row until the transaction ends, so two stock updates
  // at the same time cannot overwrite each other.
  async findByIdForUpdate(id) {
    const { rows } = await this.db.query('SELECT * FROM products WHERE id = $1 FOR UPDATE', [id]);
    return rows[0] ? toProduct(rows[0]) : null;
  }

  async create({ name, category, price, stock }) {
    const { rows } = await this.db.query(
      `INSERT INTO products (name, category, price, stock)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, category, price, stock]
    );
    return toProduct(rows[0]);
  }

  async update(id, { name, category, price, stock }) {
    const { rows } = await this.db.query(
      `UPDATE products
          SET name = $2, category = $3, price = $4, stock = $5, updated_at = NOW()
        WHERE id = $1 RETURNING *`,
      [id, name, category, price, stock]
    );
    return rows[0] ? toProduct(rows[0]) : null;
  }

  async updateStock(id, newStock) {
    const { rows } = await this.db.query(
      'UPDATE products SET stock = $2, updated_at = NOW() WHERE id = $1 RETURNING *',
      [id, newStock]
    );
    return rows[0] ? toProduct(rows[0]) : null;
  }

  async delete(id) {
    const { rowCount } = await this.db.query('DELETE FROM products WHERE id = $1', [id]);
    return rowCount > 0;
  }

  async getSummary(lowStockThreshold) {
    const { rows } = await this.db.query(
      `SELECT COUNT(*)::int                                        AS "totalProducts",
              COALESCE(SUM(stock), 0)::int                          AS "totalUnits",
              COALESCE(SUM(price * stock), 0)::float                AS "inventoryValue",
              COUNT(*) FILTER (WHERE stock > 0 AND stock <= $1)::int AS "lowStock",
              COUNT(*) FILTER (WHERE stock = 0)::int                 AS "outOfStock"
         FROM products`,
      [lowStockThreshold]
    );
    return rows[0];
  }
}

module.exports = ProductRepository;
