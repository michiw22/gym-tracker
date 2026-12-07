import { api } from '../api.js';
import { ICONS } from '../icons.js';
import {
  MUSCLE_LABEL_MAP,
  calcE1RM,
  escapeHtml,
  formatDateKey,
  formatDateMedium,
  formatDateShort,
  formatDuration,
  formatNumber,
  formatVolume,
  pluralizePl,
} from '../state.js';

const WEEKDAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'];

export function createHistoryView(ctx) {
  let workouts = [];
  let mode = 'list'; // 'list' | 'calendar'
  let currentMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let selectedDateKey = null;

  async function mount(container, params = {}) {
    container.innerHTML = `<div class="card"><p class="muted">Ładowanie historii treningów...</p></div>`;
    try {
      const res = await api.listWorkouts({ status: 'completed' });
      workouts = res.workouts;
      render(container);
      if (params?.workoutId) {
        openWorkoutDetail(container, params.workoutId);
      }
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="muted">Błąd ładowania historii: ${escapeHtml(err.message)}</p></div>`;
    }
  }

  function render(container) {
    const totalVolume = workouts.reduce((sum, w) => sum + (Number(w.totalVolumeKg) || 0), 0);
    const totalSets = workouts.reduce((sum, w) => sum + (Number(w.completedSets) || 0), 0);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Historia treningów</h1>
          <p class="page-subtitle">Przeglądaj ukończone sesje w widoku listy lub kalendarza</p>
        </div>

        <div class="segmented" role="tablist" aria-label="Tryb widoku historii">
          <button type="button" class="segmented-btn ${mode === 'list' ? 'active' : ''}" data-mode="list" id="history-mode-list">Lista</button>
          <button type="button" class="segmented-btn ${mode === 'calendar' ? 'active' : ''}" data-mode="calendar" id="history-mode-calendar">Kalendarz</button>
        </div>
      </div>

      ${
        workouts.length > 0
          ? `
        <div class="stat-grid cols-3" style="margin-bottom: 16px;">
          <div class="stat-tile">
            <div class="stat-label">Treningi</div>
            <div class="stat-value mono">${workouts.length}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-label">Ukończone serie</div>
            <div class="stat-value mono">${totalSets}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-label">Łączna objętość</div>
            <div class="stat-value mono">${Math.round(totalVolume).toLocaleString('pl-PL')}<span class="stat-unit">kg</span></div>
          </div>
        </div>
      `
          : ''
      }

      <div id="history-body">
        ${mode === 'calendar' ? renderCalendarView() : renderListView(workouts)}
      </div>
    `;

    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        render(container);
      });
    });

    bindHistoryInteractions(container);
  }

  function renderListView(items) {
    if (items.length === 0) {
      return `
        <div class="empty-state">
          <div class="empty-state-icon">${ICONS.calendar}</div>
          <h3>Brak ukończonych treningów</h3>
          <p>Gdy zakończysz swoją pierwszą sesję w zakładce Trening, pojawi się tutaj wraz ze statystykami.</p>
          <button type="button" class="btn btn-primary" id="empty-goto-workout">Przejdź do treningu</button>
        </div>
      `;
    }

    return `
      <div class="stack">
        ${items
          .map(
            (w) => `
          <button type="button" class="workout-list-item" data-workout-id="${escapeHtml(w.id)}">
            <div class="workout-list-top">
              <div>
                <div class="workout-list-title">${escapeHtml(w.name)}</div>
                <div class="workout-list-date">${formatDateMedium(w.startedAt)}</div>
              </div>
              <span class="tag mono">${formatDuration(w.durationSeconds)}</span>
            </div>

            <div class="workout-list-metrics">
              <span class="mono"><strong>${w.exercisesCount}</strong> ćw.</span>
              <span class="mono"><strong>${pluralizePl(w.completedSets, 'seria', 'serie', 'serii')}</strong></span>
              <span class="mono"><strong>${formatVolume(w.totalVolumeKg)}</strong></span>
            </div>

            ${
              w.exerciseNames.length > 0
                ? `<div class="workout-list-exercises">${escapeHtml(w.exerciseNames.join(' · '))}</div>`
                : ''
            }
          </button>
        `,
          )
          .join('')}
      </div>
    `;
  }

  function renderCalendarView() {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const monthLabel = currentMonth.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });

    const byDate = new Map();
    for (const w of workouts) {
      const key = formatDateKey(new Date(w.startedAt));
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(w);
    }

    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // poniedziałek = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    const todayKey = formatDateKey(new Date());

    const cells = [];
    for (let i = 0; i < totalCells; i++) {
      const d = new Date(year, month, 1 - startOffset + i);
      const key = formatDateKey(d);
      const inCurrentMonth = d.getMonth() === month;
      const dayWorkouts = byDate.get(key) || [];
      const isSelected = selectedDateKey === key;
      const isToday = key === todayKey;

      cells.push(`
        <button
          type="button"
          class="calendar-day ${inCurrentMonth ? '' : 'outside'} ${isToday ? 'today' : ''} ${dayWorkouts.length > 0 ? 'has-workout' : ''} ${isSelected ? 'selected' : ''}"
          data-cal-date="${key}"
          aria-label="${d.toLocaleDateString('pl-PL')} (${pluralizePl(dayWorkouts.length, 'trening', 'treningi', 'treningów')})"
        >
          <span class="mono">${d.getDate()}</span>
          ${dayWorkouts.length > 0 ? `<span class="calendar-dot"></span>` : ''}
        </button>
      `);
    }

    const activeDayItems = selectedDateKey ? byDate.get(selectedDateKey) || [] : [];

    return `
      <div class="stack">
        <div class="calendar-card">
          <div class="calendar-header">
            <button type="button" class="icon-btn" id="cal-prev-month" aria-label="Poprzedni miesiąc">${ICONS.chevronLeft}</button>
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="calendar-month-label">${escapeHtml(monthLabel)}</span>
              <button type="button" class="btn btn-ghost btn-sm" id="cal-today-btn">Dziś</button>
            </div>
            <button type="button" class="icon-btn" id="cal-next-month" aria-label="Następny miesiąc">${ICONS.chevronRight}</button>
          </div>

          <div class="calendar-grid">
            ${WEEKDAYS.map((d) => `<div class="calendar-weekday">${d}</div>`).join('')}
            ${cells.join('')}
          </div>
        </div>

        <div>
          <h2 class="section-title">
            ${
              selectedDateKey
                ? `Treningi w dniu ${formatDateShort(`${selectedDateKey}T12:00:00`)}`
                : 'Wybierz dzień w kalendarzu'
            }
          </h2>
          ${
            selectedDateKey
              ? activeDayItems.length > 0
                ? renderListView(activeDayItems)
                : `<div class="card"><p class="muted small" style="margin:0;">Brak zarejestrowanych treningów tego dnia.</p></div>`
              : `<div class="card"><p class="muted small" style="margin:0;">Podświetlone dni oznaczają ukończone treningi. Kliknij wybrany dzień, aby zobaczyć szczegóły.</p></div>`
          }
        </div>
      </div>
    `;
  }

  function bindHistoryInteractions(container) {
    container.querySelector('#empty-goto-workout')?.addEventListener('click', () => {
      ctx.navigate('workout');
    });

    container.querySelector('#cal-prev-month')?.addEventListener('click', () => {
      currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1);
      render(container);
    });

    container.querySelector('#cal-next-month')?.addEventListener('click', () => {
      currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
      render(container);
    });

    container.querySelector('#cal-today-btn')?.addEventListener('click', () => {
      const now = new Date();
      currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      selectedDateKey = formatDateKey(now);
      render(container);
    });

    container.querySelectorAll('[data-cal-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDateKey = btn.dataset.calDate;
        render(container);
      });
    });

    container.querySelectorAll('[data-workout-id]').forEach((btn) => {
      btn.addEventListener('click', () => openWorkoutDetail(container, btn.dataset.workoutId));
    });
  }

  async function openWorkoutDetail(container, workoutId) {
    try {
      const { workout } = await api.getWorkout(workoutId);

      const exercisesHtml =
        workout.exercises.length === 0
          ? `<p class="muted small">Brak ćwiczeń w tym treningu.</p>`
          : workout.exercises
              .map(
                (ex) => `
            <div class="card" style="padding: 12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                <div>
                  <strong style="font-size:14.5px;">${escapeHtml(ex.exerciseName)}</strong>
                  <span class="tag" style="margin-left:6px;">${escapeHtml(MUSCLE_LABEL_MAP[ex.muscleGroup] || ex.muscleGroup)}</span>
                </div>
                <span class="mono small muted">${formatVolume(ex.volumeKg)}</span>
              </div>
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Seria</th>
                    <th class="num">Ciężar</th>
                    <th class="num">Powt.</th>
                    <th class="num">RPE</th>
                    <th class="num">e1RM</th>
                  </tr>
                </thead>
                <tbody>
                  ${ex.sets
                    .map((s) => {
                      const e1rm = s.isCompleted ? calcE1RM(s.weightKg, s.reps) : 0;
                      return `
                      <tr style="${s.isCompleted ? '' : 'opacity:0.5;'}">
                        <td class="mono">${s.setNumber}${s.isCompleted ? '' : ' (nieuk.)'}</td>
                        <td class="num">${formatNumber(s.weightKg)} kg</td>
                        <td class="num">${s.reps}</td>
                        <td class="num">${s.rpe !== null ? formatNumber(s.rpe) : '—'}</td>
                        <td class="num">${e1rm ? `${formatNumber(e1rm)} kg` : '—'}</td>
                      </tr>
                    `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          `,
              )
              .join('');

      ctx.openModal({
        title: workout.name,
        bodyHtml: `
          <div class="stack" style="gap: 12px;">
            <div class="workout-list-metrics">
              <span>${formatDateMedium(workout.startedAt)}</span>
              <span class="mono">Czas: <strong>${formatDuration(workout.durationSeconds)}</strong></span>
              <span class="mono">Objętość: <strong>${formatVolume(workout.totalVolumeKg)}</strong></span>
            </div>
            ${workout.notes ? `<div class="card" style="padding:10px 12px;"><p class="small" style="margin:0;">${escapeHtml(workout.notes)}</p></div>` : ''}
            ${exercisesHtml}
          </div>
        `,
        footerHtml: `
          <button type="button" class="btn btn-danger-ghost btn-sm" id="delete-history-workout">
            ${ICONS.trash} Usuń trening
          </button>
          <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Zamknij</button>
        `,
        onMount(modalEl) {
          modalEl.querySelector('#delete-history-workout')?.addEventListener('click', async () => {
            try {
              await api.deleteWorkout(workout.id);
              ctx.closeModal();
              ctx.toast('Usunięto trening z historii.');
              mount(container);
            } catch (err) {
              ctx.toast(err.message, 'error');
            }
          });
        },
      });
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  }

  return { mount };
}
