const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, '..', 'mycafe.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  const d = getDb();

  // Owner table
  d.exec(`
    CREATE TABLE IF NOT EXISTS owner (
      id TEXT PRIMARY KEY DEFAULT 'owner1',
      name TEXT NOT NULL DEFAULT 'Rahul Sharma',
      pin_hash TEXT NOT NULL,
      avatar TEXT DEFAULT '👑',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS cafes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      avatar TEXT DEFAULT '☕',
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS menu_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      sort_order INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      category TEXT NOT NULL,
      emoji TEXT DEFAULT '☕',
      image_data TEXT,
      available INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      cafe_id TEXT NOT NULL,
      cafe_name TEXT,
      table_type TEXT DEFAULT 'Served',
      subtotal REAL NOT NULL,
      gst REAL NOT NULL,
      total REAL NOT NULL,
      status TEXT DEFAULT 'preparing',
      pay_mode TEXT NOT NULL,
      online_method TEXT,
      cash_given REAL,
      change_amt REAL,
      order_date TEXT,
      order_time TEXT,
      order_day TEXT,
      order_month TEXT,
      order_year TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (cafe_id) REFERENCES cafes(id)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL,
      item_id INTEGER,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      qty INTEGER NOT NULL,
      emoji TEXT DEFAULT '☕',
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );
  `);

  // Seed default data if empty
  const ownerExists = d.prepare('SELECT id FROM owner WHERE id = ?').get('owner1');
  if (!ownerExists) {
    const hash = bcrypt.hashSync('1234', 10);
    d.prepare('INSERT INTO owner (id, name, pin_hash, avatar) VALUES (?, ?, ?, ?)').run('owner1', 'Rahul Sharma', hash, '👑');
  }

  const cafesCount = d.prepare('SELECT COUNT(*) as c FROM cafes').get();
  if (cafesCount.c === 0) {
    const h1 = bcrypt.hashSync('1111', 10);
    const h2 = bcrypt.hashSync('2222', 10);
    d.prepare('INSERT INTO cafes (id, name, pin_hash, avatar) VALUES (?, ?, ?, ?)').run('cafe1', 'My Cafe MG Road', h1, '☕');
    d.prepare('INSERT INTO cafes (id, name, pin_hash, avatar) VALUES (?, ?, ?, ?)').run('cafe2', 'My Cafe Koramangala', h2, '🫖');
  }

  const catsCount = d.prepare('SELECT COUNT(*) as c FROM menu_categories').get();
  if (catsCount.c === 0) {
    ['Coffee','Tea','Food','Drinks'].forEach((cat, i) => {
      d.prepare('INSERT INTO menu_categories (name, sort_order) VALUES (?, ?)').run(cat, i);
    });
  }

  const menuCount = d.prepare('SELECT COUNT(*) as c FROM menu_items').get();
  if (menuCount.c === 0) {
    const items = [
      ['Espresso',80,'Coffee','☕'],['Cappuccino',120,'Coffee','☕'],['Latte',130,'Coffee','🥛'],
      ['Cold Brew',150,'Coffee','🧊'],['Americano',100,'Coffee','☕'],['Mocha',140,'Coffee','🍫'],
      ['Masala Chai',60,'Tea','🍵'],['Green Tea',70,'Tea','🍵'],
      ['Croissant',90,'Food','🥐'],['Sandwich',130,'Food','🥪'],['Muffin',80,'Food','🧁'],['Cheesecake',160,'Food','🍰'],
      ['Orange Juice',90,'Drinks','🍊'],['Smoothie',140,'Drinks','🥤'],
    ];
    const stmt = d.prepare('INSERT INTO menu_items (name, price, category, emoji) VALUES (?, ?, ?, ?)');
    items.forEach(([n,p,c,e]) => stmt.run(n,p,c,e));
  }
}

module.exports = { getDb };
