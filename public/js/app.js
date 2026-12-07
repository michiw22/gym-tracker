import { ICONS } from './icons.js';
import { escapeHtml, loadSettings, saveSettings } from './state.js';
import { createRestTimer } from './timer.js';
import { createExercisesView } from './views/exercisesView.js';
import { createHistoryView } from './views/historyView.js';
import { createProgressView } from './views/progressView.js';
import { createSettingsView } from './views/settingsView.js';
import { createWorkoutView } from './views/workoutView.js';

const mainEl = document.getElementById('main-content');
const modalRootEl = document.getElementById('modal-root');
const toastRootEl = document.getElementById('toast-root');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const headerTimerBtn = document.getElementById('header-timer-btn');
const headerTimerLabel = document.getElementById('header-timer-label');
const restTimerRoot = document.getElementById('rest-timer-root');

let settings = loadSettings();
let currentTab = 'workout';
let currentViewInstance = null;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'light' ? '#f4f6f9' : '#0d0f13');
  }
  themeToggleBtn.innerHTML = theme === 'dark' ? ICONS.sun : ICONS.moon;
  if (typeof window !== 'undefined' && window.GymNative && typeof window.GymNative.setSystemBarsTheme === 'function') {
    try {
      window.GymNative.setSystemBarsTheme(theme);
    } catch {
      // ignore native bridge errors
    }
  }
}

function updateSettings(patch) {
  settings = { ...settings, ...patch };
  saveSettings(settings);
  applyTheme(settings.theme);
  timer.render();
}

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  toastRootEl.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 180ms ease';
    setTimeout(() => el.remove(), 200);
  }, 3200);
}

function closeModal() {
  modalRootEl.classList.add('hidden');
  modalRootEl.innerHTML = '';
  document.body.style.overflow = '';
}

function openModal({ title, bodyHtml, footerHtml = '', onMount }) {
  modalRootEl.innerHTML = `
    <div class="modal-panel" role="document">
      <div class="modal-header">
        <h2 class="modal-title">${escapeHtml(title)}</h2>
        <button type="button" class="icon-btn" data-modal-close aria-label="Zamknij okno">
          ${ICONS.close}
        </button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;
  modalRootEl.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  modalRootEl.querySelectorAll('[data-modal-close]').forEach((btn) => {
    btn.addEventListener('click', closeModal);
  });

  onMount?.(modalRootEl);
}

modalRootEl.addEventListener('click', (e) => {
  if (e.target === modalRootEl) {
    closeModal();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modalRootEl.classList.contains('hidden')) {
    closeModal();
  }
});

const timer = createRestTimer({
  rootEl: restTimerRoot,
  headerBtnEl: headerTimerBtn,
  headerLabelEl: headerTimerLabel,
  getSettings: () => settings,
  onToggleSound: () => updateSettings({ soundEnabled: !settings.soundEnabled }),
  onNotify: toast,
});

const ctx = {
  getSettings: () => settings,
  updateSettings,
  toast,
  openModal,
  closeModal,
  timer,
  navigate,
};

const views = {
  workout: createWorkoutView(ctx),
  history: createHistoryView(ctx),
  progress: createProgressView(ctx),
  exercises: createExercisesView(ctx),
  settings: createSettingsView(ctx),
};

function updateNavActive(tab) {
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    const isActive = btn.dataset.tab === tab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-current', isActive ? 'page' : 'false');
  });
}

function navigate(tab, params = {}) {
  if (!views[tab]) tab = 'workout';
  if (currentViewInstance?.unmount) {
    currentViewInstance.unmount();
  }
  currentTab = tab;
  currentViewInstance = views[tab];
  updateNavActive(tab);
  window.scrollTo({ top: 0, behavior: 'instant' });
  currentViewInstance.mount(mainEl, params);
}

// Wypełnij ikony dolnej nawigacji
document.querySelectorAll('.bottom-nav [data-icon]').forEach((el) => {
  const icon = ICONS[el.dataset.icon];
  if (icon) el.innerHTML = icon;
});

document.querySelectorAll('[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => navigate(btn.dataset.tab));
});

themeToggleBtn.addEventListener('click', () => {
  updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
});

// Obsługa przycisku Wstecz oraz powiadomień z natywnego APK Androida
window.__gymHandleBack = () => {
  if (!modalRootEl.classList.contains('hidden')) {
    closeModal();
    return true;
  }
  if (currentTab !== 'workout') {
    navigate('workout');
    return true;
  }
  return false;
};

window.__onNativeBackupExported = (ok, message) => {
  toast(message || (ok ? 'Zapisano kopię zapasową JSON.' : 'Nie udało się zapisać kopii.'), ok ? 'success' : 'error');
};

applyTheme(settings.theme);
navigate(currentTab);

