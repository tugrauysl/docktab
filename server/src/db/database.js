import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isAgentMode = (process.env.MODE || 'master').toLowerCase().trim() === 'agent';

// Data directory (only created in master mode)
const dataDir = process.env.DOCKTAB_DATA_DIR
  ? path.resolve(process.env.DOCKTAB_DATA_DIR)
  : path.resolve(__dirname, '../../data');
if (!isAgentMode && !fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'docktab.db');
const db = isAgentMode ? null : new DatabaseSync(dbPath);

// Enable WAL mode & busy timeout so concurrent CLI commands (reset-password) never hit SQLITE_BUSY
if (db) {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
}

// Initialize Tables
export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'admin',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_login_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS container_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      container_id TEXT NOT NULL,
      container_name TEXT NOT NULL,
      cpu_percent REAL DEFAULT 0,
      cpu_limit_percent REAL DEFAULT 100,
      memory_mb REAL DEFAULT 0,
      memory_limit_mb REAL DEFAULT 0,
      memory_percent REAL DEFAULT 0,
      net_rx_kb REAL DEFAULT 0,
      net_tx_kb REAL DEFAULT 0,
      host_cpu_percent REAL DEFAULT 0,
      host_memory_mb REAL DEFAULT 0,
      host_memory_total_mb REAL DEFAULT 0,
      host_net_rx_kb REAL DEFAULT 0,
      host_net_tx_kb REAL DEFAULT 0,
      timestamp INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_metrics_container_time 
      ON container_metrics(container_id, timestamp);

    CREATE TABLE IF NOT EXISTS alert_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      container_id TEXT,
      container_name TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      level TEXT DEFAULT 'warning',
      channel TEXT DEFAULT 'all',
      timestamp INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alert_rules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      container_id TEXT DEFAULT '*',
      metric_type TEXT NOT NULL, -- 'cpu', 'memory', 'status', 'network_anomaly'
      threshold REAL NOT NULL,
      duration_seconds INTEGER DEFAULT 30,
      enabled INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS nodes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      token TEXT NOT NULL UNIQUE,
      status TEXT DEFAULT 'offline',
      hostname TEXT DEFAULT '',
      last_seen INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Safe schema migrations for existing SQLite databases
  const existingCols = db.prepare('PRAGMA table_info(container_metrics)').all().map(c => c.name);
  const migrations = [
    { name: 'node_id', def: "TEXT DEFAULT 'local'" },
    { name: 'cpu_limit_percent', def: 'REAL DEFAULT 100' },
    { name: 'memory_limit_mb', def: 'REAL DEFAULT 0' },
    { name: 'host_cpu_percent', def: 'REAL DEFAULT 0' },
    { name: 'host_memory_mb', def: 'REAL DEFAULT 0' },
    { name: 'host_memory_total_mb', def: 'REAL DEFAULT 0' },
    { name: 'host_net_rx_kb', def: 'REAL DEFAULT 0' },
    { name: 'host_net_tx_kb', def: 'REAL DEFAULT 0' }
  ];
  for (const col of migrations) {
    if (!existingCols.includes(col.name)) {
      db.exec(`ALTER TABLE container_metrics ADD COLUMN ${col.name} ${col.def}`);
    }
  }

  // Default seed settings if not present
  const defaultSettings = [
    { key: 'admin_password', value: '' }, // empty means initial setup needed
    { key: 'auth_enabled', value: 'false' }, // default false for instant ease-of-use
    { key: 'jwt_secret', value: 'docktab-secret-jwt-key-' + Math.random().toString(36).substring(2) },
    { key: 'discord_webhook_url', value: '' },
    { key: 'telegram_bot_token', value: '' },
    { key: 'telegram_chat_id', value: '' },
    { key: 'slack_webhook_url', value: '' },
    { key: 'notifications_enabled', value: 'true' },
    { key: 'cpu_threshold', value: '85' }, // %
    { key: 'memory_threshold', value: '85' }, // %
    { key: 'network_anomaly_multiplier', value: '4' }, // 4x above baseline
    { key: 'metrics_retention_hours', value: '24' },
    { key: 'notification_lang', value: 'en' },
    { key: 'notification_title_template', value: '[{{level}}] {{title}} - {{container}}' },
    { key: 'notification_body_template', value: 'Container: {{container}}\nStack: {{project}}\nLevel: {{level}}\nDetails: {{message}}\nCPU: {{cpu}} | RAM: {{memory}}\nTime: {{time}}' },
    { key: 'display_timezone', value: 'auto' },
    { key: 'server_timezone', value: 'Europe/Istanbul' },
    { key: 'appearance_theme', value: 'midnight' },
    { key: 'appearance_accent', value: 'blue' },
    { key: 'appearance_density', value: 'comfortable' },
    { key: 'smtp_host', value: '' },
    { key: 'smtp_port', value: '587' },
    { key: 'smtp_user', value: '' },
    { key: 'smtp_pass', value: '' },
    { key: 'smtp_from', value: '' },
  ];

  const getStmt = db.prepare('SELECT value FROM settings WHERE key = ?');
  const insertStmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');

  for (const s of defaultSettings) {
    const existing = getStmt.get(s.key);
    if (!existing) {
      insertStmt.run(s.key, s.value);
    }
  }

  // Migrate legacy emoji/Turkish default notification templates if untouched
  const legacyEmojiPattern = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
  const legacyTitle = getStmt.get('notification_title_template');
  if (
    legacyTitle?.value &&
    legacyEmojiPattern.test(legacyTitle.value) &&
    legacyTitle.value.includes('[{{level}}] {{title}} - {{container}}')
  ) {
    db.prepare('UPDATE settings SET value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?').run(
      '[{{level}}] {{title}} - {{container}}',
      'notification_title_template'
    );
  }
  const legacyBody = getStmt.get('notification_body_template');
  if (
    legacyBody?.value &&
    legacyEmojiPattern.test(legacyBody.value) &&
    legacyBody.value.includes('Konteyner: {{container}}')
  ) {
    db.prepare('UPDATE settings SET value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?').run(
      'Container: {{container}}\nStack: {{project}}\nLevel: {{level}}\nDetails: {{message}}\nCPU: {{cpu}} | RAM: {{memory}}\nTime: {{time}}',
      'notification_body_template'
    );
  }

  // Migrate legacy single admin_password into users table if present
  const userCountRow = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCountRow.count === 0) {
    const legacyAdminPwd = getStmt.get('admin_password');
    if (legacyAdminPwd?.value && legacyAdminPwd.value.length > 0) {
      db.prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)').run(
        'admin',
        '',
        legacyAdminPwd.value,
        'owner'
      );
      db.prepare('UPDATE settings SET value = ? WHERE key = ?').run('', 'admin_password');
    }
  }

  // Ensure existing databases always have a primary owner account
  const totalUsersRow = db.prepare('SELECT COUNT(*) as count FROM users').get();
  const ownerCountRow = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'owner'").get();
  if (Number(totalUsersRow?.count) > 0 && Number(ownerCountRow?.count) === 0) {
    const firstUser = db.prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1').get();
    if (firstUser?.id) {
      db.prepare("UPDATE users SET role = 'owner' WHERE id = ?").run(firstUser.id);
    }
  }

  // Default alert rules
  const rulesCount = db.prepare('SELECT COUNT(*) as count FROM alert_rules').get();
  if (rulesCount.count === 0) {
    const insertRule = db.prepare('INSERT INTO alert_rules (id, name, container_id, metric_type, threshold, duration_seconds, enabled) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insertRule.run('rule_cpu_high', 'High CPU Usage', '*', 'cpu', 85, 30, 1);
    insertRule.run('rule_ram_high', 'High RAM Usage', '*', 'memory', 85, 30, 1);
    insertRule.run('rule_container_down', 'Container Down / Crashed', '*', 'status', 0, 0, 1);
    insertRule.run('rule_net_anomaly', 'Network Traffic Anomaly', '*', 'network_anomaly', 4, 10, 1);
  }

  console.log('[DB] SQLite database initialized at:', dbPath);
}

