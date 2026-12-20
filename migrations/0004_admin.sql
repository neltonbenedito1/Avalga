-- Marco 4: administração
ALTER TABLE staff ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;
ALTER TABLE staff ADD COLUMN last_login_at TEXT;
ALTER TABLE product_files ADD COLUMN name TEXT;
CREATE TABLE catalogs (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name_pt TEXT NOT NULL, name_en TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE product_catalogs (product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE, catalog_id TEXT NOT NULL REFERENCES catalogs(id) ON DELETE CASCADE, PRIMARY KEY (product_id, catalog_id));
CREATE TABLE audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, staff_id TEXT, action TEXT NOT NULL, entity TEXT, entity_id TEXT, detail TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX idx_views_created ON page_views(created_at);
CREATE INDEX idx_views_visitor ON page_views(visitor_id);
CREATE INDEX idx_payments_created ON payments(created_at);
CREATE INDEX idx_orders_created ON orders(created_at);

-- Categorias de utilizadores iniciais (editáveis no painel)
INSERT OR IGNORE INTO roles (id, name, permissions) VALUES
 ('role-conteudo', 'Conteúdo', '["portfolio.manage","articles.manage","catalog.manage"]'),
 ('role-vendas', 'Vendas', '["products.manage","catalog.manage","orders.view","orders.manage","customers.view"]'),
 ('role-financas', 'Finanças', '["orders.view","finance.view","analytics.view"]');
