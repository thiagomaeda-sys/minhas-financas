import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './test-helpers.mjs';
import { createEscalaService, buildWeekLanes } from '../js/services/escala-service.js';
import { createContasService } from '../js/services/contas-service.js';

test('Escala: alunos, aulas, bloqueios, totalizadores e recebimento em mês distinto + isolamento financeiro', async () => {
  const { db, queries } = await createTestDb();
  const escala = createEscalaService(db, queries);
  const contas = createContasService(db, queries);

  const contaId = contas.criarConta({ nome: 'Nubank', saldo_inicial_centavos: 50000 });

  const mariaId = escala.criarAluno({ nome: 'Maria Silva', telefone: '11999990000' });
  const joaoId = escala.criarAluno({ nome: 'João Souza' });

  // Aula de 5 dias em Janeiro (R$ 1.000,00) com status Confirmado
  const aulaJanId = escala.criarAula({
    tipo: 'disponivel',
    aluno_id: mariaId,
    data_inicial: '2026-01-12',
    data_final: '2026-01-16',
    status: 'Confirmado'
  });

  // Indisponibilidade exige aluno vinculado
  assert.throws(
    () =>
      escala.criarAula({
        tipo: 'indisponivel',
        data_inicial: '2026-01-20',
        data_final: '2026-01-21',
        observacao: 'Viagem'
      }),
    /Selecione um aluno/
  );

  // Indisponibilidade vinculada ao aluno (valor 0, sem status, não afeta totalizadores)
  const indispId = escala.criarAula({
    tipo: 'indisponivel',
    aluno_id: mariaId,
    data_inicial: '2026-01-20',
    data_final: '2026-01-21',
    observacao: 'Viagem'
  });

  // Aparece no calendário filtrado pelo aluno e na tabela com o nome do aluno
  const calMaria = escala.getDadosCalendario(2026, 1, { alunoId: mariaId });
  assert.equal(calMaria.aulas.length, 2);
  const indispCal = calMaria.aulas.find((a) => a.id === indispId);
  assert.ok(indispCal);
  assert.equal(indispCal.aluno_id, mariaId);
  assert.equal(indispCal.aluno_nome, 'Maria Silva');
  assert.equal(indispCal.valor_total_centavos, 0);
  assert.equal(indispCal.status, null);

  // Não aparece ao filtrar por outro aluno
  const calJoao = escala.getDadosCalendario(2026, 1, { alunoId: joaoId });
  assert.equal(calJoao.aulas.length, 0);

  // Aparece na tabela com aluno_nome preenchido e fica fora de "Apenas não pagas"
  const tabJanIndisp = escala.getDadosTabela(2026, 1, { tipo: 'indisponivel' });
  assert.equal(tabJanIndisp.length, 1);
  assert.equal(tabJanIndisp[0].aluno_nome, 'Maria Silva');
  const tabNaoPagas = escala.getDadosTabela(2026, 1, { apenasNaoPagas: true });
  assert.equal(tabNaoPagas.length, 1);
  assert.equal(tabNaoPagas[0].id, aulaJanId);

  // Totalizadores de Janeiro antes do pagamento
  const totJanAntes = escala.getTotalizadoresMes(2026, 1);
  assert.equal(totJanAntes.realizadoNoMesCentavos, 100000);
  assert.equal(totJanAntes.recebidoNoMesCentavos, 0);
  assert.equal(totJanAntes.aReceberGeralCentavos, 100000);

  // Exigir data_pagamento quando status = Pago/Recebido
  assert.throws(
    () =>
      escala.editarAula(aulaJanId, {
        tipo: 'disponivel',
        aluno_id: mariaId,
        data_inicial: '2026-01-12',
        data_final: '2026-01-16',
        status: 'Pago/Recebido',
        data_pagamento: ''
      }),
    /Data de Recebimento/
  );

  // Marcar como Pago/Recebido com data_pagamento em Março
  escala.editarAula(aulaJanId, {
    tipo: 'disponivel',
    aluno_id: mariaId,
    data_inicial: '2026-01-12',
    data_final: '2026-01-16',
    status: 'Pago/Recebido',
    data_pagamento: '2026-03-05'
  });

  const totJanDepois = escala.getTotalizadoresMes(2026, 1);
  assert.equal(totJanDepois.realizadoNoMesCentavos, 100000);
  assert.equal(totJanDepois.recebidoNoMesCentavos, 0);
  assert.equal(totJanDepois.aReceberGeralCentavos, 0);

  const totMar = escala.getTotalizadoresMes(2026, 3);
  assert.equal(totMar.realizadoNoMesCentavos, 0);
  assert.equal(totMar.recebidoNoMesCentavos, 100000);
  assert.equal(totMar.aReceberGeralCentavos, 0);

  // Isolamento financeiro: saldo da conta bancária permanece 100% intocado
  const contasAtual = contas.listarContas({ apenasAtivas: true });
  assert.equal(contasAtual.find((c) => c.id === contaId).saldo_atual_centavos, 50000);

  // Inativação de aluno com aula vs exclusão de aluno sem aula
  assert.equal(escala.inativarOuExcluirAluno(mariaId).action, 'inactivated');
  assert.equal(escala.inativarOuExcluirAluno(joaoId).action, 'deleted');
});

