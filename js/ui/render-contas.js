import { contasService } from '../services/contas-service.js';
import { addMonths, getTodayISO } from '../utils/date-utils.js';
import {
  escapeHtml,
  formatCentsForInput,
  formatCurrency,
  formatDateBR,
  formatDateShortBR,
  formatMonthYear,
  formatMonthYearShort,
  parseCurrencyToCents,
  parseMonthYearInput
} from '../utils/formatters.js';
import { closeModal, confirmDialog, openModal, showToast } from './components.js';
import { openContaModal } from './render-perfil.js';

function renderAccountOptions(todasContas, selectedContaId) {
  const list = todasContas.filter((c) => c.ativa === 1 || c.id === selectedContaId);
  return list
    .map(
      (c) => `<option value="${c.id}" ${c.id === selectedContaId ? 'selected' : ''}>
        ${escapeHtml(c.nome)}${c.ativa ? '' : ' (Arquivada)'}
      </option>`
    )
    .join('');
}

function renderMovimentacaoCard(item, todasContas, { isEmAberto = false } = {}) {
  const isPaid = item.pago === 1;
  const isEntrada = item.tipo === 'entrada';
  const sign = isEntrada ? '+' : '-';
  const amountClass = isEntrada ? 'text-income' : 'text-expense';

  const cardClasses = [
    'mov-card',
    isEntrada ? 'mov-card--entrada' : 'mov-card--saida',
    isPaid ? 'mov-card--paid' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const metaParts = [];
  if (item.dia_vencimento) {
    metaParts.push(`Venc. dia ${String(item.dia_vencimento).padStart(2, '0')}`);
  }
  if (isPaid && item.data_pagamento) {
    metaParts.push(`Pago em ${formatDateShortBR(item.data_pagamento)}`);
  }

  return `
    <article class="${cardClasses}" data-mov-id="${item.id}" data-em-aberto="${isEmAberto ? '1' : '0'}">
      <div class="mov-card__top">
        <div class="mov-card__title-block">
          <h3 class="mov-card__title">${escapeHtml(item.descricao)}</h3>
          <div class="mov-card__badges">
            <span class="badge ${isEntrada ? 'badge--income' : 'badge--expense'}">
              ${isEntrada ? 'Entrada' : 'Saída'}
            </span>
            ${item.estimado ? '<span class="badge badge--warning">*Estimado</span>' : ''}
            ${item.fixa_id ? '<span class="badge badge--primary">Fixo</span>' : ''}
            ${
              isEmAberto
                ? `<span class="badge badge--expense">${escapeHtml(
                    formatMonthYearShort(item.competencia_ano, item.competencia_mes)
                  )}</span>`
                : ''
            }
          </div>
        </div>
        <button
          type="button"
          class="pago-toggle ${isPaid ? 'is-paid' : ''}"
          data-action="toggle-pago"
          data-id="${item.id}"
          data-em-aberto="${isEmAberto ? '1' : '0'}"
          aria-pressed="${isPaid ? 'true' : 'false'}"
        >
          Pago: ${isPaid ? 'S' : 'N'}
        </button>
      </div>

      <div class="mov-card__middle">
        <div class="mov-card__amount-wrap">
          <span class="mov-card__amount ${amountClass}">${sign} ${formatCurrency(item.valor_centavos)}</span>
          ${metaParts.length ? `<span class="mov-card__meta">${escapeHtml(metaParts.join(' · '))}</span>` : ''}
        </div>
      </div>

      <div class="mov-card__bottom">
        <label class="sr-only" for="conta-select-${item.id}">Conta da movimentação</label>
        <select
          id="conta-select-${item.id}"
          class="mov-card__account-select"
          data-action="change-mov-conta"
          data-id="${item.id}"
        >
          ${renderAccountOptions(todasContas, item.conta_id)}
        </select>
        <div class="mov-card__actions">
          <button type="button" class="action-chip" data-action="edit-mov" data-id="${item.id}" aria-label="Editar movimentação">Ed</button>
          <button type="button" class="action-chip action-chip--danger" data-action="delete-mov" data-id="${item.id}" aria-label="Excluir movimentação">Ex</button>
        </div>
      </div>
    </article>
  `;
}

function renderTransferenciaCard(t) {
  return `
    <article class="mov-card mov-card--transfer" data-transf-id="${t.id}">
      <div class="mov-card__top">
        <div class="mov-card__title-block">
          <h3 class="mov-card__title">${escapeHtml(t.conta_origem_nome)} → ${escapeHtml(t.conta_destino_nome)}</h3>
          <div class="mov-card__badges">
            <span class="badge badge--transfer">Transferência</span>
            <span class="badge badge--muted">${escapeHtml(formatDateBR(t.data))}</span>
          </div>
        </div>
        <div class="mov-card__actions">
          <button type="button" class="action-chip" data-action="edit-transf" data-id="${t.id}" aria-label="Editar transferência">Ed</button>
          <button type="button" class="action-chip action-chip--danger" data-action="delete-transf" data-id="${t.id}" aria-label="Excluir transferência">Ex</button>
        </div>
      </div>
      <div class="mov-card__middle">
        <div class="mov-card__amount-wrap">
          <span class="mov-card__amount text-transfer">${formatCurrency(t.valor_centavos)}</span>
          ${t.observacao ? `<span class="mov-card__meta">${escapeHtml(t.observacao)}</span>` : ''}
        </div>
      </div>
    </article>
  `;
}

export function renderContasView(container, appState, onDataChange) {
  const { contasAno, contasMes, emAbertoOpen } = appState;
  const data = contasService.getDadosTelaContas(contasAno, contasMes);
  const {
    contas,
    todasContas,
    emAberto,
    emAbertoTotalCentavos,
    naoPagos,
    pagos,
    transferencias,
    resumoMensal
  } = data;

  const allMovsMap = new Map([...emAberto, ...naoPagos, ...pagos].map((m) => [m.id, m]));
  const transfMap = new Map(transferencias.map((t) => [t.id, t]));

  container.innerHTML = `
    <header class="view-header">
      <div class="month-nav">
        <button type="button" class="month-nav__btn" data-action="prev-month" aria-label="Mês anterior">&lsaquo;</button>
        <span class="month-nav__label">${escapeHtml(formatMonthYear(contasAno, contasMes))}</span>
        <button type="button" class="month-nav__btn" data-action="next-month" aria-label="Próximo mês">&rsaquo;</button>
      </div>
      <button type="button" class="btn--fab-inline" data-action="open-add-modal" aria-label="Nova movimentação">+</button>
    </header>

    <div class="view-body">
      <!-- CONTAS (CARROSSEL HORIZONTAL) -->
      <section aria-label="Contas bancárias">
        <div class="section-title">
          <span>Contas</span>
          ${contas.length > 0 ? `<span>${contas.length} ativa${contas.length > 1 ? 's' : ''}</span>` : ''}
        </div>

        ${
          contas.length === 0
            ? `<div class="empty-state">
                 <p class="empty-state__title">Comece cadastrando sua primeira conta</p>
                 <p class="empty-state__text">Cadastre seus bancos ou carteira para controlar saldos reais e estimados.</p>
                 <button type="button" class="btn btn--primary btn--sm" data-action="quick-new-conta">+ Nova Conta</button>
               </div>`
            : `<div class="accounts-carousel">
                 ${contas
                   .map(
                     (c) => `
                   <div class="account-card">
                     <div class="account-card__name" title="${escapeHtml(c.nome)}">${escapeHtml(c.nome)}</div>
                     <div class="account-card__metric">
                       <span class="account-card__label">Saldo Atual</span>
                       <span class="account-card__value ${c.saldo_atual_centavos < 0 ? 'text-expense' : ''}">
                         ${formatCurrency(c.saldo_atual_centavos)}
                       </span>
                     </div>
                     <div class="account-card__metric">
                       <span class="account-card__label">Valor Estimado</span>
                       <span class="account-card__est ${c.valor_estimado_centavos < 0 ? 'text-expense' : 'text-secondary'}">
                         ${formatCurrency(c.valor_estimado_centavos)}
                       </span>
                     </div>
                   </div>
                 `
                   )
                   .join('')}
               </div>`
        }
      </section>

      <!-- RESUMO MENSAL COMPACTO -->
      <section class="monthly-summary" aria-label="Resumo do mês">
        <div class="monthly-summary__item">
          <span class="monthly-summary__label">Entradas</span>
          <span class="monthly-summary__val text-income">${formatCurrency(resumoMensal.entradasRealizado)}</span>
          <span class="monthly-summary__sub">Est: ${formatCurrency(resumoMensal.entradasEstimado)}</span>
        </div>
        <div class="monthly-summary__item">
          <span class="monthly-summary__label">Saídas</span>
          <span class="monthly-summary__val text-expense">${formatCurrency(resumoMensal.saidasRealizado)}</span>
          <span class="monthly-summary__sub">Est: ${formatCurrency(resumoMensal.saidasEstimado)}</span>
        </div>
        <div class="monthly-summary__item">
          <span class="monthly-summary__label">Balanço</span>
          <span class="monthly-summary__val ${resumoMensal.balancoRealizado < 0 ? 'text-expense' : 'text-income'}">
            ${formatCurrency(resumoMensal.balancoRealizado)}
          </span>
          <span class="monthly-summary__sub">Est: ${formatCurrency(resumoMensal.balancoEstimado)}</span>
        </div>
      </section>

      <!-- EM ABERTO (MESES ANTERIORES) -->
      ${
        emAberto.length > 0
          ? `<section class="accordion ${emAbertoOpen ? 'is-open' : ''}" aria-label="Lançamentos em aberto">
               <button type="button" class="accordion__header" data-action="toggle-em-aberto" aria-expanded="${emAbertoOpen ? 'true' : 'false'}">
                 <div class="accordion__title-wrap">
                   <span class="accordion__title">
                     Em Aberto (Meses Ant.)
                     <span class="badge badge--expense">${emAberto.length}</span>
                   </span>
                   <span class="accordion__subtitle">Toque para ${emAbertoOpen ? 'ocultar' : 'expandir'} e dar baixa</span>
                 </div>
                 <div class="accordion__right">
                   <span class="accordion__amount ${emAbertoTotalCentavos < 0 ? 'text-expense' : 'text-income'}">
                     ${formatCurrency(emAbertoTotalCentavos)}
                   </span>
                   <span class="accordion__chevron" aria-hidden="true">&#9662;</span>
                 </div>
               </button>
               ${
                 emAbertoOpen
                   ? `<div class="accordion__body">
                        ${emAberto
                          .map((item) => renderMovimentacaoCard(item, todasContas, { isEmAberto: true }))
                          .join('')}
                      </div>`
                   : ''
               }
             </section>`
          : ''
      }

      <!-- MOVIMENTAÇÕES DO MÊS -->
      <section aria-label="Movimentações do mês">
        <div class="section-title">
          <span>Movimentações</span>
        </div>

        ${
          naoPagos.length === 0 && pagos.length === 0 && transferencias.length === 0
            ? `<div class="empty-state">
                 <p class="empty-state__title">Nenhuma movimentação neste mês</p>
                 <p class="empty-state__text">Toque no botão <strong>+</strong> no topo para registrar saídas, entradas ou transferências.</p>
               </div>`
            : `<div class="form-stack">
                 <!-- 1. NÃO PAGOS -->
                 <div class="mov-group">
                   <div class="mov-group__header">Não Pagos (${naoPagos.length})</div>
                   ${
                     naoPagos.length === 0
                       ? '<p class="form-help" style="padding:2px 4px;">Nenhum lançamento pendente neste mês.</p>'
                       : naoPagos.map((m) => renderMovimentacaoCard(m, todasContas)).join('')
                   }
                 </div>

                 <!-- 2. PAGOS -->
                 <div class="mov-group">
                   <div class="mov-group__header">Pagos (${pagos.length})</div>
                   ${
                     pagos.length === 0
                       ? '<p class="form-help" style="padding:2px 4px;">Nenhum lançamento pago neste mês.</p>'
                       : pagos.map((m) => renderMovimentacaoCard(m, todasContas)).join('')
                   }
                 </div>

                 <!-- 3. TRANSFERÊNCIAS -->
                 <div class="mov-group">
                   <div class="mov-group__header">Transferências (${transferencias.length})</div>
                   ${
                     transferencias.length === 0
                       ? '<p class="form-help" style="padding:2px 4px;">Nenhuma transferência neste mês.</p>'
                       : transferencias.map((t) => renderTransferenciaCard(t)).join('')
                   }
                 </div>
               </div>`
        }
      </section>
    </div>
  `;

  // Navegação de Mês
  container.querySelector('[data-action="prev-month"]').addEventListener('click', () => {
    const prev = addMonths(appState.contasAno, appState.contasMes, -1);
    appState.contasAno = prev.ano;
    appState.contasMes = prev.mes;
    onDataChange();
  });

  container.querySelector('[data-action="next-month"]').addEventListener('click', () => {
    const next = addMonths(appState.contasAno, appState.contasMes, 1);
    appState.contasAno = next.ano;
    appState.contasMes = next.mes;
    onDataChange();
  });

  // Criar primeira conta rápido
  const quickNewContaBtn = container.querySelector('[data-action="quick-new-conta"]');
  if (quickNewContaBtn) {
    quickNewContaBtn.addEventListener('click', () => openContaModal(null, onDataChange));
  }

  // Botão + (Modal com 3 abas)
  container.querySelector('[data-action="open-add-modal"]').addEventListener('click', () => {
    if (contas.length === 0) {
      showToast('Cadastre ao menos uma conta bancária antes de lançar movimentações.', 'warning');
      openContaModal(null, onDataChange);
      return;
    }
    openAddLancamentoModal(contas, appState, onDataChange);
  });

  // Acordeão Em Aberto
  const toggleEmAberto = container.querySelector('[data-action="toggle-em-aberto"]');
  if (toggleEmAberto) {
    toggleEmAberto.addEventListener('click', () => {
      appState.emAbertoOpen = !appState.emAbertoOpen;
      onDataChange();
    });
  }

  // Switch Pago (S/N)
  container.querySelectorAll('[data-action="toggle-pago"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      const isEmAberto = btn.dataset.emAberto === '1';
      const mov = allMovsMap.get(id);
      if (!mov) return;

      if (mov.pago === 1) {
        contasService.desmarcarPagamento(mov.id);
        showToast('Lançamento marcado como não pago.', 'default');
        onDataChange();
        return;
      }

      if (mov.estimado === 1 || isEmAberto) {
        openConfirmarPagamentoModal(mov, onDataChange);
      } else {
        const hoje = getTodayISO();
        contasService.confirmarPagamento(mov.id, {
          valor_centavos: mov.valor_centavos,
          data_pagamento: hoje
        });
        showToast(`Pago em ${formatDateBR(hoje)}.`, 'success');
        onDataChange();
      }
    });
  });

  // Alterar Conta diretamente no card
  container.querySelectorAll('[data-action="change-mov-conta"]').forEach((select) => {
    select.addEventListener('change', () => {
      contasService.alterarContaMovimentacao(Number(select.dataset.id), Number(select.value));
      showToast('Conta da movimentação atualizada.', 'success');
      onDataChange();
    });
  });

  // Editar / Excluir Movimentação
  container.querySelectorAll('[data-action="edit-mov"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mov = allMovsMap.get(Number(btn.dataset.id));
      if (mov) openEditarMovimentacaoModal(mov, todasContas, onDataChange);
    });
  });

  container.querySelectorAll('[data-action="delete-mov"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mov = allMovsMap.get(Number(btn.dataset.id));
      if (!mov) return;
      const ok = await confirmDialog({
        title: 'Excluir movimentação',
        message: mov.fixa_id
          ? `Deseja excluir apenas esta ocorrência de "${mov.descricao}" (${formatMonthYearShort(mov.competencia_ano, mov.competencia_mes)})? Para encerrar a recorrência, gerencie em Perfil.`
          : `Deseja excluir "${mov.descricao}"?`,
        confirmLabel: 'Excluir',
        confirmVariant: 'danger'
      });
      if (!ok) return;
      contasService.excluirMovimentacao(mov.id);
      showToast('Movimentação excluída.', 'success');
      onDataChange();
    });
  });

  // Editar / Excluir Transferência
  container.querySelectorAll('[data-action="edit-transf"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = transfMap.get(Number(btn.dataset.id));
      if (t) openEditarTransferenciaModal(t, todasContas, onDataChange);
    });
  });

  container.querySelectorAll('[data-action="delete-transf"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const t = transfMap.get(Number(btn.dataset.id));
      if (!t) return;
      const ok = await confirmDialog({
        title: 'Excluir transferência',
        message: `Deseja excluir a transferência de ${formatCurrency(t.valor_centavos)} (${t.conta_origem_nome} → ${t.conta_destino_nome})?`,
        confirmLabel: 'Excluir',
        confirmVariant: 'danger'
      });
      if (!ok) return;
      contasService.excluirTransferencia(t.id);
      showToast('Transferência excluída.', 'success');
      onDataChange();
    });
  });
}

