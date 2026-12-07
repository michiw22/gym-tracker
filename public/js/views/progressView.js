import { api } from '../api.js';
import { renderBarChart, renderLineChart } from '../charts.js';
import { ICONS } from '../icons.js';
import {
  MUSCLE_GROUPS,
  MUSCLE_LABEL_MAP,
  escapeHtml,
  formatDateShort,
  formatNumber,
  formatVolume,
  pluralizePl,
} from '../state.js';

export function createProgressView(ctx) {
  let exercises = [];
  let selectedGroup = '';
  let selectedExerciseId = null;
  let progressData = null;

  async function mount(container, params = {}) {
    container.innerHTML = `<div class="card"><p class="muted">Ładowanie statystyk progresji...</p></div>`;
    try {
      const res = await api.listExercises();
      exercises = res.exercises.sort((a, b) => (b.sessionsCount || 0) - (a.sessionsCount || 0));

      if (params?.exerciseId && exercises.some((e) => e.id === params.exerciseId)) {
        selectedExerciseId = params.exerciseId;
        selectedGroup = '';
      } else if (!selectedExerciseId || !exercises.some((e) => e.id === selectedExerciseId)) {
        selectedExerciseId = exercises[0]?.id || null;
      }

      await loadSelectedProgress();
      render(container);
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="muted">Błąd ładowania progresu: ${escapeHtml(err.message)}</p></div>`;
    }
  }

  async function loadSelectedProgress() {
    if (!selectedExerciseId) {
      progressData = null;
      return;
    }
    progressData = await api.getExerciseProgress(selectedExerciseId);
  }

  function render(container) {
    const filteredExercises = selectedGroup
      ? exercises.filter((e) => e.muscleGroup === selectedGroup)
      : exercises;

    const summary = progressData?.summary;
    const points = progressData?.points || [];

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Progresja</h1>
          <p class="page-subtitle">Szacowane 1RM (wzór Epleya) i objętość treningowa dla wybranego ćwiczenia</p>
        </div>
      </div>

      <div class="stack">
        <div class="chips-row">
          <button type="button" class="chip ${selectedGroup === '' ? 'active' : ''}" data-prog-group="">Wszystkie partie</button>
          ${MUSCLE_GROUPS.map(
            (g) => `
            <button type="button" class="chip ${selectedGroup === g.id ? 'active' : ''}" data-prog-group="${g.id}">
              ${g.label}
            </button>
          `,
          ).join('')}
        </div>

        <div class="field">
          <label class="field-label" for="progress-exercise-select">Wybierz ćwiczenie</label>
          <select id="progress-exercise-select" class="select">
            ${filteredExercises
              .map(
                (ex) => `
              <option value="${escapeHtml(ex.id)}" ${ex.id === selectedExerciseId ? 'selected' : ''}>
                ${escapeHtml(ex.name)} (${MUSCLE_LABEL_MAP[ex.muscleGroup] || ex.muscleGroup})${ex.sessionsCount ? ` — ${pluralizePl(ex.sessionsCount, 'sesja', 'sesje', 'sesji')}` : ''}
              </option>
            `,
              )
              .join('')}
          </select>
        </div>

        ${
          !progressData || points.length === 0
            ? `
          <div class="empty-state">
            <div class="empty-state-icon">${ICONS.chart}</div>
            <h3>Brak danych dla wybranego ćwiczenia</h3>
            <p>Ukończ co najmniej jeden trening z tym ćwiczeniem (z oznaczonymi seriami ✓), aby zobaczyć wykresy e1RM i objętości.</p>
            <button type="button" class="btn btn-primary" id="progress-start-workout">Przejdź do treningu</button>
          </div>
        `
            : `
          <div class="stat-grid cols-4">
            <div class="stat-tile">
              <div class="stat-label">Rekord e1RM</div>
              <div class="stat-value mono">${formatNumber(summary.bestEstimated1RM)}<span class="stat-unit">kg</span></div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Max ciężar</div>
              <div class="stat-value mono">${formatNumber(summary.bestWeightKg)}<span class="stat-unit">kg</span></div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Max objętość</div>
              <div class="stat-value mono">${Math.round(summary.bestSessionVolumeKg).toLocaleString('pl-PL')}<span class="stat-unit">kg</span></div>
            </div>
            <div class="stat-tile">
              <div class="stat-label">Sesje</div>
              <div class="stat-value mono">${summary.sessionsCount}</div>
            </div>
          </div>

          <section class="chart-card">
            <div class="chart-header">
              <h2 class="chart-title">Szacowane 1RM (e1RM)</h2>
              <span class="chart-caption">Max w sesji (kg)</span>
            </div>
            <div id="e1rm-chart-slot"></div>
          </section>

          <section class="chart-card">
            <div class="chart-header">
              <h2 class="chart-title">Objętość treningowa</h2>
              <span class="chart-caption">Suma ciężar × powt. (kg)</span>
            </div>
            <div id="volume-chart-slot"></div>
          </section>

          <section class="card">
            <h2 class="section-title">Historia wyników</h2>
            <table class="data-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Najlepsza seria</th>
                  <th class="num">e1RM</th>
                  <th class="num">Objętość</th>
                </tr>
              </thead>
              <tbody>
                ${[...points]
                  .reverse()
                  .map(
                    (pt) => `
                  <tr>
                    <td class="mono">${formatDateShort(pt.date)}</td>
                    <td class="mono">${pt.topSet ? `${formatNumber(pt.topSet.weightKg)} kg × ${pt.topSet.reps}${pt.topSet.rpe ? ` @${formatNumber(pt.topSet.rpe)}` : ''}` : '—'}</td>
                    <td class="num"><strong>${formatNumber(pt.estimated1RM)} kg</strong></td>
                    <td class="num">${formatVolume(pt.volumeKg)}</td>
                  </tr>
                `,
                  )
                  .join('')}
              </tbody>
            </table>
          </section>
        `
        }
      </div>
    `;

    if (points.length > 0) {
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#f97316';
      const info = getComputedStyle(document.documentElement).getPropertyValue('--info').trim() || '#38bdf8';

      renderLineChart(container.querySelector('#e1rm-chart-slot'), {
        points,
        valueKey: 'estimated1RM',
        unit: 'kg',
        accentColor: accent,
        label: 'Wykres progresji szacowanego 1RM',
      });

      renderBarChart(container.querySelector('#volume-chart-slot'), {
        points,
        valueKey: 'volumeKg',
        unit: 'kg',
        accentColor: info,
        label: 'Wykres objętości treningowej',
      });
    }

    container.querySelector('#progress-start-workout')?.addEventListener('click', () => {
      ctx.navigate('workout');
    });

    container.querySelectorAll('[data-prog-group]').forEach((chip) => {
      chip.addEventListener('click', async () => {
        selectedGroup = chip.dataset.progGroup;
        const pool = selectedGroup
          ? exercises.filter((e) => e.muscleGroup === selectedGroup)
          : exercises;
        if (pool.length > 0 && !pool.some((e) => e.id === selectedExerciseId)) {
          selectedExerciseId = pool[0].id;
          await loadSelectedProgress();
        }
        render(container);
      });
    });

    container.querySelector('#progress-exercise-select')?.addEventListener('change', async (e) => {
      selectedExerciseId = e.target.value;
      try {
        await loadSelectedProgress();
        render(container);
      } catch (err) {
        ctx.toast(err.message, 'error');
      }
    });
  }

  return { mount };
}
