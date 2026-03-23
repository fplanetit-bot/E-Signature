import initSqlJs, { Database as SqlJsDatabase, SqlJsStatic } from 'sql.js';
import path from 'path';
import fs from 'fs';

// sql.js ships its WASM file at a known location inside node_modules
const WASM_PATH = path.join(
  require.resolve('sql.js'),
  '../../dist/sql-wasm.wasm'
);

const DB_DIR = path.join(__dirname, '../../database');
const DB_PATH = path.join(DB_DIR, 'esignature.db');

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

// ── Compatibility shim ────────────────────────────────────────────────────────
// Wraps sql.js to expose the same synchronous API as better-sqlite3 so that
// all service files can use db.prepare('...').run/get/all without changes.

type BindValue = string | number | null | Buffer | Uint8Array;

function normalizeParams(params: unknown[]): BindValue[] {
  // Support both .run(a, b, c) and .run(...[a, b, c])
  const flat = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
  return (flat as unknown[]).map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as BindValue;
  });
}

class PreparedStatement {
  constructor(private inner: SqlJsDatabase, private sql: string, private save: () => void) {}

  run(...params: unknown[]): { changes: number } {
    this.inner.run(this.sql, normalizeParams(params));
    this.save();
    return { changes: this.inner.getRowsModified() };
  }

  get(...params: unknown[]): Record<string, unknown> | undefined {
    const stmt = this.inner.prepare(this.sql);
    const bound = normalizeParams(params);
    if (bound.length) stmt.bind(bound);
    let result: Record<string, unknown> | undefined;
    if (stmt.step()) {
      result = stmt.getAsObject() as Record<string, unknown>;
    }
    stmt.free();
    return result;
  }

  all(...params: unknown[]): Record<string, unknown>[] {
    const stmt = this.inner.prepare(this.sql);
    const bound = normalizeParams(params);
    if (bound.length) stmt.bind(bound);
    const rows: Record<string, unknown>[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject() as Record<string, unknown>);
    stmt.free();
    return rows;
  }
}

class SqliteDb {
  constructor(private inner: SqlJsDatabase, private dbPath: string) {}

  prepare(sql: string): PreparedStatement {
    return new PreparedStatement(this.inner, sql, () => this._save());
  }

  exec(sql: string): void {
    this.inner.run(sql);
    this._save();
  }

  pragma(str: string): void {
    this.inner.run(`PRAGMA ${str}`);
  }

  private _save(): void {
    const data = this.inner.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }
}

// ── Singleton ─────────────────────────────────────────────────────────────────
let _db: SqliteDb | null = null;

export function getDb(): SqliteDb {
  if (!_db) throw new Error('Database not initialized — call initDatabase() first');
  return _db;
}

export async function initDatabase(): Promise<SqliteDb> {
  if (_db) return _db;

  const SQL: SqlJsStatic = await initSqlJs({
    locateFile: () => WASM_PATH,
  });

  let inner: SqlJsDatabase;
  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    inner = new SQL.Database(buf);
  } else {
    inner = new SQL.Database();
  }

  inner.run('PRAGMA foreign_keys = ON');

  inner.run(`
    CREATE TABLE IF NOT EXISTS documents (
      id              TEXT PRIMARY KEY,
      title           TEXT NOT NULL,
      filename        TEXT NOT NULL,
      filepath        TEXT NOT NULL,
      filesize        INTEGER NOT NULL,
      page_count      INTEGER,
      status          TEXT NOT NULL DEFAULT 'draft',
      owner_email     TEXT NOT NULL,
      signed_filepath TEXT,
      ai_analysis     TEXT,
      expires_at      TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS signers (
      id                TEXT PRIMARY KEY,
      document_id       TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      name              TEXT NOT NULL,
      email             TEXT NOT NULL,
      order_index       INTEGER NOT NULL DEFAULT 0,
      status            TEXT NOT NULL DEFAULT 'pending',
      token             TEXT UNIQUE,
      token_expires_at  TEXT,
      message           TEXT,
      signed_at         TEXT,
      rejected_at       TEXT,
      rejection_reason  TEXT,
      ip_address        TEXT,
      user_agent        TEXT,
      created_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS signature_fields (
      id           TEXT PRIMARY KEY,
      document_id  TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      signer_id    TEXT REFERENCES signers(id),
      field_type   TEXT NOT NULL,
      page         INTEGER NOT NULL,
      x            REAL NOT NULL,
      y            REAL NOT NULL,
      width        REAL NOT NULL,
      height       REAL NOT NULL,
      label        TEXT,
      required     INTEGER NOT NULL DEFAULT 1,
      ai_detected  INTEGER NOT NULL DEFAULT 0,
      value        TEXT,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS signatures (
      id           TEXT PRIMARY KEY,
      signer_id    TEXT NOT NULL REFERENCES signers(id),
      document_id  TEXT NOT NULL REFERENCES documents(id),
      field_id     TEXT REFERENCES signature_fields(id),
      type         TEXT NOT NULL,
      data_url     TEXT NOT NULL,
      filepath     TEXT,
      font_family  TEXT,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id           TEXT PRIMARY KEY,
      document_id  TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      signer_id    TEXT REFERENCES signers(id),
      action       TEXT NOT NULL,
      metadata     TEXT,
      ip_address   TEXT,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Persist initial schema
  const data = inner.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));

  _db = new SqliteDb(inner, DB_PATH);
  return _db;
}

// Proxy: all service files import `db` directly and call methods synchronously.
// We export a lazy proxy so imports resolve before initDatabase() completes.
const handler: ProxyHandler<object> = {
  get(_target, prop: string) {
    return (getDb() as unknown as Record<string, unknown>)[prop];
  },
};

export default new Proxy({}, handler) as SqliteDb;
