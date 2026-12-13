// REPOSITORY PATTERN
// TransactionRepository is the only place that reads and writes the
// stock_transactions table (the history of stock-in and stock-out).

function toTransaction(row) {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    type: row.type,
    quantity: row.quantity,
    note: row.note,
    createdAt: row.created_at,
  };
}

class TransactionRepository {
  constructor(db) {
    this.db = db;
  }

  async create({ productId, productName, type, quantity, note }) {
    const { rows } = await this.db.query(
      `INSERT INTO stock_transactions (product_id, product_name, type, quantity, note)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [productId, productName, type, quantity, note || null]
    );
    return toTransaction(rows[0]);
  }

  async findRecent(limit = 10) {
    const { rows } = await this.db.query(
      'SELECT * FROM stock_transactions ORDER BY created_at DESC, id DESC LIMIT $1',
      [limit]
    );
    return rows.map(toTransaction);
  }
}

module.exports = TransactionRepository;
