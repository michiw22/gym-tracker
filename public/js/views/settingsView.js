import { api } from '../api.js';
import { ICONS } from '../icons.js';
import { playRestFinishedSound, primeAudioContext } from '../sound.js';
import { REST_PRESETS, escapeHtml } from '../state.js';

export function createSettingsView(ctx) {
  let pendingImportData = null;
  let pendingFileName = '';

  async function mount(container) {
    render(container);
  }

  function render(container) {
    const settings = ctx.getSettings();

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Kopia zapasowa i opcje</h1>
          <p class="page-subtitle">Eksport/import bazy SQLite w formacie JSON oraz ustawienia stopera</p>
        </div>
      </div>

      <div class="stack">
        <section class="card">
          <h2 class="section-title">Kopia zapasowa (JSON)</h2>
          <p class="muted small" style="margin: 0 0 14px;">
            Wszystkie Twoje treningi, serie i własne ćwiczenia są zapisywane lokalnie w bazie SQLite. Możesz w każdej chwili pobrać pełną kopię JSON lub odtworzyć bazę z pliku.
          </p>

          <div style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom: 16px;">
            <a href="/api/backup/export" download class="btn btn-primary" id="export-backup-btn">
              ${ICONS.download} Eksportuj kopię JSON
            </a>
            <label for="import-backup-input" class="btn btn-secondary" style="cursor:pointer;">
              ${ICONS.upload} Wybierz plik do importu
            </label>
            <input type="file" id="import-backup-input" accept="application/json,.json" class="hidden" />
          </div>

          ${
            pendingImportData
              ? `
            <div class="card" style="background: var(--bg-surface-2); padding: 14px;">
              <div style="font-weight:700; margin-bottom:6px;">Gotowe do importu: ${escapeHtml(pendingFileName)}</div>
              <div class="small muted" style="margin-bottom:12px;">
                Plik zawiera:
                <strong class="mono">${pendingImportData.data.exercises.length}</strong> ćwiczeń,
                <strong class="mono">${pendingImportData.data.workouts.length}</strong> treningów,
                <strong class="mono">${pendingImportData.data.workoutSets.length}</strong> serii.
                <br/>Uwaga: import atomowo zastąpi obecne dane w lokalnej bazie SQLite.
              </div>
              <div style="display:flex; gap:8px;">
                <button type="button" class="btn btn-primary btn-sm" id="confirm-import-btn">Odtwórz z kopii</button>
                <button type="button" class="btn btn-ghost btn-sm" id="cancel-import-btn">Anuluj</button>
              </div>
            </div>
          `
              : ''
          }
        </section>

        <section class="card">
          <h2 class="section-title">Stoper przerwy</h2>

          <div class="setting-row">
            <div>
              <div class="setting-title">Domyślny czas przerwy</div>
              <div class="setting-desc">Używany przy automatycznym starcie po ukończeniu serii</div>
            </div>
            <div style="display:flex; gap:6px;">
              ${REST_PRESETS.map(
                (sec) => `
                <button
                  type="button"
                  class="preset-btn mono ${settings.defaultRestSeconds === sec ? 'active' : ''}"
                  data-default-rest="${sec}"
                  style="padding: 0 10px;"
                >
                  ${sec}s
                </button>
              `,
              ).join('')}
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-title">Auto-start stopera</div>
              <div class="setting-desc">Automatycznie uruchamiaj odliczanie po odhaczeniu serii (✓)</div>
            </div>
            <button
              type="button"
              id="toggle-auto-timer"
              class="toggle ${settings.autoStartTimer ? 'on' : ''}"
              role="switch"
              aria-checked="${settings.autoStartTimer ? 'true' : 'false'}"
              aria-label="Automatyczne uruchamianie stopera"
            ></button>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-title">Powiadomienie dźwiękowe</div>
              <div class="setting-desc">Sygnał Web Audio API po zakończeniu przerwy</div>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="test-sound-btn">Testuj</button>
              <button
                type="button"
                id="toggle-sound"
                class="toggle ${settings.soundEnabled ? 'on' : ''}"
                role="switch"
                aria-checked="${settings.soundEnabled ? 'true' : 'false'}"
                aria-label="Dźwięk stopera"
              ></button>
            </div>
          </div>
        </section>

        <section class="card">
          <h2 class="section-title">Wygląd</h2>
          <div class="setting-row">
            <div>
              <div class="setting-title">Motyw interfejsu</div>
              <div class="setting-desc">Ciemny motyw o wysokim kontraście lub jasny motyw dzienny</div>
            </div>
            <div class="segmented">
              <button type="button" class="segmented-btn ${settings.theme === 'dark' ? 'active' : ''}" data-set-theme="dark">Ciemny</button>
              <button type="button" class="segmented-btn ${settings.theme === 'light' ? 'active' : ''}" data-set-theme="light">Jasny</button>
            </div>
          </div>
        </section>
      </div>
    `;

    // Eksport pliku JSON w natywnym APK (Storage Access Framework)
    container.querySelector('#export-backup-btn')?.addEventListener('click', (e) => {
      if (typeof window !== 'undefined' && window.GymNative && typeof window.GymNative.exportBackup === 'function') {
        e.preventDefault();
        window.GymNative.exportBackup();
      }
    });

    // Import pliku JSON
    container.querySelector('#import-backup-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (
          !parsed ||
          parsed.schemaVersion !== 1 ||
          !parsed.data ||
          !Array.isArray(parsed.data.exercises) ||
          !Array.isArray(parsed.data.workouts) ||
          !Array.isArray(parsed.data.workoutSets)
        ) {
          throw new Error('Wybrany plik nie jest poprawną kopią zapasową Gym Tracker (wersja 1).');
        }
        pendingImportData = parsed;
        pendingFileName = file.name;
        render(container);
      } catch (err) {
        pendingImportData = null;
        pendingFileName = '';
        ctx.toast(err.message || 'Nie udało się odczytać pliku JSON.', 'error');
      }
    });

    container.querySelector('#cancel-import-btn')?.addEventListener('click', () => {
      pendingImportData = null;
      pendingFileName = '';
      render(container);
    });

    container.querySelector('#confirm-import-btn')?.addEventListener('click', async () => {
      if (!pendingImportData) return;
      try {
        const res = await api.importBackup(pendingImportData);
        pendingImportData = null;
        pendingFileName = '';
        ctx.toast(
          `Zaimportowano kopię: ${res.imported.workouts} treningów, ${res.imported.workoutSets} serii.`,
          'success',
        );
        render(container);
      } catch (err) {
        ctx.toast(err.message, 'error');
      }
    });

    container.querySelectorAll('[data-default-rest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.updateSettings({ defaultRestSeconds: Number(btn.dataset.defaultRest) });
        render(container);
      });
    });

    container.querySelector('#toggle-auto-timer')?.addEventListener('click', () => {
      ctx.updateSettings({ autoStartTimer: !ctx.getSettings().autoStartTimer });
      render(container);
    });

    container.querySelector('#toggle-sound')?.addEventListener('click', () => {
      ctx.updateSettings({ soundEnabled: !ctx.getSettings().soundEnabled });
      render(container);
    });

    container.querySelector('#test-sound-btn')?.addEventListener('click', () => {
      primeAudioContext();
      playRestFinishedSound();
    });

    container.querySelectorAll('[data-set-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.updateSettings({ theme: btn.dataset.setTheme });
        render(container);
      });
    });
  }

  return { mount };
}
