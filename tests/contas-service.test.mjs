import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './test-helpers.mjs';
import { createContasService } from '../js/services/contas-service.js';

test('Contas: criar, editar, arquivar com vínculos e excluir sem vínculos', async () => {
  const { db, queries } = await createTestDb();
  const service = createContasService(db, queries);

  const idNubank = service.criarConta({ nome: 'Nubank', saldo_inicial_centavos: 100000 });
  const idVazia = service.criarConta({ nome: 'Carteira', saldo_inicial_centavos: 0 });

  assert.throws(
    () => service.criarConta({ nome: 'Nubank', saldo_inicial_centavos: 0 }),
    /Já existe uma conta/
  );

  // Conta vazia é excluída definitivamente
  const resDel = service.arquivarOuExcluirConta(idVazia);
  assert.equal(resDel.action, 'deleted');

  // Conta com movimentação é arquivada
  service.criarMovimentacao({
    descricao: 'Internet',
    tipo: 'saida',
    valor_centavos: 12000,
    conta_id: idNubank,
    competencia_ano: 2026,
    competencia_mes: 1
  });
  const resArch = service.arquivarOuExcluirConta(idNubank);
  assert.equal(resArch.action, 'archived');

  const ativas = service.listarContas({ apenasAtivas: true });
  assert.equal(ativas.length, 0);

  service.reativarConta(idNubank);
  assert.equal(service.listarContas({ apenasAtivas: true }).length, 1);
});

test('Fluxo completo: fixa estimada em Jan -> Em Aberto em Fev -> baixa ajustada em Fev -> Saldo Atual e Estimado', async () => {
  const { db, queries } = await createTestDb();
  const service = createContasService(db, queries);

  const idNubank = service.criarConta({ nome: 'Nubank', saldo_inicial_centavos: 100000 }); // R$ 1.000
  const idItau = service.criarConta({ nome: 'Itaú', saldo_inicial_centavos: 50000 });      // R$ 500

  // Criar saída fixa estimada em Janeiro/2026 (R$ 250,00)
  service.criarMovimentacao({
    descricao: 'Conta de Luz',
    tipo: 'saida',
    valor_centavos: 25000,
    conta_id: idNubank,
    dia_vencimento: 10,
    estimado: true,
    fixo: true,
    competencia_ano: 2026,
    competencia_mes: 1
  });

  // Navegar para Fevereiro/2026 -> deve materializar Fev e listar Jan em "Em Aberto"
  const fev = service.getDadosTelaContas(2026, 2);
  assert.equal(fev.emAberto.length, 1);
  assert.equal(fev.emAberto[0].competencia_mes, 1);
  assert.equal(fev.emAbertoTotalCentavos, -25000);
  assert.equal(fev.naoPagos.length, 1);
  assert.equal(fev.naoPagos[0].competencia_mes, 2);

  // Saldo Atual Nubank continua R$ 1.000; Valor Estimado = 1000 - 250 (Jan) - 250 (Fev) = R$ 500
  const nubankFev = fev.contas.find((c) => c.id === idNubank);
  assert.equal(nubankFev.saldo_atual_centavos, 100000);
  assert.equal(nubankFev.valor_estimado_centavos, 50000);

  // Dar baixa no item de Janeiro em 05/02/2026 ajustando valor real para R$ 280,00
  const movJanId = fev.emAberto[0].id;
  service.confirmarPagamento(movJanId, {
    valor_centavos: 28000,
    data_pagamento: '2026-02-05'
  });

  const fevAposBaixa = service.getDadosTelaContas(2026, 2);
  assert.equal(fevAposBaixa.emAberto.length, 0);
  assert.equal(fevAposBaixa.pagos.length, 1);
  assert.equal(fevAposBaixa.pagos[0].id, movJanId);
  assert.equal(fevAposBaixa.pagos[0].estimado, 0);
  assert.equal(fevAposBaixa.pagos[0].valor_centavos, 28000);

  // Saldo Atual Nubank = 1000 - 280 = R$ 720; Estimado = 720 - 250 (Fev pendente) = R$ 470
  const nubankApos = fevAposBaixa.contas.find((c) => c.id === idNubank);
  assert.equal(nubankApos.saldo_atual_centavos, 72000);
  assert.equal(nubankApos.valor_estimado_centavos, 47000);

  // Transferência de R$ 200,00 do Nubank para o Itaú -> efetivação imediata
  service.criarTransferencia({
    conta_origem_id: idNubank,
    conta_destino_id: idItau,
    valor_centavos: 20000,
    data: '2026-02-10',
    observacao: 'Reserva'
  });

  const fevFinal = service.getDadosTelaContas(2026, 2);
  assert.equal(fevFinal.transferencias.length, 1);
  assert.equal(fevFinal.contas.find((c) => c.id === idNubank).saldo_atual_centavos, 52000);
  assert.equal(fevFinal.contas.find((c) => c.id === idItau).saldo_atual_centavos, 70000);

  // Desmarcar pagamento retorna o lançamento para Janeiro (Em Aberto em Fev)
  service.desmarcarPagamento(movJanId);
  const fevDesmarcado = service.getDadosTelaContas(2026, 2);
  assert.equal(fevDesmarcado.pagos.length, 0);
  assert.equal(fevDesmarcado.emAberto.length, 1);
});

