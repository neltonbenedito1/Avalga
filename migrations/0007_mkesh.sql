-- Permite o método de pagamento mKesh (recria a tabela porque o SQLite não altera restrições CHECK)
CREATE TABLE payments_new (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), provider TEXT NOT NULL, method TEXT NOT NULL CHECK (method IN ('mpesa','emola','mkesh','card','other')),
  provider_ref TEXT UNIQUE, amount_minor INTEGER NOT NULL, currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed','refunded')), created_at TEXT DEFAULT (datetime('now')),
  charged_minor INTEGER, charged_currency TEXT
);
INSERT INTO payments_new (id, order_id, provider, method, provider_ref, amount_minor, currency, status, created_at, charged_minor, charged_currency)
  SELECT id, order_id, provider, method, provider_ref, amount_minor, currency, status, created_at, charged_minor, charged_currency FROM payments;
DROP TABLE payments;
ALTER TABLE payments_new RENAME TO payments;
CREATE INDEX idx_payments_ref ON payments(provider_ref);
CREATE INDEX idx_payments_created ON payments(created_at);
