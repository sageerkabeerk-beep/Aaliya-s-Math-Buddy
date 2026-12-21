-- Local SQLite Schema for Aaliya's Math Buddy Windows Desktop (Offline & Crash Recovery)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS local_lessons (
  chapter_id TEXT PRIMARY KEY,
  chapter_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  current_step INTEGER NOT NULL DEFAULT 1,
  completion_pct INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'not_started',
  offline_payload_json TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS paused_lesson_snapshots (
  chapter_id TEXT PRIMARY KEY,
  snapshot_json TEXT NOT NULL,
  saved_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS local_chat_archives (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL,
  chapter_title TEXT NOT NULL,
  step INTEGER NOT NULL DEFAULT 1,
  messages_json TEXT NOT NULL,
  archived_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS desktop_preferences (
  pref_key TEXT PRIMARY KEY,
  pref_value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sync_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  synced INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
