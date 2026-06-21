const path = require('path');
const fs   = require('fs');

const DB_PATH     = path.join(__dirname, '..', 'dossier.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let _sqlJs = null;   // sql.js instance
let _db    = null;   // sql.js Database
let _inTx  = false;

function save() {
  if (!_inTx && _db) {
    fs.writeFileSync(DB_PATH, Buffer.from(_db.export()));
  }
}

async function initDb() {
  const initSqlJs = require('sql.js');
  _sqlJs = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    _db = new _sqlJs.Database(fs.readFileSync(DB_PATH));
  } else {
    _db = new _sqlJs.Database();
  }

  _db.run('PRAGMA foreign_keys = ON');
  _db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));
  save();
}

// ── Compatibility shim (mirrors better-sqlite3 surface) ──────────────────
const db = {
  prepare(sql) {
    return {
      run(...args) {
        const stmt = _db.prepare(sql);
        stmt.run(args.length ? args : null);
        stmt.free();
        const r = _db.exec('SELECT last_insert_rowid() AS id, changes() AS c');
        const lastInsertRowid = r[0]?.values[0]?.[0] ?? null;
        const changes         = r[0]?.values[0]?.[1] ?? 0;
        if (!_inTx) save();
        return { lastInsertRowid, changes };
      },
      get(...args) {
        const stmt = _db.prepare(sql);
        if (args.length) stmt.bind(args);
        const row = stmt.step() ? stmt.getAsObject() : undefined;
        stmt.free();
        return row;
      },
      all(...args) {
        const stmt = _db.prepare(sql);
        if (args.length) stmt.bind(args);
        const rows = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
      }
    };
  },

  transaction(fn) {
    return (...args) => {
      _db.run('BEGIN');
      _inTx = true;
      try {
        fn(...args);
        _db.run('COMMIT');
      } catch (err) {
        _db.run('ROLLBACK');
        _inTx = false;
        throw err;
      }
      _inTx = false;
      save();
    };
  },

  exec(sql) {
    _db.exec(sql);
    save();
  },

  pragma() {} // no-op; handled via exec if needed
};

module.exports = { initDb, db };
