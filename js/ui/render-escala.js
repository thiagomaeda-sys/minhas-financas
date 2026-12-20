import { AULA_STATUS_LIST, escalaService } from '../services/escala-service.js';
import {
  addMonths,
  diffDaysInclusive,
  getCurrentYearMonth,
  getTodayISO
} from '../utils/date-utils.js';
import {
  escapeHtml,
  formatCentsForInput,
  formatCurrency,
  formatDateBR,
  formatMonthYear,
  parseCurrencyToCents
} from '../utils/formatters.js';
import { closeModal, confirmDialog, openModal, showToast } from './components.js';

function getStatusClasses(aula) {
  if (aula.tipo === 'indisponivel') {
    return { bar: 'calendar-bar--indisp', badge: 'badge--st-indisp', label: 'Indisponível' };
  }
  switch (aula.status) {
    case 'Agendado':
      return { bar: 'calendar-bar--agendado', badge: 'badge--st-agendado', label: 'Agendado' };
    case 'Confirmado':
      return { bar: 'calendar-bar--confirmado', badge: 'badge--st-confirmado', label: 'Confirmado' };
    case 'Pago/Recebido':
      return { bar: 'calendar-bar--pago', badge: 'badge--st-pago', label: 'Pago/Recebido' };
    case 'Disponível':
    default:
      return { bar: 'calendar-bar--disponivel', badge: 'badge--st-disponivel', label: 'Disponível' };
  }
}