test('Movimentações fixas: excluir ocorrência única não ressuscita, e excluir/editar fixa preserva histórico pago', async () => {
  const { db, queries } = await createTestDb();
  const service = createContasService(db, queries);

  const contaId = service.criarConta({ nome: 'Banco A', saldo_inicial_centavos: 0 });
  const { fixaId, movimentacaoId: janId } = service.criarMovimentacao({
    descricao: 'Academia',
    tipo: 'saida',
    valor_centavos: 10000,
    conta_id: contaId,
    dia_vencimento: 5,
    estimado: false,
    fixo: true,
    competencia_ano: 2026,
    competencia_mes: 1
  });

  // Paga janeiro
  service.confirmarPagamento(janId, { valor_centavos: 10000, data_pagamento: '2026-01-05' });

  // Pula direto para Março -> deve materializar Fev e Mar
  const mar = service.getDadosTelaContas(2026, 3);
  assert.equal(mar.emAberto.length, 1); // Fev
  assert.equal(mar.naoPagos.length, 1); // Mar

  // Exclui apenas a ocorrência de Março e recarrega Março -> NÃO deve ressuscitar
  service.excluirMovimentacao(mar.naoPagos[0].id);
  const marReload = service.getDadosTelaContas(2026, 3);
  assert.equal(marReload.naoPagos.length, 0);

  // Editar fixa atualiza Fev (não pago) mas preserva Jan (pago)
  service.editarMovimentacaoFixa(fixaId, {
    descricao: 'Academia Premium',
    tipo: 'saida',
    valor_centavos: 15000,
    conta_id: contaId,
    dia_vencimento: 8,
    estimado: false,
    aplicarNaoPagas: true,
    referenciaAno: 2026,
    referenciaMes: 1
  });

  const janCheck = service.getDadosTelaContas(2026, 1);
  assert.equal(janCheck.pagos[0].descricao, 'Academia');
  assert.equal(janCheck.pagos[0].valor_centavos, 10000);

  const fevCheck = service.getDadosTelaContas(2026, 2);
  assert.equal(fevCheck.naoPagos[0].descricao, 'Academia Premium');
  assert.equal(fevCheck.naoPagos[0].valor_centavos, 15000);

  // Excluir fixa a partir de Fev remove Fev (não pago) e mantém Jan (pago)
  service.excluirMovimentacaoFixa(fixaId, 2026, 2);
  assert.equal(service.listarMovimentacoesFixas().length, 0);
  assert.equal(service.getDadosTelaContas(2026, 2).naoPagos.length, 0);
  assert.equal(service.getDadosTelaContas(2026, 1).pagos.length, 1);
});
