-- Notificações
ALTER TABLE customers ADD COLUMN notify_publications INTEGER NOT NULL DEFAULT 0;
CREATE TABLE customer_notifications (id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, kind TEXT NOT NULL, title_pt TEXT NOT NULL, title_en TEXT NOT NULL, body_pt TEXT NOT NULL, body_en TEXT NOT NULL, link TEXT, read_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX idx_cn_customer ON customer_notifications(customer_id, created_at);
CREATE TABLE admin_notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, perm TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, link TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
ALTER TABLE staff ADD COLUMN notif_seen_at TEXT;
CREATE TABLE email_outbox (id TEXT PRIMARY KEY, to_email TEXT NOT NULL, subject TEXT NOT NULL, html TEXT NOT NULL, text TEXT NOT NULL, kind TEXT, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, error TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), sent_at TEXT);
CREATE INDEX idx_outbox_status ON email_outbox(status, created_at);
CREATE TABLE publication_log (kind TEXT NOT NULL, ref_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (kind, ref_id));

-- Câmbio e moeda única de exibição
CREATE TABLE fx_cache (id INTEGER PRIMARY KEY CHECK (id = 1), rates TEXT NOT NULL, fetched_at TEXT NOT NULL);
ALTER TABLE products ADD COLUMN price_minor INTEGER;
ALTER TABLE products ADD COLUMN price_currency TEXT NOT NULL DEFAULT 'MZN';
UPDATE products SET
  price_minor = (SELECT amount_minor FROM product_prices pp WHERE pp.product_id = products.id ORDER BY (pp.currency = 'MZN') DESC LIMIT 1),
  price_currency = COALESCE((SELECT currency FROM product_prices pp WHERE pp.product_id = products.id ORDER BY (pp.currency = 'MZN') DESC LIMIT 1), 'MZN');
ALTER TABLE orders ADD COLUMN fx_to_mzn REAL NOT NULL DEFAULT 1;
ALTER TABLE payments ADD COLUMN charged_minor INTEGER;
ALTER TABLE payments ADD COLUMN charged_currency TEXT;
INSERT OR IGNORE INTO settings (key, value) VALUES ('display_currency', 'MZN'), ('admin_notify_emails', ''), ('whatsapp', ''), ('hero_mode', 'rotate');

-- Categorias e catálogos também no portfólio
ALTER TABLE portfolio ADD COLUMN category_id TEXT REFERENCES categories(id);
ALTER TABLE portfolio ADD COLUMN catalog_id TEXT REFERENCES catalogs(id);

-- Conteúdo do site (aba «Site» da administração)
CREATE TABLE site_heroes (id TEXT PRIMARY KEY, r2_key TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE social_links (platform TEXT PRIMARY KEY, url TEXT NOT NULL);
UPDATE roles SET permissions = '["portfolio.manage","articles.manage","catalog.manage","site.manage"]' WHERE id = 'role-conteudo';
