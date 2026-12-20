import { sqliteService } from './db/sqlite-service.js';
import { getCurrentYearMonth } from './utils/date-utils.js';
import { renderContasView } from './ui/render-contas.js';
import { renderEscalaView } from './ui/render-escala.js';
import { renderPerfilView } from './ui/render-perfil.js';
import { showToast } from './ui/components.js';

const nowYM = getCurrentYearMonth();

const appState = {
  activeTab: 'contas',
  contasAno: nowYM.ano,
  contasMes: nowYM.mes,
  emAbertoOpen: false,
  escalaAno: nowYM.ano,
  escalaMes: nowYM.mes,
  escalaMode: 'calendario',
  escalaAlunoFiltro: '',
  escalaTabelaTipo: 'todos',
  escalaApenasNaoPagas: false
};

const views = {
  contas: document.getElementById('view-contas'),
  escala: document.getElementById('view-escala'),
  perfil: document.getElementById('view-perfil')
};

function renderActiveView() {
  Object.entries(views).forEach(([tab, el]) => {
    const isActive = tab === appState.activeTab;
    el.hidden = !isActive;
    el.classList.toggle('active', isActive);
  });

  document.querySelectorAll('.bottom-bar__item').forEach((btn) => {
    const isActive = btn.dataset.tab === appState.activeTab;
    btn.classList.toggle('active', isActive);
    if (isActive) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  if (appState.activeTab === 'contas') {
    renderContasView(views.contas, appState, renderActiveView);
  } else if (appState.activeTab === 'escala') {
    renderEscalaView(views.escala, appState, renderActiveView);
  } else if (appState.activeTab === 'perfil') {
    renderPerfilView(views.perfil, appState, renderActiveView);
  }
}

function bindNavigation() {
  document.querySelectorAll('.bottom-bar__item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      if (targetTab && views[targetTab]) {
        appState.activeTab = targetTab;
        window.scrollTo({ top: 0, behavior: 'instant' });
        renderActiveView();
      }
    });
  });
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch (err) {
    console.warn('Service Worker não pôde ser registrado:', err);
  }
}

async function bootstrap() {
  bindNavigation();
  registerServiceWorker();

  try {
    await sqliteService.init();
    renderActiveView();
  } catch (err) {
    console.error('Erro ao inicializar banco de dados:', err);
    views.contas.innerHTML = `
      <div class="loading-state">
        <p style="font-weight:700;color:var(--expense);">Erro ao inicializar o SQLite local</p>
        <p class="form-help">${err.message || 'Verifique se os arquivos em assets/lib/ estão acessíveis.'}</p>
      </div>
    `;
    showToast('Falha ao inicializar banco SQLite.', 'error', 5000);
  }
}

bootstrap();
