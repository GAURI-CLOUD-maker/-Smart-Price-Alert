-- Smart Price Alert - PostgreSQL Schema for the Python APScheduler Worker

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  whatsapp_number TEXT DEFAULT '',
  email_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  whatsapp_alerts_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  web_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('amazon', 'flipkart', 'meesho', 'myntra', 'other')),
  image_url TEXT DEFAULT '',
  category TEXT DEFAULT '',
  current_price NUMERIC(12, 2) NOT NULL CHECK (current_price >= 0),
  previous_price NUMERIC(12, 2) NOT NULL CHECK (previous_price >= 0),
  target_price NUMERIC(12, 2) NOT NULL CHECK (target_price >= 0),
  lowest_price NUMERIC(12, 2) NOT NULL CHECK (lowest_price >= 0),
  highest_price NUMERIC(12, 2) NOT NULL CHECK (highest_price >= 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'price_drop', 'price_increase', 'target_reached', 'manual_only', 'paused')
  ),
  extraction_mode TEXT NOT NULL DEFAULT 'auto' CHECK (extraction_mode IN ('auto', 'manual')),
  check_interval_minutes INTEGER NOT NULL DEFAULT 60 CHECK (check_interval_minutes BETWEEN 5 AND 1440),
  last_drop_notified_price NUMERIC(12, 2),
  last_extraction_note TEXT DEFAULT '',
  last_checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_due_check
  ON products (extraction_mode, status, last_checked_at);

CREATE TABLE IF NOT EXISTS price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
  previous_price NUMERIC(12, 2) NOT NULL CHECK (previous_price >= 0),
  change_amount NUMERIC(12, 2) NOT NULL,
  change_percent NUMERIC(8, 2) NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('initial', 'auto', 'manual')),
  note TEXT DEFAULT '',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_history_product
  ON price_history (product_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  dedupe_key TEXT NOT NULL UNIQUE,
  previous_price NUMERIC(12, 2) NOT NULL,
  current_price NUMERIC(12, 2) NOT NULL,
  drop_amount NUMERIC(12, 2) NOT NULL,
  discount_percent NUMERIC(6, 2) NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  email_status TEXT NOT NULL DEFAULT 'disabled',
  whatsapp_status TEXT NOT NULL DEFAULT 'disabled',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