// Settings helper
export const SettingsDB = {
  get(key) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? row.value : null;
  },
  getAll() {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const result = {};
    for (const r of rows) {
      result[r.key] = r.value;
    }
    return result;
  },
  set(key, value) {
    db.prepare(`
      INSERT INTO settings (key, value, updated_at) 
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `).run(key, String(value));
  },
  setMultiple(settingsObj) {
    for (const [key, value] of Object.entries(settingsObj)) {
      this.set(key, value);
    }
  }
};

// Metrics DB helper
export const MetricsDB = {
  insert(metric) {
    const stmt = db.prepare(`
      INSERT INTO container_metrics 
      (
        node_id,
        container_id,
        container_name,
        cpu_percent,
        cpu_limit_percent,
        memory_mb,
        memory_limit_mb,
        memory_percent,
        net_rx_kb,
        net_tx_kb,
        host_cpu_percent,
        host_memory_mb,
        host_memory_total_mb,
        host_net_rx_kb,
        host_net_tx_kb,
        timestamp
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      metric.node_id || 'local',
      metric.container_id,
      metric.container_name,
      metric.cpu_percent || 0,
      metric.cpu_limit_percent ?? 100,
      metric.memory_mb || 0,
      metric.memory_limit_mb || 0,
      metric.memory_percent || 0,
      metric.net_rx_kb || 0,
      metric.net_tx_kb || 0,
      metric.host_cpu_percent || 0,
      metric.host_memory_mb || 0,
      metric.host_memory_total_mb || 0,
      metric.host_net_rx_kb || 0,
      metric.host_net_tx_kb || 0,
      metric.timestamp
    );
  },
  getRecent(containerId, limit = 60, nodeId = null) {
    if (nodeId) {
      return db.prepare(`
        SELECT * FROM container_metrics 
        WHERE (node_id = ? OR (? = 'local' AND (node_id IS NULL OR node_id = 'local')))
          AND (container_id = ? OR container_id LIKE ? || '%' OR container_name = ?)
        ORDER BY timestamp DESC 
        LIMIT ?
      `).all(nodeId, nodeId, containerId, containerId, containerId, limit).reverse();
    }
    return db.prepare(`
      SELECT * FROM container_metrics 
      WHERE container_id = ? OR container_id LIKE ? || '%' OR container_name = ?
      ORDER BY timestamp DESC 
      LIMIT ?
    `).all(containerId, containerId, containerId, limit).reverse();
  },
  getAggregatedRecent(minutes = 15) {
    const since = Date.now() - (minutes * 60 * 1000);
    return db.prepare(`
      SELECT 
        timestamp,
        SUM(cpu_percent) as total_cpu,
        SUM(memory_mb) as total_memory_mb,
        SUM(net_rx_kb) as total_net_rx_kb,
        SUM(net_tx_kb) as total_net_tx_kb,
        COUNT(DISTINCT container_id) as active_containers
      FROM container_metrics
      WHERE timestamp >= ?
      GROUP BY timestamp / 10000 -- 10 sn gruplama
      ORDER BY timestamp ASC
    `).all(since);
  },
  prune(hours = 24) {
    const cutoff = Date.now() - (hours * 3600 * 1000);
    const info = db.prepare('DELETE FROM container_metrics WHERE timestamp < ?').run(cutoff);
    return info.changes;
  }
};

// Alerts DB helper
export const AlertsDB = {
  log(containerId, containerName, title, message, level = 'warning', channel = 'all') {
    const stmt = db.prepare(`
      INSERT INTO alert_logs (container_id, container_name, title, message, level, channel, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(containerId, containerName, title, message, level, channel, Date.now());
  },
  getRecentLogs(limit = 50) {
    return db.prepare('SELECT * FROM alert_logs ORDER BY timestamp DESC LIMIT ?').all(limit);
  },
  getRules() {
    return db.prepare('SELECT * FROM alert_rules').all();
  },
  updateRule(id, updates) {
    const keys = Object.keys(updates);
    if (keys.length === 0) return;
    const setClause = keys.map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updates), id];
    db.prepare(`UPDATE alert_rules SET ${setClause} WHERE id = ?`).run(...values);
  }
};

