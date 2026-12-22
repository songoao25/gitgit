-- gitgit comments (Cloudflare D1, free tier).
-- Apply: wrangler d1 execute gitgit-comments --remote --file comments/schema.sql
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  repo TEXT NOT NULL,
  parent_id INTEGER,
  uid INTEGER NOT NULL,
  login TEXT NOT NULL,
  avatar TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'visible', -- visible | held | deleted
  reports INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS comment_reports (
  comment_id INTEGER NOT NULL,
  uid INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (comment_id, uid)
);
CREATE INDEX IF NOT EXISTS idx_comments_repo ON comments(repo, status, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_uid ON comments(uid, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id);
CREATE INDEX IF NOT EXISTS idx_reports_uid ON comment_reports(uid, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_status ON comments(status, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_lower_repo ON comments(lower(repo), status, created_at);
