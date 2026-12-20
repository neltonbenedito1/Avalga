-- Marco 3: encomendas por fases e limite de tentativas de autenticação
ALTER TABLE order_items ADD COLUMN due_now_minor INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN paid_minor INTEGER NOT NULL DEFAULT 0;
CREATE TABLE auth_attempts (key TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX idx_auth_attempts ON auth_attempts(key, created_at);
CREATE INDEX idx_orders_customer ON orders(customer_id, created_at);
CREATE INDEX idx_payments_ref ON payments(provider_ref);
INSERT OR IGNORE INTO settings (key, value) VALUES ('vat_rate', '16');
