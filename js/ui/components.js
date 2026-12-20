import { escapeHtml } from '../utils/formatters.js';

let activeModalCleanup = null;

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
  if (typeof activeModalCleanup === 'function') {
    activeModalCleanup();
    activeModalCleanup = null;
  }
}

export function openModal({ title, bodyHtml, footerHtml = '', onMount = null }) {
  closeModal();
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-sheet" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="modal-header">
          <h2 class="modal-title">${escapeHtml(title)}</h2>
          <button type="button" class="modal-close" data-modal-close aria-label="Fechar">&times;</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
      </div>
    </div>
  `;

  const backdrop = root.querySelector('[data-modal-backdrop]');
  const closeBtn = root.querySelector('[data-modal-close]');

  const onKeyDown = (e) => {
    if (e.key === 'Escape') closeModal();
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  closeBtn.addEventListener('click', closeModal);
  document.addEventListener('keydown', onKeyDown);

  activeModalCleanup = () => {
    document.removeEventListener('keydown', onKeyDown);
  };

  const sheet = root.querySelector('.modal-sheet');
  if (typeof onMount === 'function') {
    onMount(sheet, { close: closeModal });
  }
}

export function confirmDialog({
  title,
  message,
  confirmLabel = 'Confirmar',
  confirmVariant = 'primary',
  cancelLabel = 'Cancelar',
  extraHtml = ''
}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      closeModal();
      resolve(val);
    };

    const btnClass = confirmVariant === 'danger' ? 'btn--danger-solid' : `btn--${confirmVariant}`;

    openModal({
      title,
      bodyHtml: `
        <div class="form-stack">
          <p class="text-secondary" style="font-size:0.93rem;">${escapeHtml(message)}</p>
          ${extraHtml}
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn--secondary" data-dialog-cancel>${escapeHtml(cancelLabel)}</button>
        <button type="button" class="btn ${btnClass}" data-dialog-confirm>${escapeHtml(confirmLabel)}</button>
      `,
      onMount(sheet) {
        sheet.querySelector('[data-dialog-cancel]').addEventListener('click', () => finish(false));
        sheet.querySelector('[data-dialog-confirm]').addEventListener('click', () => finish(true));
      }
    });

    const prevCleanup = activeModalCleanup;
    activeModalCleanup = () => {
      if (prevCleanup) prevCleanup();
      if (!settled) {
        settled = true;
        resolve(false);
      }
    };
  });
}

export function showToast(message, type = 'default', durationMs = 3000) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const toast = document.createElement('div');
  toast.className = `toast${type !== 'default' ? ` toast--${type}` : ''}`;
  toast.textContent = message;
  root.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, durationMs);
}
