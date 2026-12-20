-- Callbacks de gateways de pagamento: registo das chamadas recebidas e definições
CREATE TABLE webhook_log (id INTEGER PRIMARY KEY AUTOINCREMENT, provider TEXT NOT NULL, ok INTEGER NOT NULL, status INTEGER, detail TEXT, ip_hash TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX idx_webhook_log_created ON webhook_log(created_at);
INSERT OR IGNORE INTO settings (key, value) VALUES ('public_url', ''), ('pay_return_url', '');
