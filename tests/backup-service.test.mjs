import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './test-helpers.mjs';
import { createBackupService, hasValidSqliteHeader } from '../js/services/backup-service.js';
import { createContasService } from '../js/services/contas-service.js';

test('Backup: rejeita arquivos inválidos e bancos sem tabelas obrigatórias', async () => {
  const { db, queries, SQL } = await createTestDb();
  const backup = createBackupService(db, queries);

  // Bytes aleatórios / texto
  const garbage = new TextEncoder().encode('arquivo invalido qualquer');
  assert.equal(hasValidSqliteHeader(garbage), false);
  const res1 = backup.validateSqliteBytes(garbage);
  assert.equal(res1.valid, false);

  // SQLite válido mas sem as tabelas obrigatórias
  const emptyDb = new SQL.Database();
  emptyDb.run('CREATE TABLE foo (id INTEGER PRIMARY KEY);');
  const invalidSchemaBytes = emptyDb.export();
  emptyDb.close();

  assert.equal(hasValidSqliteHeader(invalidSchemaBytes), true);
  const res2 = backup.validateSqliteBytes(invalidSchemaBytes);
  assert.equal(res2.valid, false);
  assert.match(res2.error, /Tabelas obrigatórias ausentes/);
});

test('Backup: exportação, download automático pré-importação e restauração completa', async () => {
  const { db, queries } = await createTestDb();
  const backup = createBackupService(db, queries);
  const contas = createContasService(db, queries);

  // Status inicial exige backup
  assert.equal(backup.getBackupStatus().needsBackup, true);

  contas.criarConta({ nome: 'Nubank', saldo_inicial_centavos: 120000 });
  contas.criarConta({ nome: 'Itaú', saldo_inicial_centavos: 85000 });

  let exportedFile = null;
  const exported = await backup.exportDatabase({
    downloadFn: (bytes, filename) => {
      exportedFile = { bytes, filename };
    }
  });

  assert.ok(exportedFile);
  assert.match(exportedFile.filename, /^controle-financeiro-\d{4}-\d{2}-\d{2}\.sqlite$/);
  assert.equal(backup.getBackupStatus().needsBackup, false);

  // Cria segundo banco vazio e importa o arquivo exportado
  const { db: db2, queries: q2 } = await createTestDb();
  const backup2 = createBackupService(db2, q2);
  const contas2 = createContasService(db2, q2);
  contas2.criarConta({ nome: 'Temporaria', saldo_inicial_centavos: 1000 });

  let safetyDownload = null;
  await backup2.importDatabase(exported.bytes, {
    downloadSafetyBackupFn: (bytes, filename) => {
      safetyDownload = { bytes, filename };
    }
  });

  assert.ok(safetyDownload);
  assert.match(safetyDownload.filename, /^backup-pre-import-\d{4}-\d{2}-\d{2}\.sqlite$/);

  const restauradas = contas2.listarContas({ apenasAtivas: true });
  assert.equal(restauradas.length, 2);
  assert.deepEqual(
    restauradas.map((c) => c.nome).sort(),
    ['Itaú', 'Nubank']
  );
});