// Users DB helper
export const UsersDB = {
  count() {
    const row = db.prepare('SELECT COUNT(*) as count FROM users').get();
    return row ? Number(row.count) : 0;
  },
  countOwners() {
    const row = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'owner'").get();
    return row ? Number(row.count) : 0;
  },
  countAdmins() {
    const row = db.prepare("SELECT COUNT(*) as count FROM users WHERE role IN ('owner', 'admin')").get();
    return row ? Number(row.count) : 0;
  },
  listAll() {
    return db
      .prepare('SELECT id, username, email, role, created_at, last_login_at FROM users ORDER BY id ASC')
      .all();
  },
  findByUsername(identifier) {
    if (!identifier) return null;
    const clean = String(identifier).trim();
    return (
      db
        .prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE OR (email != \'\' AND email = ? COLLATE NOCASE)')
        .get(clean, clean) || null
    );
  },
  findById(id) {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id)) || null;
  },
  create({ username, email = '', passwordHash, role = 'admin' }) {
    const cleanUsername = String(username).trim();
    const cleanEmail = String(email || '').trim();
    const safeRole = role === 'owner' ? 'owner' : role === 'viewer' ? 'viewer' : 'admin';
    const info = db
      .prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(cleanUsername, cleanEmail, passwordHash, safeRole);
    return this.findById(info.lastInsertRowid);
  },
  updatePasswordById(id, passwordHash) {
    const info = db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, Number(id));
    return info.changes > 0;
  },
  updatePasswordByUsername(username, passwordHash) {
    const info = db
      .prepare('UPDATE users SET password_hash = ? WHERE username = ? COLLATE NOCASE')
      .run(passwordHash, String(username).trim());
    return info.changes > 0;
  },
  updateRole(id, role) {
    const safeRole = role === 'viewer' ? 'viewer' : 'admin';
    const info = db
      .prepare("UPDATE users SET role = ? WHERE id = ? AND role != 'owner'")
      .run(safeRole, Number(id));
    return info.changes > 0;
  },
  touchLastLogin(id) {
    db.prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(Number(id));
  },
  deleteById(id) {
    const info = db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
    return info.changes > 0;
  }
};

