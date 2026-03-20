const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const { getDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ── HEALTH ────────────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// ── AUTH ──────────────────────────────────────────────────────────────────────
app.post('/api/login', (req, res) => {
  const { pin } = req.body;
  const db = getDb();

  // Check owner
  const owner = db.prepare('SELECT * FROM owner WHERE id = ?').get('owner1');
  if (owner && bcrypt.compareSync(pin, owner.pin_hash)) {
    const cafes = db.prepare('SELECT id FROM cafes WHERE active = 1').all();
    return res.json({
      ok: true,
      user: { id: owner.id, name: owner.name, role: 'owner', avatar: owner.avatar, cafeIds: cafes.map(c => c.id) }
    });
  }

  // Check cafes
  const cafes = db.prepare('SELECT * FROM cafes WHERE active = 1').all();
  for (const cafe of cafes) {
    if (bcrypt.compareSync(pin, cafe.pin_hash)) {
      return res.json({
        ok: true,
        user: { id: cafe.id, name: cafe.name, role: 'cafe', avatar: cafe.avatar, cafeId: cafe.id }
      });
    }
  }

  res.json({ ok: false, error: 'Incorrect PIN' });
});

// ── OWNER ─────────────────────────────────────────────────────────────────────
app.get('/api/owner', (req, res) => {
  const db = getDb();
  const owner = db.prepare('SELECT id, name, avatar FROM owner WHERE id = ?').get('owner1');
  res.json(owner);
});

app.put('/api/owner/name', (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Name required' });
  getDb().prepare('UPDATE owner SET name = ? WHERE id = ?').run(name.trim(), 'owner1');
  res.json({ ok: true });
});

app.put('/api/owner/pin', (req, res) => {
  const { pin } = req.body;
  if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be 4 digits' });
  const hash = bcrypt.hashSync(pin, 10);
  getDb().prepare('UPDATE owner SET pin_hash = ? WHERE id = ?').run(hash, 'owner1');
  res.json({ ok: true });
});

// ── CAFES ─────────────────────────────────────────────────────────────────────
app.get('/api/cafes', (req, res) => {
  const cafes = getDb().prepare('SELECT id, name, avatar FROM cafes WHERE active = 1').all();
  res.json(cafes);
});

app.post('/api/cafes', (req, res) => {
  const { name, pin, avatar } = req.body;
  if (!name?.trim() || !/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'Invalid data' });
  const id = 'cafe_' + Date.now();
  const hash = bcrypt.hashSync(pin, 10);
  getDb().prepare('INSERT INTO cafes (id, name, pin_hash, avatar) VALUES (?, ?, ?, ?)').run(id, name.trim(), hash, avatar || '☕');
  res.json({ ok: true, id });
});

app.put('/api/cafes/:id/name', (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Name required' });
  getDb().prepare('UPDATE cafes SET name = ? WHERE id = ?').run(name.trim(), req.params.id);
  res.json({ ok: true });
});

app.put('/api/cafes/:id/pin', (req, res) => {
  const { pin } = req.body;
  if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be 4 digits' });
  const hash = bcrypt.hashSync(pin, 10);
  getDb().prepare('UPDATE cafes SET pin_hash = ? WHERE id = ?').run(hash, req.params.id);
  res.json({ ok: true });
});

app.delete('/api/cafes/:id', (req, res) => {
  getDb().prepare('UPDATE cafes SET active = 0 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ── MENU ──────────────────────────────────────────────────────────────────────
app.get('/api/menu', (req, res) => {
  const db = getDb();
  const items = db.prepare('SELECT * FROM menu_items ORDER BY category, id').all();
  const cats  = db.prepare('SELECT name FROM menu_categories ORDER BY sort_order').all().map(r => r.name);
  res.json({ items, cats });
});

app.post('/api/menu/items', (req, res) => {
  const { name, price, category, emoji, imageData } = req.body;
  if (!name?.trim() || !price) return res.status(400).json({ error: 'Name and price required' });
  const r = getDb().prepare('INSERT INTO menu_items (name, price, category, emoji, image_data) VALUES (?, ?, ?, ?, ?)').run(name.trim(), price, category, emoji || '☕', imageData || null);
  res.json({ ok: true, id: r.lastInsertRowid });
});

app.put('/api/menu/items/:id', (req, res) => {
  const { name, price, category, emoji, imageData, available } = req.body;
  const db = getDb();
  if (available !== undefined) {
    db.prepare('UPDATE menu_items SET available = ? WHERE id = ?').run(available ? 1 : 0, req.params.id);
  } else {
    db.prepare('UPDATE menu_items SET name=?, price=?, category=?, emoji=?, image_data=? WHERE id=?').run(name, price, category, emoji, imageData || null, req.params.id);
  }
  res.json({ ok: true });
});

app.delete('/api/menu/items/:id', (req, res) => {
  getDb().prepare('DELETE FROM menu_items WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.post('/api/menu/categories', (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Name required' });
  try {
    getDb().prepare('INSERT INTO menu_categories (name) VALUES (?)').run(name.trim());
    res.json({ ok: true });
  } catch { res.status(400).json({ error: 'Category already exists' }); }
});

app.delete('/api/menu/categories/:name', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM menu_items WHERE category = ?').run(req.params.name);
  db.prepare('DELETE FROM menu_categories WHERE name = ?').run(req.params.name);
  res.json({ ok: true });
});

// ── ORDERS ────────────────────────────────────────────────────────────────────
app.get('/api/orders/:cafeId', (req, res) => {
  const db = getDb();
  const orders = db.prepare('SELECT * FROM orders WHERE cafe_id = ? ORDER BY created_at DESC').all(req.params.cafeId);
  const result = orders.map(o => ({
    ...o,
    items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)
  }));
  res.json(result);
});

app.get('/api/orders', (req, res) => {
  const db = getDb();
  const orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  const result = orders.map(o => ({
    ...o,
    items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)
  }));
  res.json(result);
});

app.post('/api/orders', (req, res) => {
  const { id, cafeId, cafeName, tableType, subtotal, gst, total, status, payMode, onlineMethod, cashGiven, changeAmt, datetime, items } = req.body;
  const db = getDb();
  const insertOrder = db.prepare(`INSERT INTO orders (id, cafe_id, cafe_name, table_type, subtotal, gst, total, status, pay_mode, online_method, cash_given, change_amt, order_date, order_time, order_day, order_month, order_year) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insertItem = db.prepare('INSERT INTO order_items (order_id, name, price, qty, emoji) VALUES (?,?,?,?,?)');

  const runAll = db.transaction(() => {
    insertOrder.run(id, cafeId, cafeName, tableType, subtotal, gst, total, status, payMode, onlineMethod || null, cashGiven || null, changeAmt || null, datetime?.date, datetime?.time, datetime?.day, datetime?.month, datetime?.year);
    for (const item of items) {
      insertItem.run(id, item.name, item.price, item.qty, item.emoji || '☕');
    }
  });
  runAll();
  res.json({ ok: true });
});

app.put('/api/orders/:id/status', (req, res) => {
  const { status } = req.body;
  getDb().prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`✅ My Cafe API running on port ${PORT}`));
