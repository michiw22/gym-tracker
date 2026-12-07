import { ICONS } from './icons.js';
import { playRestFinishedSound, primeAudioContext } from './sound.js';
import { REST_PRESETS } from './state.js';

export function createRestTimer({ rootEl, headerBtnEl, headerLabelEl, getSettings, onToggleSound, onNotify }) {
  let visible = false;
  let totalSeconds = getSettings().defaultRestSeconds || 90;
  let remainingMs = totalSeconds * 1000;
  let endTimestamp = null;
  let status = 'idle'; // 'idle' | 'running' | 'paused' | 'finished'
  let intervalId = null;

  function formatClock(ms) {
    const secs = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function clearTicker() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  function tick() {
    if (status !== 'running' || endTimestamp === null) return;
    const left = endTimestamp - Date.now();
    if (left <= 0) {
      remainingMs = 0;
      endTimestamp = null;
      status = 'finished';
      clearTicker();
      if (getSettings().soundEnabled) {
        playRestFinishedSound();
      }
      onNotify?.('Koniec przerwy! Czas na kolejną serię.', 'success');
      render();
      return;
    }
    remainingMs = left;
    updateReadoutOnly();
  }

  function start(seconds = totalSeconds) {
    primeAudioContext();
    totalSeconds = Math.max(5, Math.round(seconds));
    remainingMs = totalSeconds * 1000;
    endTimestamp = Date.now() + remainingMs;
    status = 'running';
    visible = true;
    clearTicker();
    intervalId = setInterval(tick, 150);
    render();
  }

  function pauseOrResume() {
    primeAudioContext();
    if (status === 'running') {
      remainingMs = Math.max(0, endTimestamp - Date.now());
      endTimestamp = null;
      status = 'paused';
      clearTicker();
    } else if (status === 'paused' && remainingMs > 0) {
      endTimestamp = Date.now() + remainingMs;
      status = 'running';
      clearTicker();
      intervalId = setInterval(tick, 150);
    } else {
      start(totalSeconds);
      return;
    }
    render();
  }

  function adjust(deltaSeconds) {
    const deltaMs = deltaSeconds * 1000;
    if (status === 'running' && endTimestamp !== null) {
      const nextLeft = Math.max(1000, endTimestamp - Date.now() + deltaMs);
      endTimestamp = Date.now() + nextLeft;
      remainingMs = nextLeft;
      totalSeconds = Math.max(totalSeconds, Math.ceil(nextLeft / 1000));
    } else {
      const baseMs = status === 'finished' ? 0 : remainingMs;
      const nextLeft = Math.max(15000, baseMs + deltaMs);
      remainingMs = nextLeft;
      totalSeconds = Math.max(15, Math.ceil(nextLeft / 1000));
      if (status === 'finished') {
        status = 'paused';
      }
    }
    render();
  }

  function reset() {
    clearTicker();
    endTimestamp = null;
    totalSeconds = getSettings().defaultRestSeconds || 90;
    remainingMs = totalSeconds * 1000;
    status = 'idle';
    render();
  }

  function open() {
    visible = true;
    if (status === 'idle') {
      totalSeconds = getSettings().defaultRestSeconds || 90;
      remainingMs = totalSeconds * 1000;
    }
    render();
  }

  function close() {
    visible = false;
    if (status === 'finished') {
      status = 'idle';
      remainingMs = totalSeconds * 1000;
    }
    render();
  }

  function toggleOpen() {
    if (visible) {
      close();
    } else {
      open();
    }
  }

  function updateHeaderBadge() {
    headerBtnEl.classList.toggle('timer-running', status === 'running');
    headerBtnEl.classList.toggle('timer-done', status === 'finished');
    if (status === 'running' || status === 'paused') {
      headerLabelEl.textContent = formatClock(remainingMs);
    } else if (status === 'finished') {
      headerLabelEl.textContent = 'Gotowe!';
    } else {
      headerLabelEl.textContent = 'Stoper';
    }
  }

  function updateReadoutOnly() {
    updateHeaderBadge();
    const clockEl = rootEl.querySelector('#rest-timer-clock');
    const fillEl = rootEl.querySelector('#rest-timer-fill');
    if (clockEl) {
      clockEl.textContent = formatClock(remainingMs);
    }
    if (fillEl) {
      const pct = totalSeconds > 0 ? Math.max(0, Math.min(100, (remainingMs / (totalSeconds * 1000)) * 100)) : 0;
      fillEl.style.width = `${pct}%`;
    }
  }

  function render() {
    updateHeaderBadge();

    if (!visible) {
      rootEl.classList.add('hidden');
      rootEl.innerHTML = '';
      return;
    }

    rootEl.classList.remove('hidden');
    const soundEnabled = getSettings().soundEnabled;
    const pct =
      status === 'finished'
        ? 100
        : totalSeconds > 0
          ? Math.max(0, Math.min(100, (remainingMs / (totalSeconds * 1000)) * 100))
          : 0;

    const statusText =
      status === 'running'
        ? 'Przerwa w toku'
        : status === 'paused'
          ? 'Wstrzymano'
          : status === 'finished'
            ? 'Koniec przerwy!'
            : 'Wybierz czas przerwy';

    rootEl.innerHTML = `
      <div class="rest-timer-card ${status === 'finished' ? 'finished' : ''}">
        <div class="rest-timer-progress-track">
          <div id="rest-timer-fill" class="rest-timer-progress-fill" style="width: ${pct}%"></div>
        </div>
        <div class="rest-timer-body">
          <div class="rest-timer-top">
            <div class="rest-timer-readout">
              <span id="rest-timer-clock" class="rest-timer-clock mono">${formatClock(remainingMs)}</span>
              <span class="rest-timer-status">${statusText}</span>
            </div>
            <div class="rest-timer-controls">
              <button type="button" class="icon-btn" data-action="sound" title="${soundEnabled ? 'Wycisz dźwięk' : 'Włącz dźwięk'}" aria-label="Przełącz dźwięk stopera">
                ${soundEnabled ? ICONS.volumeOn : ICONS.volumeOff}
              </button>
              <button type="button" class="icon-btn" data-action="close" title="Ukryj stoper" aria-label="Ukryj stoper">
                ${ICONS.close}
              </button>
            </div>
          </div>

          <div class="rest-presets">
            ${REST_PRESETS.map(
              (sec) => `
              <button type="button" class="preset-btn mono ${totalSeconds === sec ? 'active' : ''}" data-preset="${sec}">
                ${sec}s
              </button>
            `,
            ).join('')}
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr 1.4fr; gap: 6px;">
            <button type="button" class="btn btn-secondary btn-sm mono" data-action="minus">-15s</button>
            <button type="button" class="btn btn-secondary btn-sm mono" data-action="plus">+15s</button>
            <button type="button" class="btn ${status === 'running' ? 'btn-secondary' : 'btn-primary'} btn-sm" data-action="toggle">
              ${status === 'running' ? `${ICONS.pause} Pauza` : `${ICONS.play} ${status === 'paused' ? 'Wznów' : 'Start'}`}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  rootEl.addEventListener('click', (event) => {
    const presetBtn = event.target.closest('[data-preset]');
    if (presetBtn) {
      start(Number(presetBtn.dataset.preset));
      return;
    }
    const actionBtn = event.target.closest('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.dataset.action;
    if (action === 'toggle') pauseOrResume();
    else if (action === 'minus') adjust(-15);
    else if (action === 'plus') adjust(15);
    else if (action === 'close') close();
    else if (action === 'sound') {
      onToggleSound?.();
      render();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && status === 'running') {
      tick();
    }
  });

  headerBtnEl.addEventListener('click', toggleOpen);
  updateHeaderBadge();

  return {
    start,
    open,
    close,
    reset,
    render,
    getStatus: () => status,
  };
}
