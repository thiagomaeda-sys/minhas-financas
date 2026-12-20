import { sqliteService } from './sqlite-service.js';

export function createQueries(db = sqliteService) {
  return {
    // ==========================================
    // CONFIGURAÇÕES
    // ==========================================
    getConfig(chave) {
      const row = db.get('SELECT valor FROM configuracoes WHERE chave = ?', [chave]);
      return row ? row.valor : null;
    },

    setConfig(chave, valor) {
      db.run(
        'INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor',
        [chave, String(valor)]
      );
    },

    // ==========================================
    // CONTAS BANCÁRIAS
    // ==========================================
    getContas({ apenasAtivas = false } = {}) {
      const where = apenasAtivas ? 'WHERE c.ativa = 1' : '';
      return db.all(`
        SELECT
          c.id,
          c.nome,
          c.saldo_inicial_centavos,
          c.ativa,
          c.criado_em,
          c.saldo_inicial_centavos
          + COALESCE((SELECT SUM(CASE WHEN m.tipo = 'entrada' THEN m.valor_centavos ELSE -m.valor_centavos END)
                      FROM movimentacoes m
                      WHERE m.conta_id = c.id AND m.pago = 1), 0)
          + COALESCE((SELECT SUM(t.valor_centavos)
                      FROM transferencias t
                      WHERE t.conta_destino_id = c.id), 0)
          - COALESCE((SELECT SUM(t.valor_centavos)
                      FROM transferencias t
                      WHERE t.conta_origem_id = c.id), 0) AS saldo_atual_centavos,
          (
            (SELECT COUNT(*) FROM movimentacoes m WHERE m.conta_id = c.id)
            + (SELECT COUNT(*) FROM movimentacoes_fixas f WHERE f.conta_id = c.id)
            + (SELECT COUNT(*) FROM transferencias t WHERE t.conta_origem_id = c.id OR t.conta_destino_id = c.id)
          ) AS total_vinculos
        FROM contas c
        ${where}
        ORDER BY c.ativa DESC, c.nome COLLATE NOCASE ASC
      `);
    },

    getContaById(id) {
      return db.get('SELECT * FROM contas WHERE id = ?', [id]);
    },

    insertConta({ nome, saldo_inicial_centavos }) {
      return db.run(
        'INSERT INTO contas (nome, saldo_inicial_centavos, ativa) VALUES (?, ?, 1)',
        [nome, saldo_inicial_centavos]
      );
    },

    updateConta(id, { nome, saldo_inicial_centavos }) {
      return db.run(
        'UPDATE contas SET nome = ?, saldo_inicial_centavos = ? WHERE id = ?',
        [nome, saldo_inicial_centavos, id]
      );
    },

    setContaAtiva(id, ativa) {
      return db.run('UPDATE contas SET ativa = ? WHERE id = ?', [ativa ? 1 : 0, id]);
    },

    deleteConta(id) {
      return db.run('DELETE FROM contas WHERE id = ?', [id]);
    },

    getPendentesLiquidosPorContaAte(ano, mes) {
      const targetKey = ano * 100 + mes;
      return db.all(`
        SELECT
          m.conta_id,
          COALESCE(SUM(CASE WHEN m.tipo = 'entrada' THEN m.valor_centavos ELSE -m.valor_centavos END), 0) AS pendente_liquido_centavos
        FROM movimentacoes m
        WHERE m.pago = 0
          AND (m.competencia_ano * 100 + m.competencia_mes) <= ?
        GROUP BY m.conta_id
      `, [targetKey]);
    },

    // ==========================================
    // MOVIMENTAÇÕES FIXAS
    // ==========================================
    getMovimentacoesFixasAtivas() {
      return db.all(`
        SELECT f.*, c.nome AS conta_nome, c.ativa AS conta_ativa
        FROM movimentacoes_fixas f
        JOIN contas c ON c.id = f.conta_id
        WHERE f.ativa = 1
        ORDER BY f.dia_vencimento ASC, f.descricao COLLATE NOCASE ASC
      `);
    },

    getMovimentacaoFixaById(id) {
      return db.get('SELECT * FROM movimentacoes_fixas WHERE id = ?', [id]);
    },

    insertMovimentacaoFixa(data) {
      return db.run(`
        INSERT INTO movimentacoes_fixas
          (descricao, tipo, valor_centavos, conta_id, dia_vencimento, estimado, inicio_ano, inicio_mes, fim_ano, fim_mes, ativa)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `, [
        data.descricao,
        data.tipo,
        data.valor_centavos,
        data.conta_id,
        data.dia_vencimento,
        data.estimado ? 1 : 0,
        data.inicio_ano,
        data.inicio_mes,
        data.fim_ano ?? null,
        data.fim_mes ?? null
      ]);
    },

    updateMovimentacaoFixa(id, data) {
      return db.run(`
        UPDATE movimentacoes_fixas
        SET descricao = ?, tipo = ?, valor_centavos = ?, conta_id = ?, dia_vencimento = ?,
            estimado = ?, fim_ano = ?, fim_mes = ?
        WHERE id = ?
      `, [
        data.descricao,
        data.tipo,
        data.valor_centavos,
        data.conta_id,
        data.dia_vencimento,
        data.estimado ? 1 : 0,
        data.fim_ano ?? null,
        data.fim_mes ?? null,
        id
      ]);
    },

    updateOcorrenciasNaoPagasDaFixa(fixaId, data, fromAno, fromMes) {
      const fromKey = fromAno * 100 + fromMes;
      return db.run(`
        UPDATE movimentacoes
        SET descricao = ?, tipo = ?, valor_centavos = ?, conta_id = ?, dia_vencimento = ?, estimado = ?
        WHERE fixa_id = ?
          AND pago = 0
          AND (competencia_ano * 100 + competencia_mes) >= ?
      `, [
        data.descricao,
        data.tipo,
        data.valor_centavos,
        data.conta_id,
        data.dia_vencimento,
        data.estimado ? 1 : 0,
        fixaId,
        fromKey
      ]);
    },

    deleteOcorrenciasNaoPagasAposFim(fixaId, fimAno, fimMes) {
      const fimKey = fimAno * 100 + fimMes;
      return db.run(`
        DELETE FROM movimentacoes
        WHERE fixa_id = ?
          AND pago = 0
          AND (competencia_ano * 100 + competencia_mes) > ?
      `, [fixaId, fimKey]);
    },

    desativarMovimentacaoFixa(fixaId) {
      return db.run('UPDATE movimentacoes_fixas SET ativa = 0 WHERE id = ?', [fixaId]);
    },

    deleteOcorrenciasFuturasNaoPagasDaFixa(fixaId, fromAno, fromMes) {
      const fromKey = fromAno * 100 + fromMes;
      return db.run(`
        DELETE FROM movimentacoes
        WHERE fixa_id = ?
          AND pago = 0
          AND (competencia_ano * 100 + competencia_mes) >= ?
      `, [fixaId, fromKey]);
    },

    isFixaIgnorada(fixaId, ano, mes) {
      const row = db.get(
        'SELECT 1 AS ok FROM movimentacoes_fixas_ignoradas WHERE fixa_id = ? AND competencia_ano = ? AND competencia_mes = ?',
        [fixaId, ano, mes]
      );
      return Boolean(row);
    },

    registrarFixaIgnorada(fixaId, ano, mes) {
      return db.run(
        'INSERT OR IGNORE INTO movimentacoes_fixas_ignoradas (fixa_id, competencia_ano, competencia_mes) VALUES (?, ?, ?)',
        [fixaId, ano, mes]
      );
    },

    // ==========================================
    // MOVIMENTAÇÕES MENSAIS
    // ==========================================
    insertMovimentacao(data, { orIgnore = false, skipPersist = false } = {}) {
      const verb = orIgnore ? 'INSERT OR IGNORE' : 'INSERT';
      return db.run(`
        ${verb} INTO movimentacoes (
          fixa_id, descricao, tipo, valor_centavos, estimado, pago, conta_id,
          dia_vencimento, competencia_ano, competencia_mes,
          data_pagamento, pagamento_ano, pagamento_mes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        data.fixa_id ?? null,
        data.descricao,
        data.tipo,
        data.valor_centavos,
        data.estimado ? 1 : 0,
        data.pago ? 1 : 0,
        data.conta_id,
        data.dia_vencimento ?? null,
        data.competencia_ano,
        data.competencia_mes,
        data.data_pagamento ?? null,
        data.pagamento_ano ?? null,
        data.pagamento_mes ?? null
      ], { skipPersist });
    },

    getMovimentacaoById(id) {
      return db.get(`
        SELECT m.*, c.nome AS conta_nome
        FROM movimentacoes m
        JOIN contas c ON c.id = m.conta_id
        WHERE m.id = ?
      `, [id]);
    },

    updateMovimentacao(id, data) {
      return db.run(`
        UPDATE movimentacoes
        SET descricao = ?, tipo = ?, valor_centavos = ?, estimado = ?,
            conta_id = ?, dia_vencimento = ?
        WHERE id = ?
      `, [
        data.descricao,
        data.tipo,
        data.valor_centavos,
        data.estimado ? 1 : 0,
        data.conta_id,
        data.dia_vencimento ?? null,
        id
      ]);
    },

    updateMovimentacaoConta(id, contaId) {
      return db.run('UPDATE movimentacoes SET conta_id = ? WHERE id = ?', [contaId, id]);
    },

    marcarMovimentacaoPaga(id, { valor_centavos, data_pagamento, pagamento_ano, pagamento_mes }) {
      return db.run(`
        UPDATE movimentacoes
        SET pago = 1,
            estimado = 0,
            valor_centavos = ?,
            data_pagamento = ?,
            pagamento_ano = ?,
            pagamento_mes = ?
        WHERE id = ?
      `, [valor_centavos, data_pagamento, pagamento_ano, pagamento_mes, id]);
    },

    desmarcarMovimentacaoPaga(id) {
      return db.run(`
        UPDATE movimentacoes
        SET pago = 0,
            data_pagamento = NULL,
            pagamento_ano = NULL,
            pagamento_mes = NULL
        WHERE id = ?
      `, [id]);
    },

    deleteMovimentacao(id) {
      return db.run('DELETE FROM movimentacoes WHERE id = ?', [id]);
    },

    getEmAbertoAntesDe(ano, mes) {
      const targetKey = ano * 100 + mes;
      return db.all(`
        SELECT m.*, c.nome AS conta_nome, c.ativa AS conta_ativa
        FROM movimentacoes m
        JOIN contas c ON c.id = m.conta_id
        WHERE m.pago = 0
          AND (m.competencia_ano * 100 + m.competencia_mes) < ?
        ORDER BY m.competencia_ano ASC, m.competencia_mes ASC, COALESCE(m.dia_vencimento, 31) ASC, m.descricao COLLATE NOCASE ASC
      `, [targetKey]);
    },

    getMovimentacoesNaoPagasDoMes(ano, mes) {
      return db.all(`
        SELECT m.*, c.nome AS conta_nome, c.ativa AS conta_ativa
        FROM movimentacoes m
        JOIN contas c ON c.id = m.conta_id
        WHERE m.pago = 0
          AND m.competencia_ano = ?
          AND m.competencia_mes = ?
        ORDER BY COALESCE(m.dia_vencimento, 31) ASC, m.descricao COLLATE NOCASE ASC
      `, [ano, mes]);
    },

    getMovimentacoesPagasDoMes(ano, mes) {
      return db.all(`
        SELECT m.*, c.nome AS conta_nome, c.ativa AS conta_ativa
        FROM movimentacoes m
        JOIN contas c ON c.id = m.conta_id
        WHERE m.pago = 1
          AND m.pagamento_ano = ?
          AND m.pagamento_mes = ?
        ORDER BY m.data_pagamento DESC, m.id DESC
      `, [ano, mes]);
    },

    // ==========================================
    // TRANSFERÊNCIAS
    // ==========================================
    getTransferenciasDoMes(ano, mes) {
      return db.all(`
        SELECT t.*, co.nome AS conta_origem_nome, cd.nome AS conta_destino_nome
        FROM transferencias t
        JOIN contas co ON co.id = t.conta_origem_id
        JOIN contas cd ON cd.id = t.conta_destino_id
        WHERE t.ano = ? AND t.mes = ?
        ORDER BY t.data DESC, t.id DESC
      `, [ano, mes]);
    },

    getTransferenciaById(id) {
      return db.get('SELECT * FROM transferencias WHERE id = ?', [id]);
    },

    insertTransferencia(data) {
      return db.run(`
        INSERT INTO transferencias (conta_origem_id, conta_destino_id, valor_centavos, data, ano, mes, observacao)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        data.conta_origem_id,
        data.conta_destino_id,
        data.valor_centavos,
        data.data,
        data.ano,
        data.mes,
        data.observacao || null
      ]);
    },

    updateTransferencia(id, data) {
      return db.run(`
        UPDATE transferencias
        SET conta_origem_id = ?, conta_destino_id = ?, valor_centavos = ?, data = ?, ano = ?, mes = ?, observacao = ?
        WHERE id = ?
      `, [
        data.conta_origem_id,
        data.conta_destino_id,
        data.valor_centavos,
        data.data,
        data.ano,
        data.mes,
        data.observacao || null,
        id
      ]);
    },

    deleteTransferencia(id) {
      return db.run('DELETE FROM transferencias WHERE id = ?', [id]);
    },

    // ==========================================
    // ESCALA — ALUNOS
    // ==========================================
    getAlunos({ apenasAtivos = false, busca = '' } = {}) {
      const clauses = [];
      const params = [];
      if (apenasAtivos) {
        clauses.push('a.ativo = 1');
      }
      if (busca && busca.trim()) {
        clauses.push('(a.nome LIKE ? OR COALESCE(a.telefone, \'\') LIKE ?)');
        const pattern = `%${busca.trim()}%`;
        params.push(pattern, pattern);
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      return db.all(`
        SELECT
          a.*,
          (SELECT COUNT(*) FROM aulas au WHERE au.aluno_id = a.id) AS total_aulas
        FROM alunos a
        ${where}
        ORDER BY a.ativo DESC, a.nome COLLATE NOCASE ASC
      `, params);
    },

    getAlunoById(id) {
      return db.get(`
        SELECT a.*, (SELECT COUNT(*) FROM aulas au WHERE au.aluno_id = a.id) AS total_aulas
        FROM alunos a
        WHERE a.id = ?
      `, [id]);
    },

    insertAluno({ nome, telefone, observacao }) {
      return db.run(
        'INSERT INTO alunos (nome, telefone, observacao, ativo) VALUES (?, ?, ?, 1)',
        [nome, telefone || null, observacao || null]
      );
    },

    updateAluno(id, { nome, telefone, observacao }) {
      return db.run(
        'UPDATE alunos SET nome = ?, telefone = ?, observacao = ? WHERE id = ?',
        [nome, telefone || null, observacao || null, id]
      );
    },

    setAlunoAtivo(id, ativo) {
      return db.run('UPDATE alunos SET ativo = ? WHERE id = ?', [ativo ? 1 : 0, id]);
    },

    deleteAluno(id) {
      return db.run('DELETE FROM alunos WHERE id = ?', [id]);
    },

    // ==========================================
    // ESCALA — AULAS E BLOQUEIOS
    // ==========================================
    getAulasNoPeriodo(startISO, endISO, { alunoId = null, tipo = null } = {}) {
      const clauses = ['au.data_inicial <= ?', 'au.data_final >= ?'];
      const params = [endISO, startISO];

      if (alunoId) {
        clauses.push('au.aluno_id = ?');
        params.push(Number(alunoId));
      }
      if (tipo && tipo !== 'todos') {
        clauses.push('au.tipo = ?');
        params.push(tipo);
      }

      return db.all(`
        SELECT au.*, al.nome AS aluno_nome
        FROM aulas au
        LEFT JOIN alunos al ON al.id = au.aluno_id
        WHERE ${clauses.join(' AND ')}
        ORDER BY au.data_inicial ASC, au.data_final ASC, au.id ASC
      `, params);
    },

    getAulasNaoPagas({ alunoId = null } = {}) {
      const clauses = ["au.tipo = 'disponivel'", "au.status <> 'Pago/Recebido'"];
      const params = [];
      if (alunoId) {
        clauses.push('au.aluno_id = ?');
        params.push(Number(alunoId));
      }
      return db.all(`
        SELECT au.*, al.nome AS aluno_nome
        FROM aulas au
        LEFT JOIN alunos al ON al.id = au.aluno_id
        WHERE ${clauses.join(' AND ')}
        ORDER BY au.data_inicial ASC, au.id ASC
      `, params);
    },

    getAulasRecebidasNoPeriodo(startISO, endISO) {
      return db.all(`
        SELECT au.valor_total_centavos
        FROM aulas au
        WHERE au.tipo = 'disponivel'
          AND au.status = 'Pago/Recebido'
          AND au.data_pagamento >= ?
          AND au.data_pagamento <= ?
      `, [startISO, endISO]);
    },

    getAulaById(id) {
      return db.get(`
        SELECT au.*, al.nome AS aluno_nome
        FROM aulas au
        LEFT JOIN alunos al ON al.id = au.aluno_id
        WHERE au.id = ?
      `, [id]);
    },

    insertAula(data) {
      return db.run(`
        INSERT INTO aulas (
          tipo, aluno_id, data_inicial, data_final, qtd_dias,
          valor_dia_centavos, valor_total_centavos, status, data_pagamento, observacao
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        data.tipo,
        data.aluno_id ?? null,
        data.data_inicial,
        data.data_final,
        data.qtd_dias,
        data.valor_dia_centavos,
        data.valor_total_centavos,
        data.status ?? null,
        data.data_pagamento ?? null,
        data.observacao || null
      ]);
    },

    updateAula(id, data) {
      return db.run(`
        UPDATE aulas
        SET tipo = ?, aluno_id = ?, data_inicial = ?, data_final = ?, qtd_dias = ?,
            valor_dia_centavos = ?, valor_total_centavos = ?, status = ?, data_pagamento = ?, observacao = ?
        WHERE id = ?
      `, [
        data.tipo,
        data.aluno_id ?? null,
        data.data_inicial,
        data.data_final,
        data.qtd_dias,
        data.valor_dia_centavos,
        data.valor_total_centavos,
        data.status ?? null,
        data.data_pagamento ?? null,
        data.observacao || null,
        id
      ]);
    },

    deleteAula(id) {
      return db.run('DELETE FROM aulas WHERE id = ?', [id]);
    }
  };
}

export const queries = createQueries(sqliteService);
