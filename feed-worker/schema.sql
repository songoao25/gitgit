CREATE TABLE IF NOT EXISTS feed_v1_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0,
  generated_at TEXT,
  checked_at TEXT,
  stale INTEGER NOT NULL DEFAULT 0,
  min_delta_since INTEGER NOT NULL DEFAULT 0,
  pool_etag TEXT,
  pool_hash TEXT,
  pool_generated_at TEXT,
  pool_ids TEXT,
  pool_checked_at TEXT,
  fresh_hash TEXT,
  fresh_generated_at TEXT,
  fresh_checked_at TEXT,
  last_error TEXT
);
CREATE TABLE IF NOT EXISTS feed_v1_fresh (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  changed_revision INTEGER NOT NULL,
  body TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feed_v1_fresh_rev ON feed_v1_fresh(changed_revision);
CREATE TABLE IF NOT EXISTS feed_v1_tombstones (
  id TEXT PRIMARY KEY,
  full_name TEXT,
  revision INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS feed_v1_tombstones_rev ON feed_v1_tombstones(revision);