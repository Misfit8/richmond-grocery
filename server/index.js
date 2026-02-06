const express = require("express");
const cors = require("cors");
const path = require("path");
const Database = require("better-sqlite3");

const app = express();
app.use(cors());
app.use(express.json());

// --- DB ---
const dbPath = path.join(__dirname, "db", "grocery.sqlite");
const db = new Database(dbPath);

db.exec(`
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT DEFAULT '',
  unit TEXT DEFAULT 'each'
);

CREATE TABLE IF NOT EXISTS prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  price_cents INTEGER NOT NULL,
  size_value REAL,
  size_unit TEXT,
  date_iso TEXT NOT NULL,
  FOREIGN KEY(store_id) REFERENCES stores(id),
  FOREIGN KEY(product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS list_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  list_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  checked INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY(list_id) REFERENCES lists(id),
  FOREIGN KEY(product_id) REFERENCES products(id)
);
`);

// Seed stores if empty
const storeCount = db.prepare("SELECT COUNT(*) AS n FROM stores").get().n;
if (storeCount === 0) {
  const seed = db.prepare("INSERT INTO stores (name, address, enabled) VALUES (?, ?, 1)");
  ["Aldi", "Kroger", "Lidl", "Walmart", "BJ's Wholesale Club"].forEach((n) => seed.run(n, "Richmond, VA"));
}

// Helpers
const toCents = (v) => Math.round(Number(v) * 100);
const fromCents = (c) => (c / 100).toFixed(2);

// Latest price per store+product
function getLatestPriceCents(storeId, productId) {
  const row = db.prepare(`
    SELECT price_cents FROM prices
    WHERE store_id=? AND product_id=?
    ORDER BY date_iso DESC, id DESC
    LIMIT 1
  `).get(storeId, productId);
  return row ? row.price_cents : null;
}

// --- API ---
app.get("/api/health", (req, res) => res.json({ ok: true }));

// Stores
app.get("/api/stores", (req, res) => {
  const rows = db.prepare("SELECT * FROM stores ORDER BY name").all();
  res.json(rows);
});
app.post("/api/stores", (req, res) => {
  const { name, address = "", notes = "", enabled = 1 } = req.body || {};
  if (!name) return res.status(400).json({ error: "name required" });
  const info = db.prepare("INSERT INTO stores (name,address,notes,enabled) VALUES (?,?,?,?)")
    .run(name, address, notes, enabled ? 1 : 0);
  res.json({ id: info.lastInsertRowid });
});
app.patch("/api/stores/:id", (req, res) => {
  const id = Number(req.params.id);
  const cur = db.prepare("SELECT * FROM stores WHERE id=?").get(id);
  if (!cur) return res.status(404).json({ error: "not found" });
  const next = { ...cur, ...req.body };
  db.prepare("UPDATE stores SET name=?, address=?, notes=?, enabled=? WHERE id=?")
    .run(next.name, next.address || "", next.notes || "", next.enabled ? 1 : 0, id);
  res.json({ ok: true });
});

// Products
app.get("/api/products", (req, res) => {
  const rows = db.prepare("SELECT * FROM products ORDER BY name").all();
  res.json(rows);
});
app.post("/api/products", (req, res) => {
  const { name, category = "", unit = "each" } = req.body || {};
  if (!name) return res.status(400).json({ error: "name required" });
  const info = db.prepare("INSERT INTO products (name,category,unit) VALUES (?,?,?)")
    .run(name, category, unit);
  res.json({ id: info.lastInsertRowid });
});

// Prices
app.get("/api/prices/latest", (req, res) => {
  // returns latest prices per enabled store
  const stores = db.prepare("SELECT id,name,enabled FROM stores WHERE enabled=1 ORDER BY name").all();
  const products = db.prepare("SELECT id,name,unit FROM products ORDER BY name").all();

  const latest = [];
  for (const s of stores) {
    for (const p of products) {
      const cents = getLatestPriceCents(s.id, p.id);
      if (cents != null) latest.push({ storeId: s.id, productId: p.id, price: Number(fromCents(cents)) });
    }
  }
  res.json(latest);
});
app.post("/api/prices", (req, res) => {
  const { storeId, productId, price, sizeValue = null, sizeUnit = null, dateIso = null } = req.body || {};
  if (!storeId || !productId || price == null) return res.status(400).json({ error: "storeId, productId, price required" });
  const d = dateIso || new Date().toISOString().slice(0, 10);
  const info = db.prepare(`
    INSERT INTO prices (store_id, product_id, price_cents, size_value, size_unit, date_iso)
    VALUES (?,?,?,?,?,?)
  `).run(storeId, productId, toCents(price), sizeValue, sizeUnit, d);
  res.json({ id: info.lastInsertRowid });
});

