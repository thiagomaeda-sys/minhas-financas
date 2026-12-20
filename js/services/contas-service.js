import { sqliteService } from '../db/sqlite-service.js';
import { createQueries } from '../db/queries.js';
import {
  getCurrentYearMonth,
  getTodayISO,
  listMonthsBetween,
  monthKey,
  parseISODateParts
} from '../utils/date-utils.js';

function assertValidValorPositivo(valorCentavos, fieldName = 'Valor') {
  if (!Number.isInteger(valorCentavos) || valorCentavos <= 0) {
    throw new Error(`${fieldName} deve ser maior que zero.`);
  }
}

export function createContasService(db = sqliteService, q = createQueries(db)) {
  return {
    // ==========================================
    // CONTAS BANCÁRIAS
    // ==========================================
    listarContas({ apenasAtivas = false } = {}) {
      return q.getContas({ apenasAtivas });
    },

    criarConta({ nome, saldo_inicial_centavos = 0 }) {
      const trimmed = String(nome || '').trim();
      if (!trimmed) throw new Error('Informe o nome da conta.');
      if (!Number.isInteger(saldo_inicial_centavos)) {
        throw new Error('Saldo inicial inválido.');
      }
      try {
        const res = q.insertConta({
          nome: trimmed,
          saldo_inicial_centavos
        });
        return res.lastInsertRowid;
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) {
          throw new Error('Já existe uma conta cadastrada com este nome.');
        }
        throw err;
      }
    },

    editarConta(id, { nome, saldo_inicial_centavos }) {
      const trimmed = String(nome || '').trim();
      if (!trimmed) throw new Error('Informe o nome da conta.');
      if (!Number.isInteger(saldo_inicial_centavos)) {
        throw new Error('Saldo inicial inválido.');
      }
      try {
        q.updateConta(Number(id), {
          nome: trimmed,
          saldo_inicial_centavos
        });
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) {
          throw new Error('Já existe uma conta cadastrada com este nome.');
        }
        throw err;
      }
    },

    arquivarOuExcluirConta(id) {
      const contas = q.getContas({ apenasAtivas: false });
      const conta = contas.find((c) => c.id === Number(id));
      if (!conta) throw new Error('Conta não encontrada.');

      if (conta.total_vinculos > 0) {
        q.setContaAtiva(conta.id, false);
        return { action: 'archived' };
      }
      q.deleteConta(conta.id);
      return { action: 'deleted' };
    },

    reativarConta(id) {
      q.setContaAtiva(Number(id), true);
    },

    // ==========================================
    // MATERIALIZAÇÃO DE FIXAS
    // ==========================================
    materializeFixedMovements(targetAno, targetMes) {
      const fixas = q.getMovimentacoesFixasAtivas();
      if (fixas.length === 0) return 0;

      const targetKey = monthKey(targetAno, targetMes);
      let insertedCount = 0;

      db.transaction(() => {
        for (const fixa of fixas) {
          const inicioKey = monthKey(fixa.inicio_ano, fixa.inicio_mes);
          if (inicioKey > targetKey) continue;

          let endAno = targetAno;
          let endMes = targetMes;
          if (fixa.fim_ano && fixa.fim_mes) {
            const fimKey = monthKey(fixa.fim_ano, fixa.fim_mes);
            if (fimKey < targetKey) {
              endAno = fixa.fim_ano;
              endMes = fixa.fim_mes;
            }
          }

          const months = listMonthsBetween(fixa.inicio_ano, fixa.inicio_mes, endAno, endMes);
          for (const m of months) {
            if (q.isFixaIgnorada(fixa.id, m.ano, m.mes)) continue;
            const res = q.insertMovimentacao(
              {
                fixa_id: fixa.id,
                descricao: fixa.descricao,
                tipo: fixa.tipo,
                valor_centavos: fixa.valor_centavos,
                estimado: fixa.estimado,
                pago: 0,
                conta_id: fixa.conta_id,
                dia_vencimento: fixa.dia_vencimento,
                competencia_ano: m.ano,
                competencia_mes: m.mes
              },
              { orIgnore: true, skipPersist: true }
            );
            insertedCount += res.changes;
          }
        }
      });

      return insertedCount;
    },

    // ==========================================
    // MOVIMENTAÇÕES MENSAIS E FIXAS
    // ==========================================
    criarMovimentacao({
      descricao,
      tipo,
      valor_centavos,
      conta_id,
      dia_vencimento = null,
      estimado = true,
      fixo = false,
      fim_ano = null,
      fim_mes = null,
      competencia_ano,
      competencia_mes
    }) {
      const desc = String(descricao || '').trim();
      if (!desc) throw new Error('Informe a descrição da movimentação.');
      if (tipo !== 'entrada' && tipo !== 'saida') {
        throw new Error('Tipo de movimentação inválido.');
      }
      assertValidValorPositivo(valor_centavos);
      const contaIdNum = Number(conta_id);
      if (!contaIdNum) throw new Error('Selecione uma conta bancária.');

      const diaVenc =
        dia_vencimento === null || dia_vencimento === '' || dia_vencimento === undefined
          ? null
          : Number(dia_vencimento);

      if (diaVenc !== null && (!Number.isInteger(diaVenc) || diaVenc < 1 || diaVenc > 31)) {
        throw new Error('Dia de vencimento deve estar entre 1 e 31.');
      }

      if (fixo) {
        if (diaVenc === null) {
          throw new Error('Para movimentações fixas, o dia de vencimento é obrigatório.');
        }
        if (fim_ano && fim_mes) {
          if (monthKey(fim_ano, fim_mes) < monthKey(competencia_ano, competencia_mes)) {
            throw new Error('A data final da recorrência não pode ser anterior ao mês inicial.');
          }
        }

        return db.transaction(() => {
          const fixaRes = q.insertMovimentacaoFixa({
            descricao: desc,
            tipo,
            valor_centavos,
            conta_id: contaIdNum,
            dia_vencimento: diaVenc,
            estimado: Boolean(estimado),
            inicio_ano: competencia_ano,
            inicio_mes: competencia_mes,
            fim_ano: fim_ano || null,
            fim_mes: fim_mes || null
          });

          const movRes = q.insertMovimentacao(
            {
              fixa_id: fixaRes.lastInsertRowid,
              descricao: desc,
              tipo,
              valor_centavos,
              estimado: Boolean(estimado),
              pago: 0,
              conta_id: contaIdNum,
              dia_vencimento: diaVenc,
              competencia_ano,
              competencia_mes
            },
            { orIgnore: true, skipPersist: true }
          );

          return {
            fixaId: fixaRes.lastInsertRowid,
            movimentacaoId: movRes.lastInsertRowid
          };
        });
      }

      const movRes = q.insertMovimentacao({
        fixa_id: null,
        descricao: desc,
        tipo,
        valor_centavos,
        estimado: Boolean(estimado),
        pago: 0,
        conta_id: contaIdNum,
        dia_vencimento: diaVenc,
        competencia_ano,
        competencia_mes
      });
      return { fixaId: null, movimentacaoId: movRes.lastInsertRowid };
    },

    editarMovimentacao(id, { descricao, tipo, valor_centavos, conta_id, dia_vencimento = null, estimado = false }) {
      const desc = String(descricao || '').trim();
      if (!desc) throw new Error('Informe a descrição.');
      if (tipo !== 'entrada' && tipo !== 'saida') throw new Error('Tipo inválido.');
      assertValidValorPositivo(valor_centavos);
      const contaIdNum = Number(conta_id);
      if (!contaIdNum) throw new Error('Selecione uma conta.');

      const diaVenc =
        dia_vencimento === null || dia_vencimento === '' || dia_vencimento === undefined
          ? null
          : Number(dia_vencimento);
      if (diaVenc !== null && (!Number.isInteger(diaVenc) || diaVenc < 1 || diaVenc > 31)) {
        throw new Error('Dia de vencimento deve estar entre 1 e 31.');
      }

      q.updateMovimentacao(Number(id), {
        descricao: desc,
        tipo,
        valor_centavos,
        estimado: Boolean(estimado),
        conta_id: contaIdNum,
        dia_vencimento: diaVenc
      });
    },

    alterarContaMovimentacao(id, contaId) {
      q.updateMovimentacaoConta(Number(id), Number(contaId));
    },

    confirmarPagamento(id, { valor_centavos, data_pagamento = getTodayISO() }) {
      const mov = q.getMovimentacaoById(Number(id));
      if (!mov) throw new Error('Movimentação não encontrada.');

      const finalValor = valor_centavos !== undefined ? valor_centavos : mov.valor_centavos;
      assertValidValorPositivo(finalValor);

      const parts = parseISODateParts(data_pagamento);
      if (!parts) throw new Error('Data de pagamento inválida.');

      q.marcarMovimentacaoPaga(mov.id, {
        valor_centavos: finalValor,
        data_pagamento,
        pagamento_ano: parts.ano,
        pagamento_mes: parts.mes
      });
    },

    desmarcarPagamento(id) {
      q.desmarcarMovimentacaoPaga(Number(id));
    },

    excluirMovimentacao(id) {
      const mov = q.getMovimentacaoById(Number(id));
      if (!mov) return;

      db.transaction(() => {
        if (mov.fixa_id) {
          q.registrarFixaIgnorada(mov.fixa_id, mov.competencia_ano, mov.competencia_mes);
        }
        q.deleteMovimentacao(mov.id);
      });
    },

    // ==========================================
    // GESTÃO DE FIXAS (TELA PERFIL)
    // ==========================================
    listarMovimentacoesFixas() {
      return q.getMovimentacoesFixasAtivas();
    },

    editarMovimentacaoFixa(
      fixaId,
      {
        descricao,
        tipo,
        valor_centavos,
        conta_id,
        dia_vencimento,
        estimado,
        fim_ano = null,
        fim_mes = null,
        aplicarNaoPagas = true,
        referenciaAno = getCurrentYearMonth().ano,
        referenciaMes = getCurrentYearMonth().mes
      }
    ) {
      const fixa = q.getMovimentacaoFixaById(Number(fixaId));
      if (!fixa) throw new Error('Movimentação fixa não encontrada.');

      const desc = String(descricao || '').trim();
      if (!desc) throw new Error('Informe a descrição.');
      if (tipo !== 'entrada' && tipo !== 'saida') throw new Error('Tipo inválido.');
      assertValidValorPositivo(valor_centavos);
      const diaVenc = Number(dia_vencimento);
      if (!Number.isInteger(diaVenc) || diaVenc < 1 || diaVenc > 31) {
        throw new Error('Dia de vencimento deve estar entre 1 e 31.');
      }
      if (fim_ano && fim_mes) {
        if (monthKey(fim_ano, fim_mes) < monthKey(fixa.inicio_ano, fixa.inicio_mes)) {
          throw new Error('A data final não pode ser anterior ao início da recorrência.');
        }
      }

      const payload = {
        descricao: desc,
        tipo,
        valor_centavos,
        conta_id: Number(conta_id),
        dia_vencimento: diaVenc,
        estimado: Boolean(estimado),
        fim_ano: fim_ano || null,
        fim_mes: fim_mes || null
      };

      db.transaction(() => {
        q.updateMovimentacaoFixa(fixa.id, payload);
        if (aplicarNaoPagas) {
          q.updateOcorrenciasNaoPagasDaFixa(fixa.id, payload, referenciaAno, referenciaMes);
        }
        if (payload.fim_ano && payload.fim_mes) {
          q.deleteOcorrenciasNaoPagasAposFim(fixa.id, payload.fim_ano, payload.fim_mes);
        }
      });
    },

    excluirMovimentacaoFixa(
      fixaId,
      referenciaAno = getCurrentYearMonth().ano,
      referenciaMes = getCurrentYearMonth().mes
    ) {
      db.transaction(() => {
        q.desativarMovimentacaoFixa(Number(fixaId));
        q.deleteOcorrenciasFuturasNaoPagasDaFixa(Number(fixaId), referenciaAno, referenciaMes);
      });
    },

    // ==========================================
    // TRANSFERÊNCIAS
    // ==========================================
    criarTransferencia({ conta_origem_id, conta_destino_id, valor_centavos, data = getTodayISO(), observacao = '' }) {
      const origem = Number(conta_origem_id);
      const destino = Number(conta_destino_id);
      if (!origem || !destino) throw new Error('Selecione as contas de origem e destino.');
      if (origem === destino) {
        throw new Error('A conta de origem e a conta de destino não podem ser iguais.');
      }
      assertValidValorPositivo(valor_centavos);
      const parts = parseISODateParts(data);
      if (!parts) throw new Error('Data da transferência inválida.');

      const res = q.insertTransferencia({
        conta_origem_id: origem,
        conta_destino_id: destino,
        valor_centavos,
        data,
        ano: parts.ano,
        mes: parts.mes,
        observacao: String(observacao || '').trim() || null
      });
      return res.lastInsertRowid;
    },

    editarTransferencia(id, { conta_origem_id, conta_destino_id, valor_centavos, data, observacao = '' }) {
      const origem = Number(conta_origem_id);
      const destino = Number(conta_destino_id);
      if (!origem || !destino) throw new Error('Selecione as contas de origem e destino.');
      if (origem === destino) {
        throw new Error('A conta de origem e a conta de destino não podem ser iguais.');
      }
      assertValidValorPositivo(valor_centavos);
      const parts = parseISODateParts(data);
      if (!parts) throw new Error('Data da transferência inválida.');

      q.updateTransferencia(Number(id), {
        conta_origem_id: origem,
        conta_destino_id: destino,
        valor_centavos,
        data,
        ano: parts.ano,
        mes: parts.mes,
        observacao: String(observacao || '').trim() || null
      });
    },

    excluirTransferencia(id) {
      q.deleteTransferencia(Number(id));
    },

    // ==========================================
    // VISÃO CONSOLIDADA DA TELA CONTAS
    // ==========================================
    getDadosTelaContas(ano, mes) {
      this.materializeFixedMovements(ano, mes);

      const todasContas = q.getContas({ apenasAtivas: false });
      const contasAtivas = todasContas.filter((c) => c.ativa === 1);
      const pendentesRows = q.getPendentesLiquidosPorContaAte(ano, mes);
      const pendentesMap = new Map(
        pendentesRows.map((row) => [row.conta_id, row.pendente_liquido_centavos])
      );

      const contasComEstimado = contasAtivas.map((c) => {
        const pendente = pendentesMap.get(c.id) || 0;
        return {
          ...c,
          pendente_liquido_centavos: pendente,
          valor_estimado_centavos: c.saldo_atual_centavos + pendente
        };
      });

      const emAberto = q.getEmAbertoAntesDe(ano, mes);
      const emAbertoTotalCentavos = emAberto.reduce(
        (acc, item) => acc + (item.tipo === 'entrada' ? item.valor_centavos : -item.valor_centavos),
        0
      );

      const naoPagos = q.getMovimentacoesNaoPagasDoMes(ano, mes);
      const pagos = q.getMovimentacoesPagasDoMes(ano, mes);
      const transferencias = q.getTransferenciasDoMes(ano, mes);

      let entradasRealizado = 0;
      let saidasRealizado = 0;
      for (const m of pagos) {
        if (m.tipo === 'entrada') entradasRealizado += m.valor_centavos;
        else saidasRealizado += m.valor_centavos;
      }

      let entradasPendentes = 0;
      let saidasPendentes = 0;
      for (const m of naoPagos) {
        if (m.tipo === 'entrada') entradasPendentes += m.valor_centavos;
        else saidasPendentes += m.valor_centavos;
      }

      const entradasEstimado = entradasRealizado + entradasPendentes;
      const saidasEstimado = saidasRealizado + saidasPendentes;

      return {
        contas: contasComEstimado,
        todasContas,
        emAberto,
        emAbertoTotalCentavos,
        naoPagos,
        pagos,
        transferencias,
        resumoMensal: {
          entradasRealizado,
          saidasRealizado,
          balancoRealizado: entradasRealizado - saidasRealizado,
          entradasEstimado,
          saidasEstimado,
          balancoEstimado: entradasEstimado - saidasEstimado
        }
      };
    }
  };
}

export const contasService = createContasService(sqliteService);
