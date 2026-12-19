-- Sentio Music: initial schema for Cloudflare D1 (SQLite)
-- Money is stored as integer Rupiah (no decimals). Timestamps are ISO strings (UTC).

PRAGMA foreign_keys = ON;

-- ===== ACCESS CONTROL (roles are editable data, not hardcoded) =====
CREATE TABLE roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_system INTEGER NOT NULL DEFAULT 0   -- 1 = cannot be deleted
);

CREATE TABLE permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,             -- e.g. product.edit_price
  description TEXT
);

CREATE TABLE role_permissions (
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,           -- PBKDF2, never plain text
  password_salt TEXT NOT NULL,
  role_id INTEGER NOT NULL REFERENCES roles(id),
  is_active INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 1,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,                   -- random token hash
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER REFERENCES admins(id),
  action TEXT NOT NULL,                  -- e.g. product.update_price, report.export
  entity TEXT,
  entity_id TEXT,
  detail TEXT,                           -- JSON: old/new values
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ===== CATALOG =====
CREATE TABLE brands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  parent_id INTEGER REFERENCES categories(id)
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  specs TEXT,                            -- JSON
  brand_id INTEGER REFERENCES brands(id),
  category_id INTEGER REFERENCES categories(id),
  price INTEGER NOT NULL CHECK (price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  weight_grams INTEGER NOT NULL DEFAULT 1000,  -- needed for nationwide shipping
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,                     -- dummy URL now, R2 URL later
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- ===== PROMOS =====
CREATE TABLE promo_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('percent','fixed')),
  value INTEGER NOT NULL CHECK (value > 0),
  max_discount INTEGER,                  -- cap for percent promos
  min_purchase INTEGER NOT NULL DEFAULT 0,
  starts_at TEXT,
  ends_at TEXT,
  usage_limit INTEGER,
  per_customer_limit INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES admins(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE promo_products (            -- empty = applies to all products
  promo_id INTEGER NOT NULL REFERENCES promo_codes(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (promo_id, product_id)
);

-- ===== SHIPPING =====
CREATE TABLE shipping_zones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,                    -- e.g. Jawa, Sumatera, Indonesia Timur
  provinces TEXT NOT NULL,               -- JSON array of province names
  base_fee INTEGER NOT NULL,
  fee_per_kg INTEGER NOT NULL DEFAULT 0
);

-- ===== ORDERS =====
CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT NOT NULL UNIQUE,     -- e.g. SM-20261219-0001
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  province TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  discount INTEGER NOT NULL DEFAULT 0,
  shipping_fee INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  promo_code_id INTEGER REFERENCES promo_codes(id),
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment','awaiting_verification','paid','processing','shipped','completed','cancelled')),
  payment_proof_url TEXT,                -- stays NULL until upload feature is switched on
  payment_verified_by INTEGER REFERENCES admins(id),
  payment_verified_at TEXT,
  tracking_number TEXT,
  consent_privacy INTEGER NOT NULL DEFAULT 0,  -- UU PDP checkout consent
  expires_at TEXT,                       -- unpaid orders release stock after this
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  product_name TEXT NOT NULL,            -- snapshot at purchase time
  unit_price INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

-- ===== TRAFFIC & SETTINGS =====
CREATE TABLE page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  referrer TEXT,
  country TEXT,
  device TEXT,
  visitor_hash TEXT,                     -- daily-rotating hash, no raw IP stored
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_orders_status ON orders(status, created_at);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_page_views_created ON page_views(created_at);
CREATE INDEX idx_audit_created ON audit_log(created_at);

-- ===== STARTING DATA =====
INSERT INTO roles (name, description, is_system) VALUES
  ('IT Admin', 'Full access including admin accounts, reports and exports', 1),
  ('Pricing & Promo Staff', 'Manage prices, product images and promo codes', 0);

INSERT INTO permissions (code, description) VALUES
  ('product.view', 'View products'),
  ('product.edit_price', 'Change product prices'),
  ('product.edit_images', 'Upload/change product images'),
  ('product.edit', 'Edit product details and stock'),
  ('promo.view', 'View promo codes'),
  ('promo.create', 'Create and edit promo codes'),
  ('order.view', 'View orders'),
  ('order.verify_payment', 'Verify payments and update order status'),
  ('report.view', 'View sales and traffic dashboards'),
  ('report.export', 'Download data as CSV'),
  ('admin.manage', 'Create/disable admins and reset passwords'),
  ('role.manage', 'Edit roles and permissions'),
  ('audit.view', 'View audit log'),
  ('settings.manage', 'Change store settings');

-- IT Admin gets everything
INSERT INTO role_permissions (role_id, permission_id)
  SELECT 1, id FROM permissions;

-- Pricing & Promo Staff
INSERT INTO role_permissions (role_id, permission_id)
  SELECT 2, id FROM permissions
  WHERE code IN ('product.view','product.edit_price','product.edit_images','promo.view','promo.create');

INSERT INTO settings (key, value) VALUES
  ('store_name', 'Sentio Music'),
  ('payment_proof_upload_enabled', '0'),   -- dummy now, set to 1 when R2 is ready
  ('qris_image_url', '/static/qris-dummy.png'),
  ('bank_info', 'Bank XXX 000-000-0000 a.n. Sentio Music (dummy)'),
  ('order_expiry_hours', '24');
