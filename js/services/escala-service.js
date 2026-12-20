import { sqliteService } from '../db/sqlite-service.js';
import { createQueries } from '../db/queries.js';
import {
  diffDaysInclusive,
  getCalendarWeeks,
  getMonthBounds,
  overlapDaysInMonth,
  parseISODateParts
} from '../utils/date-utils.js';

export const AULA_STATUS_LIST = [
  'Disponível',
  'Agendado',
  'Confirmado',
  'Pago/Recebido'
];

export function buildWeekLanes(week, aulas) {
  const overlapping = aulas
    .filter((au) => au.data_inicial <= week.endISO && au.data_final >= week.startISO)
    .map((au) => {
      const clippedStart = au.data_inicial < week.startISO ? week.startISO : au.data_inicial;
      const clippedEnd = au.data_final > week.endISO ? week.endISO : au.data_final;
      const startCol = diffDaysInclusive(week.startISO, clippedStart); // 1..7
      const endCol = diffDaysInclusive(week.startISO, clippedEnd);     // 1..7
      return {
        aula: au,
        startCol,
        endCol,
        span: endCol - startCol + 1,
        continuesLeft: au.data_inicial < week.startISO,
        continuesRight: au.data_final > week.endISO
      };
    })
    .sort((a, b) => a.startCol - b.startCol || b.span - a.span || a.aula.id - b.aula.id);

  const lanes = [];
  for (const bar of overlapping) {
    let placed = false;
    for (const lane of lanes) {
      const last = lane[lane.length - 1];
      if (bar.startCol > last.endCol) {
        lane.push(bar);
        placed = true;
        break;
      }
    }
    if (!placed) {
      lanes.push([bar]);
    }
  }
  return lanes;
}

