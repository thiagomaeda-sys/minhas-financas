import { backupService } from '../services/backup-service.js';
import { contasService } from '../services/contas-service.js';
import { queries } from '../db/queries.js';
import {
  escapeHtml,
  formatCentsForInput,
  formatCompetenciaInput,
  formatCurrency,
  formatDateTimeBR,
  parseCurrencyToCents,
  parseMonthYearInput
} from '../utils/formatters.js';
import { closeModal, confirmDialog, openModal, showToast } from './components.js';

export function renderPerfilView(container, appState, onDataChange) {
  const backupStatus = backupService.getBackupStatus();
  const valorAulaCentavos = Number(queries.getConfig('valor_padrao_aula_centavos') || '20000');
  const contas = contasService.listarContas({ apenasAtivas: false });
  const fixas = contasService.listarMovimentacoesFixas();

  const backupText = backupStatus.ultimoBackupISO
    ? formatDateTimeBR(backupStatus.ultimoBackupISO)
    : 'Nunca exportado';

  container.innerHTML = `
    <header class="view-header">
      <h1 style="font-size:1.1rem;font-weight:800;">Perfil e Configurações</h1>
      <span class="badge badge--primary">Offline SQLite</span>
    </header>

    <div class="view-body">
      <!-- 1. BACKUP E DADOS -->
      <section class="card perfil-section" aria-label="Backup e Dados">
        <div class="section-title" style="margin-bottom:0;">
          <span>Backup e Dados (.sqlite)</span>
        </div>

        <p class="perfil-item__meta">
          Último backup: <strong>${escapeHtml(backupText)}</strong>
        </p>

        ${
          backupStatus.needsBackup
            ? `<div class="alert alert--warning" role="status">
                 <span>${
                   backupStatus.ultimoBackupISO
                     ? `Faz ${backupStatus.daysSinceBackup} dias desde o último backup. Recomenda-se exportar o banco.`
                     : 'Você ainda não exportou um backup do banco SQLite. Faça um backup periódico para proteger seus dados.'
                 }</span>
               </div>`
            : ''
        }

        <div class="backup-actions">
          <button type="button" class="btn btn--primary" data-action="export-db">
            Exportar .sqlite
          </button>
          <button type="button" class="btn btn--secondary" data-action="import-db">
            Importar .sqlite
          </button>
          <input type="file" id="input-import-sqlite" accept=".sqlite,.db,application/x-sqlite3,application/octet-stream" hidden>
        </div>
        <p class="form-help">
          Ao importar, um backup automático do banco atual será baixado antes da restauração.
        </p>
      </section>

      <!-- 2. CONFIGURAÇÕES DA ESCALA -->
      <section class="card perfil-section" aria-label="Configurações da Escala">
        <div class="section-title" style="margin-bottom:0;">
          <span>Configurações da Escala</span>
        </div>
        <form id="form-config-escala" class="form-stack">
          <div class="form-group">
            <label class="form-label" for="input-valor-padrao-aula">Valor padrão da aula (R$/dia)</label>
            <div class="inline-setting-row">
              <input
                type="text"
                inputmode="decimal"
                id="input-valor-padrao-aula"
                class="form-input"
                value="${escapeHtml(formatCentsForInput(valorAulaCentavos))}"
                placeholder="200,00"
                required
              >
              <button type="submit" class="btn btn--primary">Salvar</button>
            </div>
            <span class="form-help">Aplicado automaticamente apenas em novas aulas cadastradas.</span>
          </div>
        </form>
      </section>

      <!-- 3. GESTÃO DE CONTAS BANCÁRIAS -->
      <section class="card perfil-section" aria-label="Contas Bancárias">
        <div class="section-title" style="margin-bottom:0;">
          <span>Contas Bancárias (${contas.length})</span>
          <button type="button" class="btn btn--primary btn--sm" data-action="nova-conta">+ Conta</button>
        </div>

        ${
          contas.length === 0
            ? `<div class="empty-state">
                 <p class="empty-state__title">Nenhuma conta cadastrada</p>
                 <p class="empty-state__text">Adicione suas contas bancárias ou carteira para acompanhar saldos e movimentações.</p>
               </div>`
            : `<div class="perfil-list">
                 ${contas
                   .map(
                     (c) => `
                   <div class="perfil-item">
                     <div class="perfil-item__info">
                       <div class="perfil-item__title">
                         <span>${escapeHtml(c.nome)}</span>
                         ${
                           c.ativa
                             ? '<span class="badge badge--income">Ativa</span>'
                             : '<span class="badge badge--muted">Arquivada</span>'
                         }
                       </div>
                       <div class="perfil-item__meta font-mono-num">
                         Saldo atual: <strong>${formatCurrency(c.saldo_atual_centavos)}</strong>
                         · Inicial: ${formatCurrency(c.saldo_inicial_centavos)}
                       </div>
                     </div>
                     <div class="perfil-item__actions">
                       <button type="button" class="action-chip" data-action="editar-conta" data-id="${c.id}">Editar</button>
                       ${
                         c.ativa
                           ? `<button type="button" class="action-chip action-chip--danger" data-action="remover-conta" data-id="${c.id}">
                                ${c.total_vinculos > 0 ? 'Arquivar' : 'Excluir'}
                              </button>`
                           : `<button type="button" class="action-chip" data-action="reativar-conta" data-id="${c.id}">Reativar</button>`
                       }
                     </div>
                   </div>
                 `
                   )
                   .join('')}
               </div>`
        }
      </section>

      <!-- 4. GESTÃO DE MOVIMENTAÇÕES FIXAS -->
      <section class="card perfil-section" aria-label="Movimentações Fixas">
        <div class="section-title" style="margin-bottom:0;">
          <span>Movimentações Fixas (${fixas.length})</span>
        </div>

        ${
          fixas.length === 0
            ? `<div class="empty-state">
                 <p class="empty-state__title">Nenhuma movimentação fixa ativa</p>
                 <p class="empty-state__text">Crie lançamentos fixos pelo botão + na tela Contas marcando "Fixo? Sim".</p>
               </div>`
            : `<div class="perfil-list">
                 ${fixas
                   .map(
                     (f) => `
                   <div class="perfil-item">
                     <div class="perfil-item__info">
                       <div class="perfil-item__title">
                         <span>${escapeHtml(f.descricao)}</span>
                         <span class="badge ${f.tipo === 'entrada' ? 'badge--income' : 'badge--expense'}">
                           ${f.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                         </span>
                         ${f.estimado ? '<span class="badge badge--warning">*Estimado</span>' : ''}
                       </div>
                       <div class="perfil-item__meta font-mono-num">
                         <strong>${formatCurrency(f.valor_centavos)}</strong>
                         · ${escapeHtml(f.conta_nome)}
                         · Dia ${f.dia_vencimento}
                         ${
                           f.fim_ano && f.fim_mes
                             ? `· Até ${formatCompetenciaInput(f.fim_ano, f.fim_mes)}`
                             : '· Sem término'
                         }
                       </div>
                     </div>
                     <div class="perfil-item__actions">
                       <button type="button" class="action-chip" data-action="editar-fixa" data-id="${f.id}">Editar</button>
                       <button type="button" class="action-chip action-chip--danger" data-action="excluir-fixa" data-id="${f.id}">Excluir</button>
                     </div>
                   </div>
                 `
                   )
                   .join('')}
               </div>`
        }
      </section>
    </div>
  `;

  // Eventos de Backup
  container.querySelector('[data-action="export-db"]').addEventListener('click', async () => {
    try {
      await backupService.exportDatabase();
      showToast('Backup exportado com sucesso', 'success');
      onDataChange();
    } catch (err) {
      showToast(err.message || 'Erro ao exportar backup.', 'error');
    }
  });

  const fileInput = container.querySelector('#input-import-sqlite');
  container.querySelector('[data-action="import-db"]').addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
  });

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const confirmed = await confirmDialog({
      title: 'Importar banco SQLite',
      message: `Deseja restaurar o arquivo "${file.name}"? Um backup de segurança do banco atual será baixado automaticamente antes da substituição.`,
      confirmLabel: 'Importar e Restaurar',
      confirmVariant: 'primary'
    });
    if (!confirmed) return;

    try {
      const buffer = await file.arrayBuffer();
      await backupService.importDatabase(new Uint8Array(buffer));
      showToast('Banco restaurado com sucesso!', 'success');
      onDataChange();
    } catch (err) {
      showToast(err.message || 'Falha ao importar arquivo SQLite.', 'error', 4500);
    }
  });

  // Evento Configuração da Escala
  container.querySelector('#form-config-escala').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = container.querySelector('#input-valor-padrao-aula').value;
    const cents = parseCurrencyToCents(raw);
    if (!Number.isInteger(cents) || cents <= 0) {
      showToast('Informe um valor válido maior que zero.', 'error');
      return;
    }
    queries.setConfig('valor_padrao_aula_centavos', String(cents));
    showToast('Valor padrão da aula atualizado.', 'success');
    onDataChange();
  });

  // Eventos Contas Bancárias
  container.querySelector('[data-action="nova-conta"]').addEventListener('click', () => {
    openContaModal(null, onDataChange);
  });

  container.querySelectorAll('[data-action="editar-conta"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const conta = contas.find((c) => c.id === Number(btn.dataset.id));
      if (conta) openContaModal(conta, onDataChange);
    });
  });

  container.querySelectorAll('[data-action="remover-conta"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const conta = contas.find((c) => c.id === Number(btn.dataset.id));
      if (!conta) return;
      const hasLinks = conta.total_vinculos > 0;
      const ok = await confirmDialog({
        title: hasLinks ? 'Arquivar conta' : 'Excluir conta',
        message: hasLinks
          ? `A conta "${conta.nome}" possui movimentações ou transferências vinculadas e será arquivada (preservando todo o histórico).`
          : `Deseja excluir definitivamente a conta "${conta.nome}"?`,
        confirmLabel: hasLinks ? 'Arquivar' : 'Excluir',
        confirmVariant: hasLinks ? 'primary' : 'danger'
      });
      if (!ok) return;
      try {
        const res = contasService.arquivarOuExcluirConta(conta.id);
        showToast(
          res.action === 'archived' ? 'Conta arquivada com sucesso.' : 'Conta excluída.',
          'success'
        );
        onDataChange();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('[data-action="reativar-conta"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      contasService.reativarConta(Number(btn.dataset.id));
      showToast('Conta reativada.', 'success');
      onDataChange();
    });
  });

  // Eventos Movimentações Fixas
  container.querySelectorAll('[data-action="editar-fixa"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fixa = fixas.find((f) => f.id === Number(btn.dataset.id));
      if (fixa) openEditarFixaModal(fixa, contas, appState, onDataChange);
    });
  });

  container.querySelectorAll('[data-action="excluir-fixa"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const fixa = fixas.find((f) => f.id === Number(btn.dataset.id));
      if (!fixa) return;
      const ok = await confirmDialog({
        title: 'Excluir movimentação fixa',
        message: `Deseja cancelar a recorrência "${fixa.descricao}"? Lançamentos futuros ainda não pagos serão removidos, mantendo todo o histórico já pago.`,
        confirmLabel: 'Excluir fixa',
        confirmVariant: 'danger'
      });
      if (!ok) return;
      contasService.excluirMovimentacaoFixa(fixa.id);
      showToast('Movimentação fixa cancelada.', 'success');
      onDataChange();
    });
  });
}

