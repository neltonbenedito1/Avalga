-- AVALGA · esquema D1 (SQLite). Compatível com migração para SQLite/MySQL (Hostinger VPS).
PRAGMA foreign_keys = ON;

-- ISOLAMENTO: clientes e staff em tabelas e sessões separadas
CREATE TABLE customers (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, phone TEXT,
  password_hash TEXT, google_sub TEXT UNIQUE, locale TEXT DEFAULT 'pt',
  created_at TEXT NOT NULL DEFAULT (datetime('now')), last_seen_at TEXT, deleted_at TEXT
);
CREATE TABLE customer_sessions (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE roles (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, permissions TEXT NOT NULL DEFAULT '[]');
CREATE TABLE staff (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL,
  role_id TEXT REFERENCES roles(id), is_owner INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Só pode existir um proprietário
CREATE UNIQUE INDEX one_owner ON staff(is_owner) WHERE is_owner = 1;
CREATE TABLE staff_sessions (
  id TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Catálogo
CREATE TABLE categories (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name_pt TEXT NOT NULL, name_en TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('model','preproject')), sort INTEGER DEFAULT 0
);
CREATE TABLE products (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, category_id TEXT REFERENCES categories(id),
  title_pt TEXT NOT NULL, title_en TEXT NOT NULL, desc_pt TEXT, desc_en TEXT,
  area_m2 REAL, bedrooms INTEGER, floors INTEGER,
  status TEXT NOT NULL DEFAULT 'inactive' CHECK (status IN ('active','inactive')),
  featured INTEGER NOT NULL DEFAULT 0,
  -- onde aparece: loja, portfólio ("Nossos Projectos") ou ambos (configurável por produto)
  visibility TEXT NOT NULL DEFAULT 'store' CHECK (visibility IN ('store','portfolio','both')),
  -- modelo de pagamento por produto: integral ou por fases (sinal + restante)
  payment_model TEXT NOT NULL DEFAULT 'full' CHECK (payment_model IN ('full','deposit')),
  deposit_percent INTEGER, cover_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT
);
CREATE TABLE product_images (id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE, r2_key TEXT NOT NULL, sort INTEGER DEFAULT 0);
-- Ficheiros entregáveis (privados no R2): PDF, DWG, imagens 3D
CREATE TABLE product_files (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('pdf','dwg','render3d')), r2_key TEXT NOT NULL, size_bytes INTEGER
);
CREATE TABLE currencies (code TEXT PRIMARY KEY, symbol TEXT NOT NULL, rate_to_base REAL NOT NULL DEFAULT 1, is_base INTEGER DEFAULT 0, active INTEGER DEFAULT 1);
-- Preço FINAL com IVA incluído, por moeda
CREATE TABLE product_prices (product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE, currency TEXT NOT NULL REFERENCES currencies(code), amount_minor INTEGER NOT NULL, PRIMARY KEY (product_id, currency));

-- Carrinho e encomendas
CREATE TABLE cart_items (customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES products(id), added_at TEXT DEFAULT (datetime('now')), PRIMARY KEY (customer_id, product_id));
CREATE TABLE orders (
  id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','in_progress','completed','cancelled','refunded')),
  currency TEXT NOT NULL, total_minor INTEGER NOT NULL, vat_included_minor INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), completed_at TEXT
);
CREATE TABLE order_items (id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES products(id), title TEXT NOT NULL, price_minor INTEGER NOT NULL, payment_model TEXT NOT NULL);
CREATE TABLE payments (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), provider TEXT NOT NULL, method TEXT NOT NULL CHECK (method IN ('mpesa','emola','card','other')),
  provider_ref TEXT UNIQUE, amount_minor INTEGER NOT NULL, currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed','refunded')), created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE download_grants (id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), file_id TEXT NOT NULL REFERENCES product_files(id), downloads INTEGER DEFAULT 0, max_downloads INTEGER DEFAULT 5, expires_at TEXT);

-- Conteúdo
CREATE TABLE portfolio (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title_pt TEXT NOT NULL, title_en TEXT NOT NULL, desc_pt TEXT, desc_en TEXT, location TEXT, year INTEGER, cover_key TEXT, status TEXT DEFAULT 'active', sort INTEGER DEFAULT 0);
CREATE TABLE articles (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title_pt TEXT NOT NULL, title_en TEXT, body_pt TEXT NOT NULL, body_en TEXT,
  cover_key TEXT, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active')), author_id TEXT REFERENCES staff(id), published_at TEXT, created_at TEXT DEFAULT (datetime('now'))
);

-- Configuração, consentimento, análises
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE consents (id TEXT PRIMARY KEY, visitor_id TEXT NOT NULL, analytics INTEGER, marketing INTEGER, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE page_views (id INTEGER PRIMARY KEY AUTOINCREMENT, visitor_id TEXT, customer_id TEXT, path TEXT, is_returning INTEGER, created_at TEXT DEFAULT (datetime('now')));

INSERT INTO currencies (code, symbol, rate_to_base, is_base) VALUES ('MZN','MT',1,1),('USD','$',0.0157,0);
INSERT INTO categories (id, slug, name_pt, name_en, kind) VALUES
 ('c1','modelos','Modelos de projectos','Project models','model'),
 ('c2','pre-projectos','Pré-projectos / Anteprojectos','Pre-projects / Preliminary designs','preproject');
