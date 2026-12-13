// Business rules of the store. The service decides WHAT should happen
// (validation, "you cannot sell more than you have") and uses the
// repositories for HOW data is saved. It never writes SQL itself.

const ProductRepository = require('../repositories/ProductRepository');
const TransactionRepository = require('../repositories/TransactionRepository');

const CATEGORIES = ['Food', 'Beverages', 'Snacks', 'Toiletries', 'Household', 'Others'];

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.status = 404;
  }
}

function validateProduct(input) {
  const name = String(input.name || '').trim();
  const category = String(input.category || '').trim();
  const price = Number(input.price);
  const stock = Number(input.stock);

  if (!name) throw new ValidationError('Product name is required.');
  if (name.length > 100) throw new ValidationError('Product name is too long (max 100 characters).');
  if (!CATEGORIES.includes(category)) throw new ValidationError(`Category must be one of: ${CATEGORIES.join(', ')}.`);
  if (!Number.isFinite(price) || price < 0) throw new ValidationError('Price must be 0 or more.');
  if (!Number.isInteger(stock) || stock < 0) throw new ValidationError('Stock must be a whole number, 0 or more.');

  return { name, category, price: Math.round(price * 100) / 100, stock };
}

class InventoryService {
  // The service receives its repositories from outside, so it never
  // depends on where or how the data is stored.
  constructor({ productRepository, transactionRepository, withTransaction, lowStockThreshold }) {
    this.products = productRepository;
    this.transactions = transactionRepository;
    this.withTransaction = withTransaction;
    this.lowStockThreshold = lowStockThreshold;
  }

  listProducts(filters) {
    return this.products.findAll(filters);
  }

  async getProduct(id) {
    const product = await this.products.findById(id);
    if (!product) throw new NotFoundError('Product not found.');
    return product;
  }

  addProduct(input) {
    return this.products.create(validateProduct(input));
  }

  async updateProduct(id, input) {
    const product = await this.products.update(id, validateProduct(input));
    if (!product) throw new NotFoundError('Product not found.');
    return product;
  }

  async deleteProduct(id) {
    const deleted = await this.products.delete(id);
    if (!deleted) throw new NotFoundError('Product not found.');
  }

  getSummary() {
    return this.products.getSummary(this.lowStockThreshold).then((summary) => ({
      ...summary,
      lowStockThreshold: this.lowStockThreshold,
    }));
  }

  recentTransactions(limit) {
    return this.transactions.findRecent(limit);
  }

  // Stock in (restock) or stock out (sale). Updating the product and saving
  // the history happen together: if one fails, neither is saved.
  recordStockMovement(id, { type, quantity, note }) {
    const qty = Number(quantity);
    if (!['in', 'out'].includes(type)) throw new ValidationError('Type must be "in" or "out".');
    if (!Number.isInteger(qty) || qty <= 0) throw new ValidationError('Quantity must be a whole number above 0.');

    return this.withTransaction(async (client) => {
      // Same repository classes, but bound to the transaction's connection.
      const products = new ProductRepository(client);
      const transactions = new TransactionRepository(client);

      const product = await products.findByIdForUpdate(id);
      if (!product) throw new NotFoundError('Product not found.');

      const newStock = type === 'in' ? product.stock + qty : product.stock - qty;
      if (newStock < 0) {
        throw new ValidationError(`Not enough stock: only ${product.stock} left of ${product.name}.`);
      }

      const updated = await products.updateStock(id, newStock);
      const transaction = await transactions.create({
        productId: id,
        productName: product.name,
        type,
        quantity: qty,
        note: String(note || '').trim().slice(0, 200),
      });
      return { product: updated, transaction };
    });
  }
}

module.exports = { InventoryService, CATEGORIES, ValidationError, NotFoundError };
