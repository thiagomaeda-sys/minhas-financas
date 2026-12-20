import { sqliteService } from '../db/sqlite-service.js';
import { createQueries } from '../db/queries.js';
import { REQUIRED_TABLES } from '../db/schema.js';
import { getTodayISO } from '../utils/date-utils.js';

const SQLITE_MAGIC = 'SQLite format 3\0';

export function triggerFileDownload(bytes, filename) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const blob = new Blob([bytes], { type: 'application/x-sqlite3' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function hasValidSqliteHeader(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 16) return false;
  for (let i = 0; i < SQLITE_MAGIC.length; i++) {
    if (bytes[i] !== SQLITE_MAGIC.charCodeAt(i)) return false;
  }
  return true;
}

export function createBackupService(db = sqliteService, q = createQueries(db)) {
  return {
    getBackupStatus(referenceDate = new Date()) {
      const ultimoBackupISO = q.getConfig('ultimo_backup') || '';
      if (!ultimoBackupISO) {
        return {
          ultimoBackupISO: '',
          daysSinceBackup: null,
          needsBackup: true
        };
      }
      const backupDate = new Date(ultimoBackupISO);
      if (Number.isNaN(backupDate.getTime())) {
        return {
          ultimoBackupISO,
          daysSinceBackup: null,
          needsBackup: true
        };
      }
      const diffMs = referenceDate.getTime() - backupDate.getTime();
      const days = Math.floor(diffMs / 86400000);
      return {
        ultimoBackupISO,
        daysSinceBackup: Math.max(0, days),
        needsBackup: days >= 7
      };
    },

    validateSqliteBytes(inputBytes) {
      const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes || []);
      if (!hasValidSqliteHeader(bytes)) {
        return {
          valid: false,
          error: 'Arquivo inválido: assinatura SQLite 3 não reconhecida.'
        };
      }

      const SQL = db.getSQL();
      if (!SQL) {
        return {
          valid: false,
          error: 'Motor SQLite não inicializado.'
        };
      }

      let tempDb = null;
      try {
        tempDb = new SQL.Database(bytes);
        const res = tempDb.exec("SELECT name FROM sqlite_master WHERE type = 'table'");
        const existing = new Set(
          res.length > 0 ? res[0].values.map((row) => String(row[0])) : []
        );
        const missing = REQUIRED_TABLES.filter((table) => !existing.has(table));
        if (missing.length > 0) {
          return {
            valid: false,
            error: `Banco incompatível. Tabelas obrigatórias ausentes: ${missing.join(', ')}.`
          };
        }
        return { valid: true, error: null };
      } catch (err) {
        return {
          valid: false,
          error: `Arquivo SQLite corrompido ou ilegível (${err.message}).`
        };
      } finally {
        if (tempDb) {
          try {
            tempDb.close();
          } catch {
            // noop
          }
        }
      }
    },

    async exportDatabase({
      referenceDate = new Date(),
      downloadFn = triggerFileDownload
    } = {}) {
      const isoNow = referenceDate.toISOString();
      q.setConfig('ultimo_backup', isoNow);
      await db.flush();

      const bytes = db.exportBytes();
      const filename = `controle-financeiro-${getTodayISO(referenceDate)}.sqlite`;
      if (typeof downloadFn === 'function') {
        downloadFn(bytes, filename);
      }
      return { bytes, filename, ultimoBackupISO: isoNow };
    },

    async importDatabase(inputBytes, {
      referenceDate = new Date(),
      downloadSafetyBackupFn = triggerFileDownload
    } = {}) {
      const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes || []);
      const validation = this.validateSqliteBytes(bytes);
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      // Backup automático de segurança do banco vigente antes de sobrescrever
      const currentBytes = db.exportBytes();
      const safetyFilename = `backup-pre-import-${getTodayISO(referenceDate)}.sqlite`;
      if (typeof downloadSafetyBackupFn === 'function') {
        downloadSafetyBackupFn(currentBytes, safetyFilename);
      }

      await db.replaceDatabaseBytes(bytes);
      return { safetyFilename };
    }
  };
}

export const backupService = createBackupService(sqliteService);