export function createEscalaService(db = sqliteService, q = createQueries(db)) {
  function validateAndNormalizeAula(input) {
    const tipo = input.tipo === 'indisponivel' ? 'indisponivel' : 'disponivel';
    const data_inicial = String(input.data_inicial || '').trim();
    const data_final = String(input.data_final || '').trim();

    if (!parseISODateParts(data_inicial) || !parseISODateParts(data_final)) {
      throw new Error('Informe datas inicial e final válidas.');
    }
    if (data_final < data_inicial) {
      throw new Error('A data final não pode ser anterior à data inicial.');
    }

    const intervaloDias = diffDaysInclusive(data_inicial, data_final);
    const observacao = String(input.observacao || '').trim() || null;

    const alunoId = Number(input.aluno_id);
    if (!alunoId) {
      throw new Error(
        tipo === 'indisponivel'
          ? 'Selecione um aluno para registrar a indisponibilidade.'
          : 'Selecione um aluno para a aula.'
      );
    }

    if (tipo === 'indisponivel') {
      return {
        tipo: 'indisponivel',
        aluno_id: alunoId,
        data_inicial,
        data_final,
        qtd_dias: intervaloDias,
        valor_dia_centavos: 0,
        valor_total_centavos: 0,
        status: null,
        data_pagamento: null,
        observacao
      };
    }

    const qtdDias =
      input.qtd_dias !== undefined && input.qtd_dias !== '' && input.qtd_dias !== null
        ? Number(input.qtd_dias)
        : intervaloDias;

    if (!Number.isInteger(qtdDias) || qtdDias < 1) {
      throw new Error('Quantidade de dias deve ser um número inteiro maior que zero.');
    }

    const defaultValorDia = Number(q.getConfig('valor_padrao_aula_centavos') || '20000');
    const valorDia =
      input.valor_dia_centavos !== undefined && input.valor_dia_centavos !== null
        ? Number(input.valor_dia_centavos)
        : defaultValorDia;

    if (!Number.isInteger(valorDia) || valorDia < 0) {
      throw new Error('Valor por dia inválido.');
    }

    const status = String(input.status || 'Disponível');
    if (!AULA_STATUS_LIST.includes(status)) {
      throw new Error('Status da aula inválido.');
    }

    let data_pagamento = null;
    if (status === 'Pago/Recebido') {
      data_pagamento = String(input.data_pagamento || '').trim();
      if (!parseISODateParts(data_pagamento)) {
        throw new Error('Informe a Data de Recebimento quando o status for Pago/Recebido.');
      }
    }

    return {
      tipo: 'disponivel',
      aluno_id: alunoId,
      data_inicial,
      data_final,
      qtd_dias: qtdDias,
      valor_dia_centavos: valorDia,
      valor_total_centavos: qtdDias * valorDia,
      status,
      data_pagamento,
      observacao
    };
  }

  return {
    getValorPadraoAulaCentavos() {
      return Number(q.getConfig('valor_padrao_aula_centavos') || '20000');
    },

    // ==========================================
    // ALUNOS
    // ==========================================
    listarAlunos({ apenasAtivos = false, busca = '' } = {}) {
      return q.getAlunos({ apenasAtivos, busca });
    },

    criarAluno({ nome, telefone = '', observacao = '' }) {
      const trimmed = String(nome || '').trim();
      if (!trimmed) throw new Error('Informe o nome do aluno.');
      try {
        const res = q.insertAluno({
          nome: trimmed,
          telefone: String(telefone || '').trim(),
          observacao: String(observacao || '').trim()
        });
        return res.lastInsertRowid;
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) {
          throw new Error('Já existe um aluno cadastrado com este nome.');
        }
        throw err;
      }
    },

    editarAluno(id, { nome, telefone = '', observacao = '' }) {
      const trimmed = String(nome || '').trim();
      if (!trimmed) throw new Error('Informe o nome do aluno.');
      try {
        q.updateAluno(Number(id), {
          nome: trimmed,
          telefone: String(telefone || '').trim(),
          observacao: String(observacao || '').trim()
        });
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) {
          throw new Error('Já existe um aluno cadastrado com este nome.');
        }
        throw err;
      }
    },

    inativarOuExcluirAluno(id) {
      const aluno = q.getAlunoById(Number(id));
      if (!aluno) throw new Error('Aluno não encontrado.');
      if (aluno.total_aulas > 0) {
        q.setAlunoAtivo(aluno.id, false);
        return { action: 'inactivated' };
      }
      q.deleteAluno(aluno.id);
      return { action: 'deleted' };
    },

    reativarAluno(id) {
      q.setAlunoAtivo(Number(id), true);
    },

    // ==========================================
    // AULAS E BLOQUEIOS
    // ==========================================
    criarAula(input) {
      const normalized = validateAndNormalizeAula(input);
      const res = q.insertAula(normalized);
      return res.lastInsertRowid;
    },

    editarAula(id, input) {
      const normalized = validateAndNormalizeAula(input);
      q.updateAula(Number(id), normalized);
    },

    excluirAula(id) {
      q.deleteAula(Number(id));
    },

    // ==========================================
    // TOTALIZADORES E CONSULTAS DE VISUALIZAÇÃO
    // ==========================================
    getTotalizadoresMes(ano, mes) {
      const { startISO, endISO } = getMonthBounds(ano, mes);

      // 1. Realizado no mês (proporcional aos dias dentro do mês quando cruza virada)
      const aulasNoMes = q.getAulasNoPeriodo(startISO, endISO, { tipo: 'disponivel' });
      let realizadoNoMesCentavos = 0;
      for (const au of aulasNoMes) {
        const totalIntervalo = diffDaysInclusive(au.data_inicial, au.data_final);
        const diasNoMes = overlapDaysInMonth(au.data_inicial, au.data_final, ano, mes);
        if (totalIntervalo <= 0 || diasNoMes <= 0) continue;
        if (diasNoMes === totalIntervalo) {
          realizadoNoMesCentavos += au.valor_total_centavos;
        } else {
          realizadoNoMesCentavos += Math.round((au.valor_total_centavos * diasNoMes) / totalIntervalo);
        }
      }

      // 2. Recebido no mês (por data_pagamento dentro do mês selecionado)
      const recebidas = q.getAulasRecebidasNoPeriodo(startISO, endISO);
      const recebidoNoMesCentavos = recebidas.reduce((acc, r) => acc + r.valor_total_centavos, 0);

      // 3. A Receber (Geral — todas as aulas disponíveis de qualquer mês ainda não pagas)
      const naoPagas = q.getAulasNaoPagas();
      const aReceberGeralCentavos = naoPagas.reduce((acc, r) => acc + r.valor_total_centavos, 0);

      return {
        realizadoNoMesCentavos,
        recebidoNoMesCentavos,
        aReceberGeralCentavos
      };
    },

    getDadosCalendario(ano, mes, { alunoId = null } = {}) {
      const weeks = getCalendarWeeks(ano, mes);
      const gridStart = weeks[0].startISO;
      const gridEnd = weeks[weeks.length - 1].endISO;

      // Se houver filtro de aluno, exibe apenas os registros (disponíveis e indisponíveis) desse aluno;
      // se "Todos os alunos", exibe os registros de todos os alunos.
      const aulas = q.getAulasNoPeriodo(gridStart, gridEnd, {
        alunoId: alunoId || null
      });

      const weeksWithLanes = weeks.map((week) => ({
        ...week,
        lanes: buildWeekLanes(week, aulas)
      }));

      return {
        weeks: weeksWithLanes,
        aulas
      };
    },

    getDadosTabela(ano, mes, { tipo = 'todos', apenasNaoPagas = false } = {}) {
      if (apenasNaoPagas) {
        return q.getAulasNaoPagas();
      }
      const { startISO, endISO } = getMonthBounds(ano, mes);
      return q.getAulasNoPeriodo(startISO, endISO, { tipo });
    }
  };
}

export const escalaService = createEscalaService(sqliteService);