// Nodes (Multi-Server Agent Hub) DB helper
export const NodesDB = {
  listAll() {
    return db
      .prepare('SELECT id, name, token, status, hostname, last_seen, created_at FROM nodes ORDER BY created_at ASC')
      .all();
  },
  findById(id) {
    if (!id) return null;
    return db.prepare('SELECT * FROM nodes WHERE id = ?').get(String(id)) || null;
  },
  findByToken(token) {
    if (!token) return null;
    return db.prepare('SELECT * FROM nodes WHERE token = ?').get(String(token).trim()) || null;
  },
  create({ id, name, token }) {
    const cleanName = String(name).trim();
    db.prepare(
      "INSERT INTO nodes (id, name, token, status, hostname, last_seen) VALUES (?, ?, ?, 'offline', '', 0)"
    ).run(id, cleanName, token);
    return this.findById(id);
  },
  updateStatus(id, status, lastSeen = null, hostname = null) {
    if (lastSeen !== null && hostname !== null) {
      db.prepare('UPDATE nodes SET status = ?, last_seen = ?, hostname = ? WHERE id = ?').run(
        status,
        Number(lastSeen),
        String(hostname || ''),
        String(id)
      );
    } else if (lastSeen !== null) {
      db.prepare('UPDATE nodes SET status = ?, last_seen = ? WHERE id = ?').run(
        status,
        Number(lastSeen),
        String(id)
      );
    } else {
      db.prepare('UPDATE nodes SET status = ? WHERE id = ?').run(status, String(id));
    }
  },
  deleteById(id) {
    const info = db.prepare('DELETE FROM nodes WHERE id = ?').run(String(id));
    db.prepare('DELETE FROM container_metrics WHERE node_id = ?').run(String(id));
    return info.changes > 0;
  }
};

export default db;