test('Escala: aulas cruzando virada de mês (proporcional) e empilhamento sem sobreposição no calendário', async () => {
  const { db, queries } = await createTestDb();
  const escala = createEscalaService(db, queries);

  const a1 = escala.criarAluno({ nome: 'Aluno A' });
  const a2 = escala.criarAluno({ nome: 'Aluno B' });

  // 30/01 a 03/02 = 5 dias (2 em Jan = R$ 400, 3 em Fev = R$ 600)
  escala.criarAula({
    tipo: 'disponivel',
    aluno_id: a1,
    data_inicial: '2026-01-30',
    data_final: '2026-02-03',
    status: 'Agendado'
  });

  // Segunda aula sobreposta no mesmo período
  escala.criarAula({
    tipo: 'disponivel',
    aluno_id: a2,
    data_inicial: '2026-02-01',
    data_final: '2026-02-04',
    status: 'Confirmado'
  });

  // Aparece na tabela de ambos os meses
  assert.equal(escala.getDadosTabela(2026, 1).length, 1);
  assert.equal(escala.getDadosTabela(2026, 2).length, 2);

  // Toggle "Apenas não pagas" retorna ambas
  assert.equal(escala.getDadosTabela(2026, 12, { apenasNaoPagas: true }).length, 2);

  // Realizado proporcional
  assert.equal(escala.getTotalizadoresMes(2026, 1).realizadoNoMesCentavos, 40000);
  assert.equal(escala.getTotalizadoresMes(2026, 2).realizadoNoMesCentavos, 60000 + 80000);

  // Empilhamento em 2 faixas (lanes) na semana de 01/02 a 07/02
  const calFev = escala.getDadosCalendario(2026, 2);
  const firstWeek = calFev.weeks.find((w) => w.startISO === '2026-02-01');
  assert.ok(firstWeek);
  assert.equal(firstWeek.lanes.length, 2);
  const allBars = firstWeek.lanes.flat();
  const barA1 = allBars.find((b) => b.aula.aluno_id === a1);
  const barA2 = allBars.find((b) => b.aula.aluno_id === a2);
  assert.equal(barA1.continuesLeft, true);
  assert.equal(barA2.continuesLeft, false);

  // Teste direto do empilhamento para 2 barras não sobrepostas na mesma semana -> mesma lane
  const lanesSingle = buildWeekLanes(
    { startISO: '2026-02-01', endISO: '2026-02-07' },
    [
      { id: 1, data_inicial: '2026-02-01', data_final: '2026-02-02' },
      { id: 2, data_inicial: '2026-02-04', data_final: '2026-02-06' }
    ]
  );
  assert.equal(lanesSingle.length, 1);
  assert.equal(lanesSingle[0].length, 2);
});
