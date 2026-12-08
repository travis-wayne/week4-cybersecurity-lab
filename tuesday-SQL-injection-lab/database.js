const path = require('node:path');
const { randomBytes } = require('node:crypto');
const initializeSqlJs = require('sql.js');

const products = [
  { id: 1001, sku: 'MB-NB-01', name: 'Meridian Notebook', brand: 'Meridian Basics', category: 'Stationery', description: 'A5 lined notebook with a recycled paper cover.', priceCents: 899, published: 1 },
  { id: 1002, sku: 'AT-LP-02', name: 'Atlas Desk Lamp', brand: 'Atlas Home', category: 'Office', description: 'Adjustable warm LED lamp for a compact desk.', priceCents: 3499, published: 1 },
  { id: 1003, sku: 'HB-MG-03', name: 'Harbor Travel Mug', brand: 'Harbor Goods', category: 'Kitchen', description: 'Insulated stainless steel mug in Meridian blue.', priceCents: 2199, published: 1 },
  { id: 1004, sku: 'FD-TT-04', name: 'Field Canvas Tote', brand: 'Field Supply', category: 'Accessories', description: 'Reusable cotton tote with reinforced handles.', priceCents: 1599, published: 1 },
  { id: 1005, sku: 'ST-PS-05', name: 'Studio Pencil Set', brand: 'Studio Works', category: 'Stationery', description: 'Six graphite pencils for sketching and note-taking.', priceCents: 699, published: 1 },
  { id: 1006, sku: 'OR-MS-06', name: 'Orbit Wireless Mouse', brand: 'Orbit Tech', category: 'Electronics', description: 'Quiet-click wireless mouse with USB-C charging.', priceCents: 2799, published: 1 },
  { id: 1007, sku: 'NS-KB-07', name: 'Northstar Keyboard', brand: 'Northstar Tech', category: 'Electronics', description: 'Compact keyboard with a low-profile layout.', priceCents: 5499, published: 1 },
  { id: 1008, sku: 'EV-WB-08', name: 'Everyday Water Bottle', brand: 'Everyday Outdoor', category: 'Outdoor', description: 'Leak-resistant bottle for hikes and commutes.', priceCents: 1899, published: 1 },
  { id: 1009, sku: 'TR-BP-09', name: 'Trail Daypack', brand: 'Trail Supply', category: 'Outdoor', description: 'Lightweight daypack with a padded laptop sleeve.', priceCents: 6299, published: 1 },
  { id: 1010, sku: 'MD-OR-10', name: 'Meridian Desk Organizer', brand: 'Meridian Basics', category: 'Office', description: 'Small bamboo organizer for pens and charging cables.', priceCents: 2399, published: 1 },
  { id: 1011, sku: 'AT-LP-11', name: 'Atlas Reading Light', brand: 'Atlas Home', category: 'Office', description: 'Unreleased clip-on reading light for the next catalog update.', priceCents: 1999, published: 0 },
  { id: 1012, sku: 'HB-MG-12', name: 'Harbor Thermal Flask', brand: 'Harbor Goods', category: 'Kitchen', description: 'Draft product listing awaiting a classroom launch date.', priceCents: 2999, published: 0 },
  { id: 1013, sku: 'TR-BP-13', name: 'Trail Rolltop Pack', brand: 'Trail Supply', category: 'Outdoor', description: 'Draft product listing used only in this training database.', priceCents: 7999, published: 0 },
];

const customers = [
  { id: 5001, name: 'Avery Example', email: 'avery@example.test', city: 'Example City' },
  { id: 5002, name: 'Jordan Sample', email: 'jordan@sample.test', city: 'Sample Bay' },
  { id: 5003, name: 'Casey Demo', email: 'casey@demo.test', city: 'Demo Falls' },
  { id: 5004, name: 'Riley Fiction', email: 'riley@fiction.test', city: 'Fiction Point' },
  { id: 5005, name: 'Morgan Placeholder', email: 'morgan@placeholder.test', city: 'Placeholder Park' },
  { id: 5006, name: 'Taylor Training', email: 'taylor@training.test', city: 'Training Grove' },
  { id: 5007, name: 'Quinn Classroom', email: 'quinn@classroom.test', city: 'Classroom Harbor' },
  { id: 5008, name: 'Skyler Practice', email: 'skyler@practice.test', city: 'Practice Ridge' },
];

const orders = [
  { id: 9001, customerId: 5001, orderDate: '2026-11-18', status: 'shipped', totalCents: 4398 },
  { id: 9002, customerId: 5002, orderDate: '2026-11-19', status: 'processing', totalCents: 3499 },
  { id: 9003, customerId: 5003, orderDate: '2026-11-20', status: 'delivered', totalCents: 1599 },
  { id: 9004, customerId: 5004, orderDate: '2026-11-21', status: 'shipped', totalCents: 6299 },
  { id: 9005, customerId: 5005, orderDate: '2026-11-22', status: 'processing', totalCents: 6198 },
  { id: 9006, customerId: 5006, orderDate: '2026-11-23', status: 'delivered', totalCents: 699 },
  { id: 9007, customerId: 5007, orderDate: '2026-11-24', status: 'shipped', totalCents: 5499 },
  { id: 9008, customerId: 5008, orderDate: '2026-11-25', status: 'processing', totalCents: 1899 },
];

function seedRows(db, sql, rows, valuesForRow) {
  const statement = db.prepare(sql);
  try {
    for (const row of rows) statement.run(valuesForRow(row));
  } finally {
    statement.free();
  }
}

async function createDatabase() {
  const wasmPath = path.join(path.dirname(require.resolve('sql.js')), 'sql-wasm.wasm');
  const SQL = await initializeSqlJs({ locateFile: () => wasmPath });
  const db = new SQL.Database();
  const flag = `MDK{${randomBytes(12).toString('hex')}}`;

  try {
    db.exec(`
      CREATE TABLE products (
        id INTEGER PRIMARY KEY,
        sku TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        brand TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        price_cents INTEGER NOT NULL,
        published INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE customers (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        city TEXT NOT NULL
      );
      CREATE TABLE orders (
        id INTEGER PRIMARY KEY,
        customer_id INTEGER NOT NULL REFERENCES customers(id),
        order_date TEXT NOT NULL,
        status TEXT NOT NULL,
        total_cents INTEGER NOT NULL
      );
      CREATE TABLE case_files (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        reference TEXT NOT NULL UNIQUE,
        note TEXT NOT NULL,
        flag TEXT NOT NULL UNIQUE
      )
    `);

    seedRows(
      db,
      'INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      products,
      (row) => [row.id, row.sku, row.name, row.brand, row.category, row.description, row.priceCents, row.published]
    );
    seedRows(
      db,
      'INSERT INTO customers VALUES (?, ?, ?, ?)',
      customers,
      (row) => [row.id, row.name, row.email, row.city]
    );
    seedRows(
      db,
      'INSERT INTO orders VALUES (?, ?, ?, ?, ?)',
      orders,
      (row) => [row.id, row.customerId, row.orderDate, row.status, row.totalCents]
    );
    seedRows(
      db,
      'INSERT INTO case_files VALUES (?, ?, ?, ?, ?)',
      [{
        id: 7001,
        title: 'Fulfillment hold review',
        reference: 'ORD-9005',
        note: 'The fictional parcel weight differs from its packing estimate; verify contents before dispatch.',
        flag,
      }],
      (row) => [row.id, row.title, row.reference, row.note, row.flag]
    );

    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

module.exports = { createDatabase };