function openAddLancamentoModal(contasAtivas, appState, onDataChange) {
  let activeTab = 'saida';
  const hoje = getTodayISO();

  const renderTabContent = (sheet) => {
    const contentEl = sheet.querySelector('#add-modal-tab-content');
    const submitBtn = sheet.querySelector('#add-modal-submit');

    sheet.querySelectorAll('[data-add-tab]').forEach((b) => {
      const tab = b.dataset.addTab;
      b.className = 'segmented__btn';
      if (tab === activeTab) {
        b.classList.add('active', `active--${tab === 'saida' ? 'expense' : tab === 'entrada' ? 'income' : 'transfer'}`);
      }
    });

    if (activeTab === 'transferencia') {
      submitBtn.textContent = 'Transferir';
      if (contasAtivas.length < 2) {
        contentEl.innerHTML = `
          <div class="alert alert--warning">
            <span>Cadastre pelo menos 2 contas ativas (em Perfil) para realizar transferências entre contas.</span>
          </div>
        `;
        submitBtn.disabled = true;
        return;
      }
      submitBtn.disabled = false;
      contentEl.innerHTML = `
        <div class="form-group">
          <label class="form-label" for="tr-origem">Conta de Origem</label>
          <select id="tr-origem" class="form-select" required>
            ${contasAtivas.map((c, idx) => `<option value="${c.id}" ${idx === 0 ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="tr-destino">Conta de Destino</label>
          <select id="tr-destino" class="form-select" required>
            ${contasAtivas.map((c, idx) => `<option value="${c.id}" ${idx === 1 ? 'selected' : ''}>${escapeHtml(c.nome)}</option>`).join('')}
          </select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="tr-valor">Valor (R$)</label>
            <input type="text" inputmode="decimal" id="tr-valor" class="form-input" placeholder="0,00" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="tr-data">Data</label>
            <input type="date" id="tr-data" class="form-input" value="${hoje}" required>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="tr-obs">Observação (opcional)</label>
          <input type="text" id="tr-obs" class="form-input" placeholder="Ex.: Reserva, Pix entre contas">
        </div>
      `;
      return;
    }

    submitBtn.disabled = false;
    submitBtn.textContent = activeTab === 'saida' ? 'Salvar Saída' : 'Salvar Entrada';

    contentEl.innerHTML = `
      <div class="form-group">
        <label class="form-label" for="mov-desc">Descrição</label>
        <input type="text" id="mov-desc" class="form-input" placeholder="${activeTab === 'saida' ? 'Ex.: Conta de Luz, Aluguel' : 'Ex.: Salário, Freelance'}" required>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="mov-valor">Valor (R$)</label>
          <input type="text" inputmode="decimal" id="mov-valor" class="form-input" placeholder="0,00" required>
        </div>
        <div class="form-group">
          <label class="form-label" for="mov-dia">Dia vencimento</label>
          <input type="number" id="mov-dia" class="form-input" min="1" max="31" placeholder="Opcional">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="mov-conta">Conta</label>
        <select id="mov-conta" class="form-select" required>
          ${contasAtivas.map((c) => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <label class="form-check">
        <input type="checkbox" id="mov-estimado" checked>
        <span class="form-check__text">Valor estimado (*Estimado)</span>
      </label>
      <label class="form-check">
        <input type="checkbox" id="mov-fixo">
        <span class="form-check__text">Fixo? (Repete todo mês)</span>
      </label>
      <div id="mov-fixo-fields" class="form-stack" hidden>
        <div class="form-group">
          <label class="form-label" for="mov-fim">Repetir até (MM/AAAA) — opcional</label>
          <input type="text" id="mov-fim" class="form-input" placeholder="Ex.: 02/2028 (vazio = indefinido)">
          <span class="form-help">O dia de vencimento acima passa a ser obrigatório para lançamentos fixos.</span>
        </div>
      </div>
    `;

    const fixoCheck = contentEl.querySelector('#mov-fixo');
    const fixoFields = contentEl.querySelector('#mov-fixo-fields');
    const diaInput = contentEl.querySelector('#mov-dia');
    fixoCheck.addEventListener('change', () => {
      fixoFields.hidden = !fixoCheck.checked;
      diaInput.required = fixoCheck.checked;
      diaInput.placeholder = fixoCheck.checked ? '1 a 31 (obrigatório)' : 'Opcional';
    });
  };

  openModal({
    title: `Novo Lançamento (${formatMonthYearShort(appState.contasAno, appState.contasMes)})`,
    bodyHtml: `
      <form id="form-add-lancamento" class="form-stack">
        <div class="segmented" role="tablist">
          <button type="button" class="segmented__btn active active--expense" data-add-tab="saida">Saída</button>
          <button type="button" class="segmented__btn" data-add-tab="entrada">Entrada</button>
          <button type="button" class="segmented__btn" data-add-tab="transferencia">Transferência</button>
        </div>
        <div id="add-modal-tab-content" class="form-stack"></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn--secondary" data-modal-cancel>Cancelar</button>
      <button type="submit" form="form-add-lancamento" id="add-modal-submit" class="btn btn--primary">Salvar Saída</button>
    `,
    onMount(sheet) {
      sheet.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      sheet.querySelectorAll('[data-add-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeTab = btn.dataset.addTab;
          renderTabContent(sheet);
        });
      });

      renderTabContent(sheet);

      sheet.querySelector('#form-add-lancamento').addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          if (activeTab === 'transferencia') {
            const valor = parseCurrencyToCents(sheet.querySelector('#tr-valor').value);
            contasService.criarTransferencia({
              conta_origem_id: Number(sheet.querySelector('#tr-origem').value),
              conta_destino_id: Number(sheet.querySelector('#tr-destino').value),
              valor_centavos: valor,
              data: sheet.querySelector('#tr-data').value,
              observacao: sheet.querySelector('#tr-obs').value
            });
            showToast('Transferência registrada com sucesso.', 'success');
          } else {
            const valor = parseCurrencyToCents(sheet.querySelector('#mov-valor').value);
            const fixo = sheet.querySelector('#mov-fixo').checked;
            const fimRaw = fixo ? sheet.querySelector('#mov-fim').value.trim() : '';
            let fimParsed = null;
            if (fimRaw) {
              fimParsed = parseMonthYearInput(fimRaw);
              if (!fimParsed) {
                showToast('Formato inválido em "Repetir até". Use MM/AAAA (ex: 02/2028).', 'error');
                return;
              }
            }

            contasService.criarMovimentacao({
              descricao: sheet.querySelector('#mov-desc').value,
              tipo: activeTab,
              valor_centavos: valor,
              conta_id: Number(sheet.querySelector('#mov-conta').value),
              dia_vencimento: sheet.querySelector('#mov-dia').value,
              estimado: sheet.querySelector('#mov-estimado').checked,
              fixo,
              fim_ano: fimParsed ? fimParsed.ano : null,
              fim_mes: fimParsed ? fimParsed.mes : null,
              competencia_ano: appState.contasAno,
              competencia_mes: appState.contasMes
            });
            showToast('Movimentação salva.', 'success');
          }
          closeModal();
          onDataChange();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });
}

function openConfirmarPagamentoModal(mov, onDataChange) {
  const hoje = getTodayISO();

  openModal({
    title: 'Confirmar Pagamento',
    bodyHtml: `
      <form id="form-confirmar-pgto" class="form-stack">
        <div class="alert alert--info">
          <span><strong>${escapeHtml(mov.descricao)}</strong> (${escapeHtml(mov.conta_nome)})</span>
        </div>
        <div class="form-group">
          <label class="form-label" for="pgto-valor">Valor Real Pago (R$)</label>
          <input
            type="text"
            inputmode="decimal"
            id="pgto-valor"
            class="form-input"
            value="${escapeHtml(formatCentsForInput(mov.valor_centavos))}"
            required
          >
        </div>
        <div class="form-group">
          <label class="form-label" for="pgto-data">Data do Pagamento</label>
          <input type="date" id="pgto-data" class="form-input" value="${hoje}" required>
          <span class="form-help">O lançamento será exibido em "Pagos" no mês correspondente a esta data.</span>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn--secondary" data-modal-cancel>Cancelar</button>
      <button type="submit" form="form-confirmar-pgto" class="btn btn--success">Confirmar Pagamento</button>
    `,
    onMount(sheet) {
      sheet.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      sheet.querySelector('#form-confirmar-pgto').addEventListener('submit', (e) => {
        e.preventDefault();
        const valor = parseCurrencyToCents(sheet.querySelector('#pgto-valor').value);
        const dataPgto = sheet.querySelector('#pgto-data').value;
        try {
          contasService.confirmarPagamento(mov.id, {
            valor_centavos: valor,
            data_pagamento: dataPgto
          });
          showToast('Pagamento confirmado!', 'success');
          closeModal();
          onDataChange();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });
}

function openEditarMovimentacaoModal(mov, todasContas, onDataChange) {
  openModal({
    title: 'Editar Movimentação',
    bodyHtml: `
      <form id="form-edit-mov" class="form-stack">
        <div class="form-group">
          <label class="form-label" for="em-desc">Descrição</label>
          <input type="text" id="em-desc" class="form-input" value="${escapeHtml(mov.descricao)}" required>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="em-tipo">Tipo</label>
            <select id="em-tipo" class="form-select">
              <option value="saida" ${mov.tipo === 'saida' ? 'selected' : ''}>Saída</option>
              <option value="entrada" ${mov.tipo === 'entrada' ? 'selected' : ''}>Entrada</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="em-valor">Valor (R$)</label>
            <input type="text" inputmode="decimal" id="em-valor" class="form-input" value="${escapeHtml(formatCentsForInput(mov.valor_centavos))}" required>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="em-conta">Conta</label>
            <select id="em-conta" class="form-select">
              ${renderAccountOptions(todasContas, mov.conta_id)}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="em-dia">Dia vencimento</label>
            <input type="number" id="em-dia" class="form-input" min="1" max="31" value="${mov.dia_vencimento ?? ''}">
          </div>
        </div>
        ${
          mov.pago === 0
            ? `<label class="form-check">
                 <input type="checkbox" id="em-estimado" ${mov.estimado ? 'checked' : ''}>
                 <span class="form-check__text">Valor estimado (*Estimado)</span>
               </label>`
            : `<div class="form-group">
                 <label class="form-label" for="em-data-pgto">Data do pagamento</label>
                 <input type="date" id="em-data-pgto" class="form-input" value="${escapeHtml(mov.data_pagamento || getTodayISO())}" required>
               </div>`
        }
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn--secondary" data-modal-cancel>Cancelar</button>
      <button type="submit" form="form-edit-mov" class="btn btn--primary">Salvar</button>
    `,
    onMount(sheet) {
      sheet.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      sheet.querySelector('#form-edit-mov').addEventListener('submit', (e) => {
        e.preventDefault();
        const valor = parseCurrencyToCents(sheet.querySelector('#em-valor').value);
        try {
          contasService.editarMovimentacao(mov.id, {
            descricao: sheet.querySelector('#em-desc').value,
            tipo: sheet.querySelector('#em-tipo').value,
            valor_centavos: valor,
            conta_id: Number(sheet.querySelector('#em-conta').value),
            dia_vencimento: sheet.querySelector('#em-dia').value,
            estimado: mov.pago === 0 ? sheet.querySelector('#em-estimado').checked : false
          });
          if (mov.pago === 1) {
            contasService.confirmarPagamento(mov.id, {
              valor_centavos: valor,
              data_pagamento: sheet.querySelector('#em-data-pgto').value
            });
          }
          showToast('Movimentação atualizada.', 'success');
          closeModal();
          onDataChange();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });
}

function openEditarTransferenciaModal(t, todasContas, onDataChange) {
  openModal({
    title: 'Editar Transferência',
    bodyHtml: `
      <form id="form-edit-transf" class="form-stack">
        <div class="form-group">
          <label class="form-label" for="et-origem">Conta de Origem</label>
          <select id="et-origem" class="form-select" required>
            ${renderAccountOptions(todasContas, t.conta_origem_id)}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="et-destino">Conta de Destino</label>
          <select id="et-destino" class="form-select" required>
            ${renderAccountOptions(todasContas, t.conta_destino_id)}
          </select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="et-valor">Valor (R$)</label>
            <input type="text" inputmode="decimal" id="et-valor" class="form-input" value="${escapeHtml(formatCentsForInput(t.valor_centavos))}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="et-data">Data</label>
            <input type="date" id="et-data" class="form-input" value="${escapeHtml(t.data)}" required>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="et-obs">Observação</label>
          <input type="text" id="et-obs" class="form-input" value="${escapeHtml(t.observacao || '')}">
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn--secondary" data-modal-cancel>Cancelar</button>
      <button type="submit" form="form-edit-transf" class="btn btn--primary">Salvar</button>
    `,
    onMount(sheet) {
      sheet.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      sheet.querySelector('#form-edit-transf').addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          contasService.editarTransferencia(t.id, {
            conta_origem_id: Number(sheet.querySelector('#et-origem').value),
            conta_destino_id: Number(sheet.querySelector('#et-destino').value),
            valor_centavos: parseCurrencyToCents(sheet.querySelector('#et-valor').value),
            data: sheet.querySelector('#et-data').value,
            observacao: sheet.querySelector('#et-obs').value
          });
          showToast('Transferência atualizada.', 'success');
          closeModal();
          onDataChange();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });
}