// Lists
app.get("/api/lists", (req, res) => {
  const rows = db.prepare("SELECT * FROM lists ORDER BY created_at DESC, id DESC").all();
  res.json(rows);
});
app.post("/api/lists", (req, res) => {
  const { name } = req.body || {};
  if (!name) return res.status(400).json({ error: "name required" });
  const createdAt = new Date().toISOString();
  const info = db.prepare("INSERT INTO lists (name, created_at) VALUES (?,?)").run(name, createdAt);
  res.json({ id: info.lastInsertRowid });
});
app.get("/api/lists/:id", (req, res) => {
  const id = Number(req.params.id);
  const list = db.prepare("SELECT * FROM lists WHERE id=?").get(id);
  if (!list) return res.status(404).json({ error: "not found" });
  const items = db.prepare(`
    SELECT li.*, p.name AS productName, p.unit AS productUnit
    FROM list_items li
    JOIN products p ON p.id = li.product_id
    WHERE li.list_id=?
    ORDER BY p.name
  `).all(id);
  res.json({ list, items });
});
app.post("/api/lists/:id/items", (req, res) => {
  const listId = Number(req.params.id);
  const { productId, quantity = 1 } = req.body || {};
  if (!productId) return res.status(400).json({ error: "productId required" });
  const info = db.prepare("INSERT INTO list_items (list_id, product_id, quantity, checked) VALUES (?,?,?,0)")
    .run(listId, productId, quantity);
  res.json({ id: info.lastInsertRowid });
});
app.patch("/api/list-items/:id", (req, res) => {
  const id = Number(req.params.id);
  const cur = db.prepare("SELECT * FROM list_items WHERE id=?").get(id);
  if (!cur) return res.status(404).json({ error: "not found" });
  const next = { ...cur, ...req.body };
  db.prepare("UPDATE list_items SET quantity=?, checked=? WHERE id=?")
    .run(next.quantity, next.checked ? 1 : 0, id);
  res.json({ ok: true });
});

// Optimization
app.get("/api/optimize/:listId", (req, res) => {
  const listId = Number(req.params.listId);
  const enabledStores = db.prepare("SELECT id,name FROM stores WHERE enabled=1 ORDER BY name").all();
  const items = db.prepare("SELECT product_id, quantity FROM list_items WHERE list_id=?").all(listId);

  // Cheapest single store (must have all items priced)
  let bestSingle = null;

  for (const s of enabledStores) {
    let total = 0;
    let ok = true;
    for (const it of items) {
      const cents = getLatestPriceCents(s.id, it.product_id);
      if (cents == null) { ok = false; break; }
      total += cents * Number(it.quantity);
    }
    if (ok) {
      if (!bestSingle || total < bestSingle.totalCents) bestSingle = { storeId: s.id, storeName: s.name, totalCents: total };
    }
  }

  // Split plan: greedy cheapest store per item
  const split = {}; // storeId -> {storeName, items[], subtotalCents}
  let splitTotal = 0;
  const missing = [];

  for (const it of items) {
    let best = null;
    for (const s of enabledStores) {
      const cents = getLatestPriceCents(s.id, it.product_id);
      if (cents == null) continue;
      if (!best || cents < best.cents) best = { storeId: s.id, storeName: s.name, cents };
    }
    if (!best) {
      missing.push(it.product_id);
      continue;
    }
    const line = best.cents * Number(it.quantity);
    splitTotal += line;
    if (!split[best.storeId]) split[best.storeId] = { storeId: best.storeId, storeName: best.storeName, subtotalCents: 0, items: [] };
    split[best.storeId].subtotalCents += line;
    split[best.storeId].items.push({ productId: it.product_id, quantity: it.quantity, unitPrice: Number(fromCents(best.cents)), lineTotal: Number(fromCents(line)) });
  }

  res.json({
    bestSingle: bestSingle ? { ...bestSingle, total: Number(fromCents(bestSingle.totalCents)) } : null,
    splitPlan: {
      total: Number(fromCents(splitTotal)),
      stores: Object.values(split).map(s => ({
        ...s,
        subtotal: Number(fromCents(s.subtotalCents)),
      }))
    },
    missingProductIds: missing
  });
});

// Static UI (simple HTML app)
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 5050;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));

// Delete a list item
app.delete("/api/list-items/:id", (req, res) => {
  const id = Number(req.params.id);
  const cur = db.prepare("SELECT * FROM list_items WHERE id=?").get(id);
  if (!cur) return res.status(404).json({ error: "not found" });
  db.prepare("DELETE FROM list_items WHERE id=?").run(id);
  res.json({ ok: true });
});

app.delete("/api/lists/:id", (req, res) => {
  const id = Number(req.params.id);
  db.prepare("DELETE FROM list_items WHERE list_id=?").run(id);
  db.prepare("DELETE FROM lists WHERE id=?").run(id);
  res.json({ ok: true });
});