export function renderEscalaView(container, appState, onDataChange) {
  const {
    escalaAno,
    escalaMes,
    escalaMode,
    escalaAlunoFiltro,
    escalaTabelaTipo,
    escalaApenasNaoPagas
  } = appState;

  const totalizadores = escalaService.getTotalizadoresMes(escalaAno, escalaMes);
  const todosAlunos = escalaService.listarAlunos({ apenasAtivos: false });
  const hojeISO = getTodayISO();

  let contentHtml = '';
  let aulasById = new Map();

  if (escalaMode === 'calendario') {
    const calData = escalaService.getDadosCalendario(escalaAno, escalaMes, {
      alunoId: escalaAlunoFiltro || null
    });
    aulasById = new Map(calData.aulas.map((a) => [a.id, a]));

    contentHtml = `
      <div class="escala-controls">
        <div class="escala-controls__row">
          <div class="month-nav">
            <button type="button" class="month-nav__btn" data-action="escala-prev-month" aria-label="Mês anterior">&lsaquo;</button>
            <span class="month-nav__label">${escapeHtml(formatMonthYear(escalaAno, escalaMes))}</span>
            <button type="button" class="month-nav__btn" data-action="escala-next-month" aria-label="Próximo mês">&rsaquo;</button>
          </div>
          <button type="button" class="btn btn--secondary btn--sm" data-action="escala-hoje">Hoje</button>
        </div>

        <div class="form-group">
          <label class="sr-only" for="escala-aluno-filter">Filtrar por aluno</label>
          <select id="escala-aluno-filter" class="form-select">
            <option value="">Todos os alunos</option>
            ${todosAlunos
              .map(
                (al) => `<option value="${al.id}" ${String(escalaAlunoFiltro) === String(al.id) ? 'selected' : ''}>
                  ${escapeHtml(al.nome)}${al.ativo ? '' : ' (Inativo)'}
                </option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <section class="calendar-card" aria-label="Calendário de aulas">
        <div class="calendar-weekdays">
          <div class="calendar-weekday">Dom</div>
          <div class="calendar-weekday">Seg</div>
          <div class="calendar-weekday">Ter</div>
          <div class="calendar-weekday">Qua</div>
          <div class="calendar-weekday">Qui</div>
          <div class="calendar-weekday">Sex</div>
          <div class="calendar-weekday">Sáb</div>
        </div>

        ${calData.weeks
          .map(
            (week) => `
          <div class="calendar-week">
            <div class="calendar-week__days">
              ${week.days
                .map(
                  (d) => `
                <div
                  class="calendar-day ${d.isCurrentMonth ? '' : 'calendar-day--other'} ${d.iso === hojeISO ? 'calendar-day--today' : ''}"
                  data-action="calendar-day-click"
                  data-date="${d.iso}"
                  title="Adicionar aula em ${formatDateBR(d.iso)}"
                >
                  <span class="calendar-day__num">${d.dia}</span>
                </div>
              `
                )
                .join('')}
            </div>

            ${
              week.lanes.length > 0
                ? `<div class="calendar-week__lanes">
                     ${week.lanes
                       .map(
                         (lane) => `
                       <div class="calendar-lane">
                         ${lane
                           .map((bar) => {
                             const st = getStatusClasses(bar.aula);
                             const titleText =
                               bar.aula.tipo === 'indisponivel'
                                 ? `Indisponível${bar.aula.observacao ? ` · ${bar.aula.observacao}` : ''}`
                                 : `${bar.aula.aluno_nome || 'Aluno'} · ${bar.aula.status}`;
                             const contClasses = [
                               bar.continuesLeft ? 'calendar-bar--cont-left' : '',
                               bar.continuesRight ? 'calendar-bar--cont-right' : ''
                             ]
                               .filter(Boolean)
                               .join(' ');
                             return `
                               <button
                                 type="button"
                                 class="calendar-bar ${st.bar} ${contClasses}"
                                 style="grid-column: ${bar.startCol} / span ${bar.span};"
                                 data-action="edit-aula"
                                 data-id="${bar.aula.id}"
                                 title="${escapeHtml(titleText)}"
                               >
                                 <span>${escapeHtml(titleText)}</span>
                               </button>
                             `;
                           })
                           .join('')}
                       </div>
                     `
                       )
                       .join('')}
                   </div>`
                : ''
            }
          </div>
        `
          )
          .join('')}
      </section>

      <div class="calendar-legend">
        <span class="badge badge--st-disponivel">Disponível</span>
        <span class="badge badge--st-agendado">Agendado</span>
        <span class="badge badge--st-confirmado">Confirmado</span>
        <span class="badge badge--st-pago">Pago/Recebido</span>
        <span class="badge badge--expense">Indisponível</span>
      </div>
    `;
  } else {
    const rows = escalaService.getDadosTabela(escalaAno, escalaMes, {
      tipo: escalaTabelaTipo,
      apenasNaoPagas: escalaApenasNaoPagas
    });
    aulasById = new Map(rows.map((a) => [a.id, a]));

    contentHtml = `
      <div class="table-filters">
        <div class="escala-controls__row" style="${escalaApenasNaoPagas ? 'opacity:0.45;pointer-events:none;' : ''}">
          <div class="month-nav">
            <button type="button" class="month-nav__btn" data-action="escala-prev-month" aria-label="Mês anterior">&lsaquo;</button>
            <span class="month-nav__label">${escapeHtml(formatMonthYear(escalaAno, escalaMes))}</span>
            <button type="button" class="month-nav__btn" data-action="escala-next-month" aria-label="Próximo mês">&rsaquo;</button>
          </div>
          <button type="button" class="btn btn--secondary btn--sm" data-action="escala-hoje">Hoje</button>
        </div>

        <div class="table-filters__row">
          <div class="form-group">
            <label class="sr-only" for="escala-tipo-filter">Tipo</label>
            <select id="escala-tipo-filter" class="form-select" ${escalaApenasNaoPagas ? 'disabled' : ''}>
              <option value="todos" ${escalaTabelaTipo === 'todos' ? 'selected' : ''}>Tipo: Todos</option>
              <option value="disponivel" ${escalaTabelaTipo === 'disponivel' ? 'selected' : ''}>Disponível</option>
              <option value="indisponivel" ${escalaTabelaTipo === 'indisponivel' ? 'selected' : ''}>Indisponível</option>
            </select>
          </div>

          <label class="form-check" style="margin:0;">
            <input type="checkbox" id="escala-apenas-nao-pagas" ${escalaApenasNaoPagas ? 'checked' : ''}>
            <span class="form-check__text" style="font-size:0.8rem;">Apenas não pagas</span>
          </label>
        </div>
      </div>

      ${
        rows.length === 0
          ? `<div class="empty-state">
               <p class="empty-state__title">Nenhum registro encontrado</p>
               <p class="empty-state__text">${
                 escalaApenasNaoPagas
                   ? 'Todas as suas aulas estão pagas/recebidas.'
                   : 'Toque em "+ Aula" para agendar aulas ou bloquear datas.'
               }</p>
             </div>`
          : `<div class="table-scroll">
               <table class="data-table">
                 <thead>
                   <tr>
                     <th>Aluno</th>
                     <th>Data Inicial</th>
                     <th>Data Final</th>
                     <th>Dias / Valor</th>
                     <th>Tipo</th>
                     <th>Status</th>
                     <th>Data Pgto</th>
                     <th>Obs</th>
                   </tr>
                 </thead>
                 <tbody>
                   ${rows
                     .map((au) => {
                       const st = getStatusClasses(au);
                       return `
                         <tr data-action="edit-aula" data-id="${au.id}">
                           <td><strong>${escapeHtml(au.tipo === 'indisponivel' ? '—' : au.aluno_nome || '—')}</strong></td>
                           <td class="font-mono-num">${escapeHtml(formatDateBR(au.data_inicial))}</td>
                           <td class="font-mono-num">${escapeHtml(formatDateBR(au.data_final))}</td>
                           <td class="font-mono-num">
                             ${
                               au.tipo === 'indisponivel'
                                 ? `${au.qtd_dias}d · —`
                                 : `${au.qtd_dias}d · <strong>${formatCurrency(au.valor_total_centavos)}</strong>`
                             }
                           </td>
                           <td>${au.tipo === 'indisponivel' ? 'Indisponível' : 'Disponível'}</td>
                           <td><span class="badge ${st.badge}">${escapeHtml(st.label)}</span></td>
                           <td class="font-mono-num">${au.data_pagamento ? escapeHtml(formatDateBR(au.data_pagamento)) : '—'}</td>
                           <td>${escapeHtml(au.observacao || '—')}</td>
                         </tr>
                       `;
                     })
                     .join('')}
                 </tbody>
               </table>
             </div>`
      }
    `;
  }

  container.innerHTML = `
    <header class="view-header view-header--column">
      <div class="escala-toolbar">
        <div class="escala-toolbar__left">
          <div class="segmented" role="tablist">
            <button type="button" class="segmented__btn ${escalaMode === 'calendario' ? 'active' : ''}" data-action="set-mode" data-mode="calendario">Calendário</button>
            <button type="button" class="segmented__btn ${escalaMode === 'tabela' ? 'active' : ''}" data-action="set-mode" data-mode="tabela">Tabela</button>
          </div>
        </div>
        <div class="escala-toolbar__right">
          <button type="button" class="btn btn--primary btn--sm" data-action="nova-aula">+ Aula</button>
          <button type="button" class="btn btn--secondary btn--sm" data-action="abrir-alunos">Alunos</button>
        </div>
      </div>

      <div class="escala-totals" aria-label="Totalizadores da Escala">
        <div class="escala-total-card">
          <span class="escala-total-card__label">Realizado</span>
          <span class="escala-total-card__val">${formatCurrency(totalizadores.realizadoNoMesCentavos)}</span>
        </div>
        <div class="escala-total-card">
          <span class="escala-total-card__label">Recebido</span>
          <span class="escala-total-card__val text-income">${formatCurrency(totalizadores.recebidoNoMesCentavos)}</span>
        </div>
        <div class="escala-total-card">
          <span class="escala-total-card__label">A Receber</span>
          <span class="escala-total-card__val text-warning">${formatCurrency(totalizadores.aReceberGeralCentavos)}</span>
        </div>
      </div>
    </header>

    <div class="view-body">
      ${contentHtml}
    </div>
  `;

  // Alternar Calendário / Tabela
  container.querySelectorAll('[data-action="set-mode"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.escalaMode = btn.dataset.mode;
      onDataChange();
    });
  });

  // Botões + Aula e Alunos
  container.querySelector('[data-action="nova-aula"]').addEventListener('click', () => {
    openAulaModal(null, null, onDataChange);
  });

  container.querySelector('[data-action="abrir-alunos"]').addEventListener('click', () => {
    openAlunosModal(onDataChange);
  });

  // Navegação de Mês e Hoje
  const prevBtn = container.querySelector('[data-action="escala-prev-month"]');
  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      const prev = addMonths(appState.escalaAno, appState.escalaMes, -1);
      appState.escalaAno = prev.ano;
      appState.escalaMes = prev.mes;
      onDataChange();
    });
  }

  const nextBtn = container.querySelector('[data-action="escala-next-month"]');
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      const next = addMonths(appState.escalaAno, appState.escalaMes, 1);
      appState.escalaAno = next.ano;
      appState.escalaMes = next.mes;
      onDataChange();
    });
  }

  const hojeBtn = container.querySelector('[data-action="escala-hoje"]');
  if (hojeBtn) {
    hojeBtn.addEventListener('click', () => {
      const cur = getCurrentYearMonth();
      appState.escalaAno = cur.ano;
      appState.escalaMes = cur.mes;
      onDataChange();
    });
  }

  // Filtros
  const alunoFilter = container.querySelector('#escala-aluno-filter');
  if (alunoFilter) {
    alunoFilter.addEventListener('change', () => {
      appState.escalaAlunoFiltro = alunoFilter.value;
      onDataChange();
    });
  }

  const tipoFilter = container.querySelector('#escala-tipo-filter');
  if (tipoFilter) {
    tipoFilter.addEventListener('change', () => {
      appState.escalaTabelaTipo = tipoFilter.value;
      onDataChange();
    });
  }

  const naoPagasCheck = container.querySelector('#escala-apenas-nao-pagas');
  if (naoPagasCheck) {
    naoPagasCheck.addEventListener('change', () => {
      appState.escalaApenasNaoPagas = naoPagasCheck.checked;
      onDataChange();
    });
  }

  // Clique em dia vazio no calendário -> nova aula naquela data
  container.querySelectorAll('[data-action="calendar-day-click"]').forEach((dayEl) => {
    dayEl.addEventListener('click', () => {
      openAulaModal(null, dayEl.dataset.date, onDataChange);
    });
  });

  // Clique em barra ou linha -> editar aula
  container.querySelectorAll('[data-action="edit-aula"]').forEach((el) => {
    el.addEventListener('click', () => {
      const aula = aulasById.get(Number(el.dataset.id));
      if (aula) openAulaModal(aula, null, onDataChange);
    });
  });
}

function openAulaModal(aula, prefillDateISO, onDataChange) {
  const isEdit = Boolean(aula);
  const hoje = getTodayISO();
  const valorPadrao = escalaService.getValorPadraoAulaCentavos();
  const alunos = escalaService.listarAlunos({ apenasAtivos: false });
  const alunosDisponiveis = alunos.filter((a) => a.ativo === 1 || (aula && a.id === aula.aluno_id));

  const initTipo = aula?.tipo || 'disponivel';
  const initDataIni = aula?.data_inicial || prefillDateISO || hoje;
  const initDataFim = aula?.data_final || prefillDateISO || hoje;
  const initQtdDias = aula?.qtd_dias ?? diffDaysInclusive(initDataIni, initDataFim);
  const initValorDia = aula ? (aula.tipo === 'disponivel' ? aula.valor_dia_centavos : valorPadrao) : valorPadrao;
  const initStatus = aula?.status || 'Disponível';
  const initDataPgto = aula?.data_pagamento || hoje;

  openModal({
    title: isEdit ? 'Editar Registro da Escala' : 'Nova Aula / Bloqueio',
    bodyHtml: `
      <form id="form-aula-modal" class="form-stack">
        <div class="form-group">
          <label class="form-label" for="aula-tipo">Tipo</label>
          <select id="aula-tipo" class="form-select">
            <option value="disponivel" ${initTipo === 'disponivel' ? 'selected' : ''}>Disponível (Aula)</option>
            <option value="indisponivel" ${initTipo === 'indisponivel' ? 'selected' : ''}>Indisponível (Bloqueio de agenda)</option>
          </select>
        </div>

        <div id="aula-aluno-wrap" class="form-group">
          <label class="form-label" for="aula-aluno">Aluno</label>
          ${
            alunosDisponiveis.length === 0
              ? `<div class="alert alert--warning">
                   <span>Nenhum aluno cadastrado. Cadastre um aluno antes de registrar uma aula.</span>
                 </div>
                 <button type="button" class="btn btn--secondary btn--sm" data-action="quick-abrir-alunos">Cadastrar Aluno Agora</button>`
              : `<select id="aula-aluno" class="form-select">
                   <option value="">Selecione um aluno...</option>
                   ${alunosDisponiveis
                     .map(
                       (al) => `<option value="${al.id}" ${aula && aula.aluno_id === al.id ? 'selected' : ''}>
                         ${escapeHtml(al.nome)}${al.ativo ? '' : ' (Inativo)'}
                       </option>`
                     )
                     .join('')}
                 </select>`
          }
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="aula-data-ini">Data Inicial</label>
            <input type="date" id="aula-data-ini" class="form-input" value="${escapeHtml(initDataIni)}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="aula-data-fim">Data Final</label>
            <input type="date" id="aula-data-fim" class="form-input" value="${escapeHtml(initDataFim)}" required>
          </div>
        </div>

        <div id="aula-financeiro-wrap" class="form-stack">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="aula-qtd-dias">Qtd. de dias</label>
              <input type="number" id="aula-qtd-dias" class="form-input" min="1" value="${initQtdDias}" required>
            </div>
            <div class="form-group">
              <label class="form-label" for="aula-valor-dia">Valor / dia (R$)</label>
              <input type="text" inputmode="decimal" id="aula-valor-dia" class="form-input" value="${escapeHtml(formatCentsForInput(initValorDia))}" required>
            </div>
          </div>

          <div class="aula-total-box">
            <span class="aula-total-box__label">Valor Total</span>
            <span id="aula-total-preview" class="aula-total-box__val">${formatCurrency(initQtdDias * initValorDia)}</span>
          </div>

          <div class="form-group">
            <label class="form-label" for="aula-status">Status</label>
            <select id="aula-status" class="form-select">
              ${AULA_STATUS_LIST.map(
                (st) => `<option value="${escapeHtml(st)}" ${initStatus === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
              ).join('')}
            </select>
          </div>

          <div id="aula-pgto-wrap" class="form-group" hidden>
            <label class="form-label" for="aula-data-pgto">Data de Recebimento (obrigatória)</label>
            <input type="date" id="aula-data-pgto" class="form-input" value="${escapeHtml(initDataPgto)}">
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="aula-obs">Observação (opcional)</label>
          <textarea id="aula-obs" class="form-textarea" placeholder="Detalhes, horários ou anotações...">${escapeHtml(aula?.observacao || '')}</textarea>
        </div>
      </form>
    `,
    footerHtml: `
      ${isEdit ? '<button type="button" class="btn btn--danger" data-action="delete-aula" style="margin-right:auto;">Excluir</button>' : ''}
      <button type="button" class="btn btn--secondary" data-modal-cancel>Cancelar</button>
      <button type="submit" form="form-aula-modal" class="btn btn--primary">${isEdit ? 'Salvar' : 'Cadastrar'}</button>
    `,
    onMount(sheet) {
      sheet.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);

      const quickAlunosBtn = sheet.querySelector('[data-action="quick-abrir-alunos"]');
      if (quickAlunosBtn) {
        quickAlunosBtn.addEventListener('click', () => openAlunosModal(onDataChange));
      }

      const tipoSelect = sheet.querySelector('#aula-tipo');
      const alunoWrap = sheet.querySelector('#aula-aluno-wrap');
      const finWrap = sheet.querySelector('#aula-financeiro-wrap');
      const dataIniEl = sheet.querySelector('#aula-data-ini');
      const dataFimEl = sheet.querySelector('#aula-data-fim');
      const qtdDiasEl = sheet.querySelector('#aula-qtd-dias');
      const valorDiaEl = sheet.querySelector('#aula-valor-dia');
      const totalPreview = sheet.querySelector('#aula-total-preview');
      const statusSelect = sheet.querySelector('#aula-status');
      const pgtoWrap = sheet.querySelector('#aula-pgto-wrap');
      const dataPgtoEl = sheet.querySelector('#aula-data-pgto');

      const updateTotal = () => {
        const dias = Number(qtdDiasEl.value) || 0;
        const vDia = parseCurrencyToCents(valorDiaEl.value);
        const total = Number.isInteger(vDia) && dias > 0 ? dias * vDia : 0;
        totalPreview.textContent = formatCurrency(total);
      };

      const syncVisibility = () => {
        const isDisp = tipoSelect.value === 'disponivel';
        alunoWrap.hidden = !isDisp;
        finWrap.hidden = !isDisp;
        qtdDiasEl.required = isDisp;
        valorDiaEl.required = isDisp;

        const isPago = isDisp && statusSelect.value === 'Pago/Recebido';
        pgtoWrap.hidden = !isPago;
        dataPgtoEl.required = isPago;
      };

      const syncDaysFromDates = () => {
        if (dataIniEl.value && dataFimEl.value) {
          if (dataFimEl.value < dataIniEl.value) {
            dataFimEl.value = dataIniEl.value;
          }
          const d = diffDaysInclusive(dataIniEl.value, dataFimEl.value);
          if (d > 0) {
            qtdDiasEl.value = d;
            updateTotal();
          }
        }
      };

      tipoSelect.addEventListener('change', syncVisibility);
      statusSelect.addEventListener('change', syncVisibility);
      dataIniEl.addEventListener('change', syncDaysFromDates);
      dataFimEl.addEventListener('change', syncDaysFromDates);
      qtdDiasEl.addEventListener('input', updateTotal);
      valorDiaEl.addEventListener('input', updateTotal);

      syncVisibility();
      updateTotal();

      const deleteBtn = sheet.querySelector('[data-action="delete-aula"]');
      if (deleteBtn) {
        deleteBtn.addEventListener('click', async () => {
          const ok = await confirmDialog({
            title: 'Excluir registro da escala',
            message: 'Deseja excluir definitivamente este registro?',
            confirmLabel: 'Excluir',
            confirmVariant: 'danger'
          });
          if (!ok) return;
          escalaService.excluirAula(aula.id);
          showToast('Registro excluído.', 'success');
          onDataChange();
        });
      }

      sheet.querySelector('#form-aula-modal').addEventListener('submit', (e) => {
        e.preventDefault();
        const tipo = tipoSelect.value;
        const alunoSelect = sheet.querySelector('#aula-aluno');
        const payload = {
          tipo,
          aluno_id: tipo === 'disponivel' ? (alunoSelect ? Number(alunoSelect.value) : null) : null,
          data_inicial: dataIniEl.value,
          data_final: dataFimEl.value,
          qtd_dias: tipo === 'disponivel' ? Number(qtdDiasEl.value) : undefined,
          valor_dia_centavos: tipo === 'disponivel' ? parseCurrencyToCents(valorDiaEl.value) : 0,
          status: tipo === 'disponivel' ? statusSelect.value : null,
          data_pagamento: tipo === 'disponivel' && statusSelect.value === 'Pago/Recebido' ? dataPgtoEl.value : null,
          observacao: sheet.querySelector('#aula-obs').value
        };

        try {
          if (isEdit) {
            escalaService.editarAula(aula.id, payload);
            showToast('Registro da escala atualizado.', 'success');
          } else {
            escalaService.criarAula(payload);
            showToast('Registro adicionado à escala.', 'success');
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

function openAlunosModal(onDataChange) {
  let buscaAtual = '';
  let editingAlunoId = null;

  const renderInner = (sheet) => {
    const alunos = escalaService.listarAlunos({ apenasAtivos: false, busca: buscaAtual });
    const editingAluno = editingAlunoId
      ? alunos.find((a) => a.id === editingAlunoId) || escalaService.listarAlunos().find((a) => a.id === editingAlunoId)
      : null;

    const formWrap = sheet.querySelector('#alunos-form-wrap');
    const listWrap = sheet.querySelector('#alunos-list-wrap');

    formWrap.innerHTML = `
      <form id="form-aluno-inline" class="card form-stack" style="background:var(--bg-subtle);">
        <div class="section-title" style="margin-bottom:0;">
          <span>${editingAluno ? 'Editar Aluno' : 'Novo Aluno'}</span>
          ${editingAluno ? '<button type="button" class="btn btn--ghost btn--sm" data-action="cancel-edit-aluno">Cancelar edição</button>' : ''}
        </div>
        <div class="form-group">
          <label class="form-label" for="al-nome">Nome</label>
          <input type="text" id="al-nome" class="form-input" value="${escapeHtml(editingAluno?.nome || '')}" placeholder="Nome completo do aluno" required>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="al-tel">Telefone (opcional)</label>
            <input type="tel" id="al-tel" class="form-input" value="${escapeHtml(editingAluno?.telefone || '')}" placeholder="(00) 00000-0000">
          </div>
          <div class="form-group">
            <label class="form-label" for="al-obs">Obs (opcional)</label>
            <input type="text" id="al-obs" class="form-input" value="${escapeHtml(editingAluno?.observacao || '')}" placeholder="Anotação rápida">
          </div>
        </div>
        <button type="submit" class="btn btn--primary btn--sm">${editingAluno ? 'Salvar Alterações' : '+ Cadastrar Aluno'}</button>
      </form>
    `;

    listWrap.innerHTML =
      alunos.length === 0
        ? `<div class="empty-state">
             <p class="empty-state__title">Nenhum aluno encontrado</p>
             <p class="empty-state__text">Cadastre seu primeiro aluno usando o formulário acima.</p>
           </div>`
        : `<div class="alunos-list">
             ${alunos
               .map(
                 (al) => `
               <div class="perfil-item">
                 <div class="perfil-item__info">
                   <div class="perfil-item__title">
                     <span>${escapeHtml(al.nome)}</span>
                     ${
                       al.ativo
                         ? '<span class="badge badge--income">Ativo</span>'
                         : '<span class="badge badge--muted">Inativo</span>'
                     }
                   </div>
                   <div class="perfil-item__meta">
                     ${al.telefone ? `${escapeHtml(al.telefone)} · ` : ''}${al.total_aulas} aula${al.total_aulas === 1 ? '' : 's'}
                     ${al.observacao ? ` · ${escapeHtml(al.observacao)}` : ''}
                   </div>
                 </div>
                 <div class="perfil-item__actions">
                   <button type="button" class="action-chip" data-action="edit-aluno" data-id="${al.id}">Ed</button>
                   ${
                     al.ativo
                       ? `<button type="button" class="action-chip action-chip--danger" data-action="remove-aluno" data-id="${al.id}">
                            ${al.total_aulas > 0 ? 'Inat.' : 'Ex'}
                          </button>`
                       : `<button type="button" class="action-chip" data-action="reactivate-aluno" data-id="${al.id}">Ativar</button>`
                   }
                 </div>
               </div>
             `
               )
               .join('')}
           </div>`;

    const cancelEditBtn = formWrap.querySelector('[data-action="cancel-edit-aluno"]');
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', () => {
        editingAlunoId = null;
        renderInner(sheet);
      });
    }

    formWrap.querySelector('#form-aluno-inline').addEventListener('submit', (e) => {
      e.preventDefault();
      const payload = {
        nome: formWrap.querySelector('#al-nome').value,
        telefone: formWrap.querySelector('#al-tel').value,
        observacao: formWrap.querySelector('#al-obs').value
      };
      try {
        if (editingAluno) {
          escalaService.editarAluno(editingAluno.id, payload);
          showToast('Aluno atualizado.', 'success');
          editingAlunoId = null;
        } else {
          escalaService.criarAluno(payload);
          showToast('Aluno cadastrado.', 'success');
        }
        onDataChange();
        renderInner(sheet);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    listWrap.querySelectorAll('[data-action="edit-aluno"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingAlunoId = Number(btn.dataset.id);
        renderInner(sheet);
      });
    });

    listWrap.querySelectorAll('[data-action="remove-aluno"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = escalaService.inativarOuExcluirAluno(Number(btn.dataset.id));
        showToast(
          res.action === 'inactivated'
            ? 'Aluno inativado (histórico de aulas preservado).'
            : 'Aluno excluído.',
          'success'
        );
        if (editingAlunoId === Number(btn.dataset.id)) editingAlunoId = null;
        onDataChange();
        renderInner(sheet);
      });
    });

    listWrap.querySelectorAll('[data-action="reactivate-aluno"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        escalaService.reativarAluno(Number(btn.dataset.id));
        showToast('Aluno reativado.', 'success');
        onDataChange();
        renderInner(sheet);
      });
    });
  };

  openModal({
    title: 'Gestão de Alunos',
    bodyHtml: `
      <div class="form-stack">
        <div id="alunos-form-wrap"></div>
        <div class="form-group">
          <label class="sr-only" for="alunos-busca">Buscar aluno</label>
          <input type="search" id="alunos-busca" class="form-input" placeholder="Buscar aluno por nome ou telefone...">
        </div>
        <div id="alunos-list-wrap"></div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn--primary btn--block" data-modal-done>Concluir</button>
    `,
    onMount(sheet) {
      sheet.querySelector('[data-modal-done]').addEventListener('click', closeModal);
      const searchInput = sheet.querySelector('#alunos-busca');
      searchInput.addEventListener('input', () => {
        buscaAtual = searchInput.value;
        renderInner(sheet);
      });
      renderInner(sheet);
    }
  });
}