export function openContaModal(conta, onDataChange) {
  const isEdit = Boolean(conta);

  openModal({
    title: isEdit ? 'Editar Conta' : 'Nova Conta Bancária',
    bodyHtml: `
      <form id="form-conta-modal" class="form-stack">
        <div class="form-group">
          <label class="form-label" for="conta-nome">Nome do banco / conta</label>
          <input
            type="text"
            id="conta-nome"
            class="form-input"
            value="${escapeHtml(conta?.nome || '')}"
            placeholder="Ex.: Nubank, Itaú, Carteira"
            required
          >
        </div>
        <div class="form-group">
          <label class="form-label" for="conta-saldo-inicial">Saldo inicial (R$)</label>
          <input
            type="text"
            inputmode="decimal"
            id="conta-saldo-inicial"
            class="form-input"
            value="${escapeHtml(formatCentsForInput(conta?.saldo_inicial_centavos ?? 0))}"
            placeholder="0,00"
            required
          >
          <span class="form-help">O saldo atual será sempre calculado automaticamente a partir deste valor.</span>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn--secondary" data-modal-cancel>Cancelar</button>
      <button type="submit" form="form-conta-modal" class="btn btn--primary">${isEdit ? 'Salvar' : 'Criar Conta'}</button>
    `,
    onMount(sheet) {
      sheet.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      const form = sheet.querySelector('#form-conta-modal');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const nome = sheet.querySelector('#conta-nome').value;
        const saldoCentavos = parseCurrencyToCents(sheet.querySelector('#conta-saldo-inicial').value);
        if (!Number.isInteger(saldoCentavos)) {
          showToast('Informe um saldo inicial válido.', 'error');
          return;
        }
        try {
          if (isEdit) {
            contasService.editarConta(conta.id, { nome, saldo_inicial_centavos: saldoCentavos });
            showToast('Conta atualizada.', 'success');
          } else {
            contasService.criarConta({ nome, saldo_inicial_centavos: saldoCentavos });
            showToast('Conta criada com sucesso.', 'success');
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

function openEditarFixaModal(fixa, todasContas, appState, onDataChange) {
  const contasDisponiveis = todasContas.filter((c) => c.ativa === 1 || c.id === fixa.conta_id);
  const fimValue = fixa.fim_ano && fixa.fim_mes ? formatCompetenciaInput(fixa.fim_ano, fixa.fim_mes) : '';

  openModal({
    title: 'Editar Movimentação Fixa',
    bodyHtml: `
      <form id="form-fixa-modal" class="form-stack">
        <div class="form-group">
          <label class="form-label" for="fixa-desc">Descrição</label>
          <input type="text" id="fixa-desc" class="form-input" value="${escapeHtml(fixa.descricao)}" required>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="fixa-tipo">Tipo</label>
            <select id="fixa-tipo" class="form-select">
              <option value="saida" ${fixa.tipo === 'saida' ? 'selected' : ''}>Saída</option>
              <option value="entrada" ${fixa.tipo === 'entrada' ? 'selected' : ''}>Entrada</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="fixa-valor">Valor (R$)</label>
            <input type="text" inputmode="decimal" id="fixa-valor" class="form-input" value="${escapeHtml(formatCentsForInput(fixa.valor_centavos))}" required>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="fixa-conta">Conta</label>
          <select id="fixa-conta" class="form-select">
            ${contasDisponiveis
              .map(
                (c) => `<option value="${c.id}" ${c.id === fixa.conta_id ? 'selected' : ''}>
                  ${escapeHtml(c.nome)}${c.ativa ? '' : ' (Arquivada)'}
                </option>`
              )
              .join('')}
          </select>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="fixa-dia">Dia de vencimento</label>
            <input type="number" id="fixa-dia" class="form-input" min="1" max="31" value="${fixa.dia_vencimento}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="fixa-fim">Repetir até (MM/AAAA)</label>
            <input type="text" id="fixa-fim" class="form-input" value="${escapeHtml(fimValue)}" placeholder="Opcional (ex: 12/2028)">
          </div>
        </div>

        <label class="form-check">
          <input type="checkbox" id="fixa-estimado" ${fixa.estimado ? 'checked' : ''}>
          <span class="form-check__text">Valor estimado (*Estimado)</span>
        </label>

        <label class="form-check">
          <input type="checkbox" id="fixa-aplicar-futuros" checked>
          <span class="form-check__text">Atualizar lançamentos não pagos do mês atual e futuros</span>
        </label>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn--secondary" data-modal-cancel>Cancelar</button>
      <button type="submit" form="form-fixa-modal" class="btn btn--primary">Salvar Alterações</button>
    `,
    onMount(sheet) {
      sheet.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      sheet.querySelector('#form-fixa-modal').addEventListener('submit', (e) => {
        e.preventDefault();
        const valorCentavos = parseCurrencyToCents(sheet.querySelector('#fixa-valor').value);
        const fimRaw = sheet.querySelector('#fixa-fim').value.trim();
        let fimParsed = null;
        if (fimRaw) {
          fimParsed = parseMonthYearInput(fimRaw);
          if (!fimParsed) {
            showToast('Use o formato MM/AAAA para "Repetir até" (ex: 02/2028).', 'error');
            return;
          }
        }
        try {
          contasService.editarMovimentacaoFixa(fixa.id, {
            descricao: sheet.querySelector('#fixa-desc').value,
            tipo: sheet.querySelector('#fixa-tipo').value,
            valor_centavos: valorCentavos,
            conta_id: Number(sheet.querySelector('#fixa-conta').value),
            dia_vencimento: Number(sheet.querySelector('#fixa-dia').value),
            estimado: sheet.querySelector('#fixa-estimado').checked,
            fim_ano: fimParsed ? fimParsed.ano : null,
            fim_mes: fimParsed ? fimParsed.mes : null,
            aplicarNaoPagas: sheet.querySelector('#fixa-aplicar-futuros').checked,
            referenciaAno: appState.contasAno,
            referenciaMes: appState.contasMes
          });
          showToast('Movimentação fixa atualizada.', 'success');
          closeModal();
          onDataChange();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });
}
