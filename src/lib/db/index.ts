/**
 * AnsibleLite 数据库层
 * 使用 better-sqlite3 + WAL 模式，支持并发读、串行写
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// 数据库单例
let db: Database.Database | null = null;

// 数据目录路径
const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'ansiblelite.db');

/**
 * 获取数据库实例（单例模式）
 */
export function getDb(): Database.Database {
  if (!db) {
    // 确保数据目录存在
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    // 确保子目录存在
    const subDirs = ['artifacts', 'roles', 'plays', 'playbooks', 'plugins/modules', 'plugins/filters', 'plugins/callback', 'uploads'];
    for (const dir of subDirs) {
      const fullPath = path.join(DATA_DIR, dir);
      if (!fs.existsSync(fullPath)) {
        fs.mkdirSync(fullPath, { recursive: true });
      }
    }

    db = new Database(DB_PATH);
    // 启用 WAL 模式，允许并发读
    db.pragma('journal_mode = WAL');
    // 写冲突时等待 5 秒
    db.pragma('busy_timeout = 5000');
    // 启用外键约束
    db.pragma('foreign_keys = ON');

    // 初始化表结构
    initTables(db);
  }
  return db;
}

/**
 * 初始化所有数据库表
 */
function initTables(db: Database.Database): void {
  db.exec(`
    -- 凭据表
    CREATE TABLE IF NOT EXISTS credentials (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL UNIQUE,
      type        TEXT NOT NULL DEFAULT 'ssh_key',
      username    TEXT,
      password    TEXT,
      private_key TEXT,
      passphrase  TEXT,
      token       TEXT,
      created_at  TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at  TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- 主机表
    CREATE TABLE IF NOT EXISTS hosts (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      name            TEXT NOT NULL,
      ip              TEXT NOT NULL,
      ssh_port        INTEGER DEFAULT 22,
      connection_type TEXT NOT NULL DEFAULT 'ssh',
      credential_id   INTEGER REFERENCES credentials(id) ON DELETE SET NULL,
      tags            TEXT DEFAULT '[]',
      host_vars       TEXT DEFAULT '{}',
      status          TEXT DEFAULT 'active',
      http_endpoint   TEXT,
      http_token      TEXT,
      created_at      TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at      TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- 主机组表
    CREATE TABLE IF NOT EXISTS host_groups (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL UNIQUE,
      parent_id   INTEGER REFERENCES host_groups(id) ON DELETE SET NULL,
      group_vars  TEXT DEFAULT '{}',
      description TEXT DEFAULT '',
      created_at  TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at  TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- 主机-组关联表
    CREATE TABLE IF NOT EXISTS host_group_members (
      host_id     INTEGER NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
      group_id    INTEGER NOT NULL REFERENCES host_groups(id) ON DELETE CASCADE,
      PRIMARY KEY (host_id, group_id)
    );

    -- Playbook 表
    CREATE TABLE IF NOT EXISTS playbooks (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL UNIQUE,
      content     TEXT DEFAULT '---\n',
      description TEXT DEFAULT '',
      created_at  TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at  TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- Role 表
    CREATE TABLE IF NOT EXISTS roles (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL UNIQUE,
      version     TEXT DEFAULT '',
      source      TEXT DEFAULT 'upload',
      description TEXT DEFAULT '',
      path        TEXT NOT NULL,
      enabled     INTEGER DEFAULT 1,
      created_at  TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at  TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- Play 表（剧本片段，可复用）
    CREATE TABLE IF NOT EXISTS plays (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      content     TEXT NOT NULL DEFAULT '---\n',
      category    TEXT DEFAULT '',
      tags        TEXT DEFAULT '[]',
      description TEXT DEFAULT '',
      created_at  TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at  TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- 制品包表
    CREATE TABLE IF NOT EXISTS artifacts (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      version     TEXT NOT NULL DEFAULT '1.0.0',
      filename    TEXT NOT NULL,
      file_path   TEXT NOT NULL,
      file_size   INTEGER NOT NULL DEFAULT 0,
      checksum    TEXT DEFAULT '',
      description TEXT DEFAULT '',
      tags        TEXT DEFAULT '[]',
      created_at  TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- 插件表
    CREATE TABLE IF NOT EXISTS plugins (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL UNIQUE,
      type        TEXT NOT NULL DEFAULT 'module',
      version     TEXT DEFAULT '',
      source      TEXT DEFAULT 'upload',
      path        TEXT NOT NULL,
      config      TEXT DEFAULT '{}',
      enabled     INTEGER DEFAULT 1,
      description TEXT DEFAULT '',
      created_at  TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at  TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- Ansible 配置表
    CREATE TABLE IF NOT EXISTS ansible_configs (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL UNIQUE,
      config      TEXT NOT NULL DEFAULT '',
      is_default  INTEGER DEFAULT 0,
      created_at  TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at  TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- 任务执行记录表
    CREATE TABLE IF NOT EXISTS task_records (
      id              TEXT PRIMARY KEY,
      playbook_id     INTEGER REFERENCES playbooks(id) ON DELETE SET NULL,
      playbook_name   TEXT DEFAULT '',
      inventory_summary TEXT DEFAULT '',
      status          TEXT NOT NULL DEFAULT 'pending',
      exit_code       INTEGER,
      user            TEXT DEFAULT 'admin',
      trigger         TEXT DEFAULT 'manual',
      extra_vars      TEXT DEFAULT '{}',
      result_summary  TEXT DEFAULT '{}',
      started_at      TEXT,
      finished_at     TEXT,
      created_at      TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- 任务输出表
    CREATE TABLE IF NOT EXISTS task_outputs (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id     TEXT NOT NULL REFERENCES task_records(id) ON DELETE CASCADE,
      stream      TEXT NOT NULL DEFAULT 'stdout',
      content     TEXT NOT NULL,
      line_no     INTEGER,
      timestamp   TEXT DEFAULT (datetime('now', 'localtime'))
    );

    -- 插入默认 Ansible 配置
    INSERT OR IGNORE INTO ansible_configs (id, name, config, is_default) VALUES (
      1, '默认配置',
      '[defaults]\nhost_key_checking = False\nretry_files_enabled = False\ntimeout = 30\n\n[privilege_escalation]\nbecome = True\nbecome_method = sudo',
      1
    );
  `);
}

/**
 * 关闭数据库连接
 */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
