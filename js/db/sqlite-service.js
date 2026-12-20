import { applySchema } from './schema.js';

const IDB_NAME = 'db_financeiro';
const IDB_VERSION = 1;
const IDB_STORE = 'sqlite_store';
const IDB_KEY = 'main';

function openIDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGetBytes() {
  const idb = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.get(IDB_KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => idb.close();
  });
}

async function idbSaveBytes(bytes) {
  const idb = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.put(bytes, IDB_KEY);
    tx.oncomplete = () => {
      idb.close();
      resolve();
    };
    tx.onerror = () => {
      idb.close();
      reject(tx.error);
    };
  });
}

export class SqliteService {
  constructor() {
    this.SQL = null;
    this.db = null;
    this.useIndexedDB = true;
    this._inTransaction = false;
    this._persistChain = Promise.resolve();
  }

  async init(options = {}) {
    const {
      SQL = null,
      disableIndexedDB = false,
      locateFile = (file) => `./assets/lib/${file}`
    } = options;

    this.useIndexedDB = !disableIndexedDB && typeof indexedDB !== 'undefined';

    if (SQL) {
      this.SQL = SQL;
    } else if (typeof globalThis.initSqlJs === 'function') {
      this.SQL = await globalThis.initSqlJs({ locateFile });
    } else {
      throw new Error('Biblioteca sql.js (initSqlJs) não encontrada.');
    }

    let savedBytes = null;
    if (this.useIndexedDB) {
      savedBytes = await idbGetBytes();
    }

    if (savedBytes && savedBytes.byteLength > 0) {
      const uint8 = savedBytes instanceof Uint8Array ? savedBytes : new Uint8Array(savedBytes);
      this.db = new this.SQL.Database(uint8);
      applySchema(this.db);
    } else {
      this.db = new this.SQL.Database();
      applySchema(this.db);
      await this.persist();
    }

    return this;
  }

  ensureReady() {
    if (!this.db) {
      throw new Error('Banco de dados SQLite não inicializado.');
    }
  }

  getSQL() {
    return this.SQL;
  }

  persist() {
    this.ensureReady();
    if (!this.useIndexedDB) return Promise.resolve();
    const bytes = this.db.export();
    this._persistChain = this._persistChain
      .then(() => idbSaveBytes(bytes))
      .catch((err) => {
        console.error('Erro ao persistir SQLite no IndexedDB:', err);
        throw err;
      });
    return this._persistChain;
  }

  exportBytes() {
    this.ensureReady();
    return this.db.export();
  }

  async replaceDatabaseBytes(bytes) {
    if (!this.SQL) throw new Error('SQL.js não inicializado.');
    const nextBytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const nextDb = new this.SQL.Database(nextBytes);
    applySchema(nextDb);

    if (this.db) {
      this.db.close();
    }
    this.db = nextDb;
    await this.persist();
  }

  all(sql, params = []) {
    this.ensureReady();
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      const rows = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  get(sql, params = []) {
    const rows = this.all(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  run(sql, params = [], { skipPersist = false } = {}) {
    this.ensureReady();
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      stmt.step();
    } finally {
      stmt.free();
    }

    const lastIdRow = this.get('SELECT last_insert_rowid() AS id, changes() AS changes');
    if (!skipPersist && !this._inTransaction) {
      this.persist();
    }
    return {
      lastInsertRowid: lastIdRow ? lastIdRow.id : 0,
      changes: lastIdRow ? lastIdRow.changes : 0
    };
  }

  transaction(fn) {
    this.ensureReady();
    if (this._inTransaction) {
      return fn();
    }
    this._inTransaction = true;
    this.db.run('BEGIN TRANSACTION;');
    try {
      const result = fn();
      this.db.run('COMMIT;');
      this._inTransaction = false;
      this.persist();
      return result;
    } catch (error) {
      try {
        this.db.run('ROLLBACK;');
      } catch {
        // ignora erro de rollback se já revertido
      }
      this._inTransaction = false;
      throw error;
    }
  }

  async flush() {
    await this._persistChain;
  }
}

export const sqliteService = new SqliteService();
