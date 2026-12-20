import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SqliteService } from '../js/db/sqlite-service.js';
import { createQueries } from '../js/db/queries.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const initSqlJs = require('../assets/lib/sql-wasm.js');

let cachedSQL = null;

export async function getTestSQL() {
  if (!cachedSQL) {
    const wasmPath = path.resolve(__dirname, '../assets/lib/sql-wasm.wasm');
    cachedSQL = await initSqlJs({
      locateFile: () => wasmPath
    });
  }
  return cachedSQL;
}

export async function createTestDb() {
  const SQL = await getTestSQL();
  const db = new SqliteService();
  await db.init({ SQL, disableIndexedDB: true });
  const queries = createQueries(db);
  return { db, queries, SQL };
}
