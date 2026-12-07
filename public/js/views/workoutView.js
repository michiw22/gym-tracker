import { api } from '../api.js';
import { ICONS } from '../icons.js';
import {
  MUSCLE_GROUPS,
  MUSCLE_LABEL_MAP,
  escapeHtml,
  formatDateShort,
  formatDuration,
  formatNumber,
  formatVolume,
  pluralizePl,
} from '../state.js';

export function createWorkoutView(ctx) {
  let activeWorkout = null;
  let recentCompleted = [];
  let elapsedTicker = null;
  const saveTimers = new Map();

  function stopTicker() {
    if (elapsedTicker) {
      clearInterval(elapsedTicker);
      elapsedTicker = null;
    }
  }

  function startTicker(container) {
    stopTicker();
    if (!activeWorkout) return;
    elapsedTicker = setInterval(() => {
      const el = container.querySelector('#active-workout-duration');
      if (!el || !activeWorkout) {
        stopTicker();
        return;
      }
      const secs = Math.max(0, Math.floor((Date.now() - Date.parse(activeWorkout.startedAt)) / 1000));
      el.textContent = formatDuration(secs);
    }, 1000);
  }

  async function mount(container) {
    stopTicker();
    container.innerHTML = `<div class="card"><p class="muted">Ładowanie treningu...</p></div>`;
    try {
      const [activeRes, historyRes] = await Promise.all([
        api.getActiveWorkout(),
        api.listWorkouts({ status: 'completed' }),
      ]);
      activeWorkout = activeRes.workout;
      recentCompleted = historyRes.workouts.slice(0, 3);
      render(container);
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="muted">Nie udało się wczytać danych: ${escapeHtml(err.message)}</p></div>`;
    }
  }

  function recalculateLocalTotals(container) {
    if (!activeWorkout) return;
    let totalSets = 0;
    let completedSets = 0;
    let totalVolume = 0;

    for (const ex of activeWorkout.exercises) {
      let exVol = 0;
      for (const s of ex.sets) {
        totalSets += 1;
        if (s.isCompleted) {
          completedSets += 1;
          exVol += (Number(s.weightKg) || 0) * (Number(s.reps) || 0);
        }
      }
      ex.volumeKg = Math.round(exVol * 10) / 10;
      totalVolume += exVol;

      const exVolEl = container.querySelector(`[data-ex-volume="${CSS.escape(ex.id)}"]`);
      if (exVolEl) {
        exVolEl.textContent = `Objętość: ${formatVolume(ex.volumeKg)}`;
      }
    }

    activeWorkout.totalSets = totalSets;
    activeWorkout.completedSets = completedSets;
    activeWorkout.totalVolumeKg = Math.round(totalVolume * 10) / 10;

    const setsEl = container.querySelector('#active-sets-count');
    const volEl = container.querySelector('#active-volume-total');
    if (setsEl) setsEl.textContent = `${completedSets}/${totalSets}`;
    if (volEl) volEl.textContent = formatVolume(activeWorkout.totalVolumeKg);
  }

  function render(container) {
    stopTicker();

    if (!activeWorkout) {
      renderStartScreen(container);
      return;
    }

    const elapsedSecs = Math.max(0, Math.floor((Date.now() - Date.parse(activeWorkout.startedAt)) / 1000));

    container.innerHTML = `
      <section class="workout-bar">
        <div class="workout-bar-top">
          <input
            type="text"
            id="workout-name-input"
            class="workout-name-input"
            value="${escapeHtml(activeWorkout.name)}"
            aria-label="Nazwa treningu"
            maxlength="100"
          />
          <button type="button" id="finish-workout-btn" class="btn btn-success btn-sm">
            ${ICONS.check} Zakończ
          </button>
        </div>

        <div class="workout-meta-strip">
          <span class="workout-meta-item">
            ${ICONS.clock}
            <strong id="active-workout-duration" class="mono">${formatDuration(elapsedSecs)}</strong>
          </span>
          <span class="workout-meta-item">
            Serie: <strong id="active-sets-count" class="mono">${activeWorkout.completedSets}/${activeWorkout.totalSets}</strong>
          </span>
          <span class="workout-meta-item">
            Objętość: <strong id="active-volume-total" class="mono">${formatVolume(activeWorkout.totalVolumeKg)}</strong>
          </span>
        </div>
      </section>

      <div id="workout-exercises-list" class="stack">
        ${
          activeWorkout.exercises.length === 0
            ? `
          <div class="empty-state">
            <div class="empty-state-icon">${ICONS.dumbbell}</div>
            <h3>Dodaj pierwsze ćwiczenie</h3>
            <p>Wybierz ćwiczenie z bazy lub utwórz własne, aby rozpocząć zapisywanie serii.</p>
            <button type="button" class="btn btn-primary" data-action="open-picker">
              ${ICONS.plus} Dodaj ćwiczenie
            </button>
          </div>
        `
            : activeWorkout.exercises.map(renderExerciseCard).join('')
        }
      </div>

      ${
        activeWorkout.exercises.length > 0
          ? `
        <div class="workout-footer-actions">
          <button type="button" id="add-exercise-btn" class="btn btn-primary" data-action="open-picker">
            ${ICONS.plus} Dodaj ćwiczenie
          </button>
          <button type="button" id="cancel-workout-btn" class="btn btn-danger-ghost">
            ${ICONS.trash} Anuluj trening
          </button>
        </div>
      `
          : `
        <div style="margin-top: 14px;">
          <button type="button" id="cancel-workout-btn" class="btn btn-danger-ghost btn-block">
            ${ICONS.trash} Anuluj trening
          </button>
        </div>
      `
      }
    `;

    bindActiveEvents(container);
    startTicker(container);
  }

  function renderStartScreen(container) {
    const defaultName = suggestWorkoutName();
    container.innerHTML = `
      <section class="workout-hero">
        <h1>Gotowy na trening?</h1>
        <p>Rozpocznij nową sesję, rejestruj ciężar, powtórzenia oraz RPE i korzystaj z podglądu poprzednich wyników na żywo.</p>
        <form id="start-workout-form" class="quick-start-form">
          <input
            type="text"
            id="new-workout-name"
            class="input"
            placeholder="Nazwa treningu, np. Push A, FBW..."
            value="${escapeHtml(defaultName)}"
            maxlength="100"
          />
          <button type="submit" id="start-workout-btn" class="btn btn-primary">
            ${ICONS.plus} Rozpocznij trening
          </button>
        </form>
      </section>

      ${
        recentCompleted.length > 0
          ? `
        <section style="margin-top: 22px;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
            <h2 class="section-title" style="margin:0;">Ostatnie treningi</h2>
            <button type="button" class="btn btn-ghost btn-sm" id="goto-history-btn">Zobacz wszystkie</button>
          </div>
          <div class="stack">
            ${recentCompleted
              .map(
                (w) => `
              <button type="button" class="workout-list-item" data-open-history-id="${escapeHtml(w.id)}">
                <div class="workout-list-top">
                  <span class="workout-list-title">${escapeHtml(w.name)}</span>
                  <span class="workout-list-date mono">${formatDateShort(w.startedAt)}</span>
                </div>
                <div class="workout-list-metrics">
                  <span class="mono">${pluralizePl(w.completedSets, 'seria', 'serie', 'serii')}</span>
                  <span class="mono">${formatVolume(w.totalVolumeKg)}</span>
                  <span class="mono">${formatDuration(w.durationSeconds)}</span>
                </div>
                <div class="workout-list-exercises">${escapeHtml(w.exerciseNames.join(' · ') || 'Brak ćwiczeń')}</div>
              </button>
            `,
              )
              .join('')}
          </div>
        </section>
      `
          : `
        <section class="card" style="margin-top: 16px;">
          <h2 class="section-title">Jak zacząć</h2>
          <p class="muted small" style="margin:0;">
            Kliknij <strong>Rozpocznij trening</strong>, dodaj wybrane ćwiczenia z bazy (6 partii mięśniowych + własne) i odhaczaj serie. Po każdej ukończonej serii możesz automatycznie uruchomić stoper przerwy.
          </p>
        </section>
      `
      }
    `;

    container.querySelector('#start-workout-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = container.querySelector('#new-workout-name');
      const name = input?.value.trim() || 'Trening siłowy';
      try {
        const res = await api.createWorkout({ name });
        activeWorkout = res.workout;
        ctx.toast('Rozpoczęto nowy trening!', 'success');
        render(container);
      } catch (err) {
        ctx.toast(err.message, 'error');
      }
    });

    container.querySelector('#goto-history-btn')?.addEventListener('click', () => {
      ctx.navigate('history');
    });

    container.querySelectorAll('[data-open-history-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.navigate('history', { workoutId: btn.dataset.openHistoryId });
      });
    });
  }

  function renderExerciseCard(ex) {
    const prev = ex.previousPerformance;
    const prevSummary = prev
      ? `Poprzednio (${formatDateShort(prev.date)}): <strong>e1RM ${formatNumber(prev.bestEstimated1RM)} kg</strong> · obj. ${formatVolume(prev.totalVolumeKg)}`
      : 'Brak wcześniejszej historii dla tego ćwiczenia';

    return `
      <article class="exercise-card" data-we-id="${escapeHtml(ex.id)}">
        <div class="exercise-card-header">
          <div>
            <h2 class="exercise-card-title">${escapeHtml(ex.exerciseName)}</h2>
            <div class="exercise-card-sub">
              <span class="tag">${escapeHtml(MUSCLE_LABEL_MAP[ex.muscleGroup] || ex.muscleGroup)}</span>
              <span class="mono" data-ex-volume="${escapeHtml(ex.id)}">Objętość: ${formatVolume(ex.volumeKg)}</span>
            </div>
          </div>
          <button
            type="button"
            class="icon-btn"
            data-action="remove-exercise"
            data-we-id="${escapeHtml(ex.id)}"
            title="Usuń ćwiczenie z treningu"
            aria-label="Usuń ćwiczenie z treningu"
          >
            ${ICONS.trash}
          </button>
        </div>

        <div class="prev-banner">
          <span>${prevSummary}</span>
        </div>

        <div class="sets-table-head">
          <span>#</span>
          <span>Poprzednio</span>
          <span>kg</span>
          <span>Powt.</span>
          <span>RPE</span>
          <span>OK</span>
        </div>

        <div class="sets-list">
          ${ex.sets.map((s, idx) => renderSetRow(s, prev?.sets?.[idx] || null)).join('')}
        </div>

        <div class="exercise-card-footer">
          <button type="button" class="btn btn-secondary btn-sm" data-action="add-set" data-we-id="${escapeHtml(ex.id)}">
            ${ICONS.plus} Dodaj serię
          </button>
          ${
            ex.sets.length > 1
              ? `
            <button type="button" class="btn btn-ghost btn-sm" data-action="remove-last-set" data-set-id="${escapeHtml(ex.sets[ex.sets.length - 1].id)}">
              Usuń ostatnią
            </button>
          `
              : ''
          }
        </div>
      </article>
    `;
  }

  function renderSetRow(set, prevSet) {
    const prevLabel = prevSet
      ? `${formatNumber(prevSet.weightKg)}×${prevSet.reps}${prevSet.rpe ? ` @${formatNumber(prevSet.rpe)}` : ''}`
      : '—';

    return `
      <div class="set-row ${set.isCompleted ? 'completed' : ''}" data-set-id="${escapeHtml(set.id)}">
        <span class="set-num mono">${set.setNumber}</span>

        <button
          type="button"
          class="set-prev-btn mono ${prevSet ? 'has-prev' : ''}"
          data-action="copy-prev"
          data-set-id="${escapeHtml(set.id)}"
          data-prev-weight="${prevSet ? prevSet.weightKg : ''}"
          data-prev-reps="${prevSet ? prevSet.reps : ''}"
          data-prev-rpe="${prevSet && prevSet.rpe !== null ? prevSet.rpe : ''}"
          title="${prevSet ? 'Kliknij, aby przepisać wynik z poprzedniego treningu' : 'Brak danych z poprzedniego treningu'}"
          ${prevSet ? '' : 'disabled'}
        >
          ${prevLabel}
        </button>

        <input
          type="number"
          inputmode="decimal"
          step="0.5"
          min="0"
          max="2000"
          class="set-input"
          data-field="weightKg"
          data-set-id="${escapeHtml(set.id)}"
          value="${set.weightKg ? formatNumber(set.weightKg) : ''}"
          placeholder="0"
          aria-label="Ciężar w kg dla serii ${set.setNumber}"
        />

        <input
          type="number"
          inputmode="numeric"
          step="1"
          min="0"
          max="500"
          class="set-input"
          data-field="reps"
          data-set-id="${escapeHtml(set.id)}"
          value="${set.reps ? set.reps : ''}"
          placeholder="0"
          aria-label="Powtórzenia dla serii ${set.setNumber}"
        />

        <input
          type="number"
          inputmode="decimal"
          step="0.5"
          min="1"
          max="10"
          class="set-input"
          data-field="rpe"
          data-set-id="${escapeHtml(set.id)}"
          value="${set.rpe !== null && set.rpe !== undefined ? formatNumber(set.rpe) : ''}"
          placeholder="—"
          aria-label="RPE 1 do 10 dla serii ${set.setNumber}"
        />

        <button
          type="button"
          class="set-check-btn ${set.isCompleted ? 'checked' : ''}"
          data-action="toggle-complete"
          data-set-id="${escapeHtml(set.id)}"
          aria-label="${set.isCompleted ? 'Odznacz ukończoną serię' : 'Oznacz serię jako ukończoną'}"
          aria-pressed="${set.isCompleted ? 'true' : 'false'}"
        >
          ${ICONS.check}
        </button>
      </div>
    `;
  }

  function findSetInState(setId) {
    if (!activeWorkout) return null;
    for (const ex of activeWorkout.exercises) {
      const found = ex.sets.find((s) => s.id === setId);
      if (found) return { ex, set: found };
    }
    return null;
  }

  function scheduleSetSave(setId, patch) {
    const existing = saveTimers.get(setId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(async () => {
      saveTimers.delete(setId);
      try {
        await api.updateSet(setId, patch);
      } catch (err) {
        ctx.toast(err.message, 'error');
      }
    }, 320);
    saveTimers.set(setId, timer);
  }

  function bindActiveEvents(container) {
    const nameInput = container.querySelector('#workout-name-input');
    let nameSaveTimer = null;
    nameInput?.addEventListener('input', () => {
      const nextName = nameInput.value.trim();
      if (!nextName) return;
      activeWorkout.name = nextName;
      clearTimeout(nameSaveTimer);
      nameSaveTimer = setTimeout(async () => {
        try {
          await api.updateWorkout(activeWorkout.id, { name: nextName });
        } catch (err) {
          ctx.toast(err.message, 'error');
        }
      }, 450);
    });

    container.querySelector('#finish-workout-btn')?.addEventListener('click', () => {
      openFinishConfirm(container);
    });

    container.querySelector('#cancel-workout-btn')?.addEventListener('click', () => {
      ctx.openModal({
        title: 'Anulować aktywny trening?',
        bodyHtml: `<p class="muted" style="margin:0;">Wszystkie zapisane w tej sesji serie zostaną trwale usunięte. Poprzednie ukończone treningi pozostaną bez zmian.</p>`,
        footerHtml: `
          <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Wróć</button>
          <button type="button" class="btn btn-danger-ghost btn-sm" id="confirm-cancel-workout">Usuń sesję</button>
        `,
        onMount(modalEl) {
          modalEl.querySelector('#confirm-cancel-workout')?.addEventListener('click', async () => {
            try {
              await api.deleteWorkout(activeWorkout.id);
              activeWorkout = null;
              ctx.closeModal();
              ctx.toast('Anulowano aktywny trening.');
              mount(container);
            } catch (err) {
              ctx.toast(err.message, 'error');
            }
          });
        },
      });
    });

    container.querySelectorAll('[data-action="open-picker"]').forEach((btn) => {
      btn.addEventListener('click', () => openExercisePicker(container));
    });

    // Delegacja zdarzeń w liście ćwiczeń
    const listEl = container.querySelector('#workout-exercises-list');
    listEl?.addEventListener('input', (e) => {
      const input = e.target.closest('.set-input');
      if (!input) return;
      const setId = input.dataset.setId;
      const field = input.dataset.field;
      const ref = findSetInState(setId);
      if (!ref) return;

      const raw = input.value.trim();
      if (field === 'weightKg') {
        const val = raw === '' ? 0 : Number(raw.replace(',', '.'));
        if (!Number.isFinite(val) || val < 0 || val > 2000) return;
        ref.set.weightKg = Math.round(val * 100) / 100;
        scheduleSetSave(setId, { weightKg: ref.set.weightKg });
      } else if (field === 'reps') {
        const val = raw === '' ? 0 : Math.floor(Number(raw));
        if (!Number.isFinite(val) || val < 0 || val > 500) return;
        ref.set.reps = val;
        scheduleSetSave(setId, { reps: ref.set.reps });
      } else if (field === 'rpe') {
        if (raw === '') {
          ref.set.rpe = null;
          scheduleSetSave(setId, { rpe: null });
        } else {
          const val = Number(raw.replace(',', '.'));
          if (!Number.isFinite(val) || val < 1 || val > 10 || Math.round(val * 2) !== val * 2) return;
          ref.set.rpe = val;
          scheduleSetSave(setId, { rpe: ref.set.rpe });
        }
      }
      recalculateLocalTotals(container);
    });

    listEl?.addEventListener('click', async (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.action;

      if (action === 'toggle-complete') {
        const setId = actionBtn.dataset.setId;
        const ref = findSetInState(setId);
        if (!ref) return;
        const nextCompleted = !ref.set.isCompleted;
        ref.set.isCompleted = nextCompleted;

        const rowEl = listEl.querySelector(`.set-row[data-set-id="${CSS.escape(setId)}"]`);
        rowEl?.classList.toggle('completed', nextCompleted);
        actionBtn.classList.toggle('checked', nextCompleted);
        actionBtn.setAttribute('aria-pressed', nextCompleted ? 'true' : 'false');
        actionBtn.setAttribute(
          'aria-label',
          nextCompleted ? 'Odznacz ukończoną serię' : 'Oznacz serię jako ukończoną',
        );

        recalculateLocalTotals(container);
        try {
          await api.updateSet(setId, {
            weightKg: ref.set.weightKg,
            reps: ref.set.reps,
            rpe: ref.set.rpe,
            isCompleted: nextCompleted,
          });
          if (nextCompleted && ctx.getSettings().autoStartTimer) {
            ctx.timer.start(ctx.getSettings().defaultRestSeconds);
          }
        } catch (err) {
          ctx.toast(err.message, 'error');
        }
        return;
      }

      if (action === 'copy-prev') {
        const setId = actionBtn.dataset.setId;
        const ref = findSetInState(setId);
        if (!ref) return;
        const w = Number(actionBtn.dataset.prevWeight) || 0;
        const r = Number(actionBtn.dataset.prevReps) || 0;
        const rpe = actionBtn.dataset.prevRpe === '' ? null : Number(actionBtn.dataset.prevRpe);

        ref.set.weightKg = w;
        ref.set.reps = r;
        ref.set.rpe = rpe;

        const rowEl = listEl.querySelector(`.set-row[data-set-id="${CSS.escape(setId)}"]`);
        if (rowEl) {
          rowEl.querySelector('[data-field="weightKg"]').value = w ? formatNumber(w) : '';
          rowEl.querySelector('[data-field="reps"]').value = r ? String(r) : '';
          rowEl.querySelector('[data-field="rpe"]').value = rpe !== null ? formatNumber(rpe) : '';
        }
        recalculateLocalTotals(container);
        try {
          await api.updateSet(setId, { weightKg: w, reps: r, rpe });
          ctx.toast('Przepisano wartości z poprzedniego treningu.');
        } catch (err) {
          ctx.toast(err.message, 'error');
        }
        return;
      }

      if (action === 'add-set') {
        const weId = actionBtn.dataset.weId;
        try {
          const { set } = await api.addSet(activeWorkout.id, weId);
          const ex = activeWorkout.exercises.find((item) => item.id === weId);
          if (ex) {
            ex.sets.push(set);
            render(container);
          }
        } catch (err) {
          ctx.toast(err.message, 'error');
        }
        return;
      }

      if (action === 'remove-last-set') {
        const setId = actionBtn.dataset.setId;
        try {
          await api.deleteSet(setId);
          const refreshed = await api.getWorkout(activeWorkout.id);
          activeWorkout = refreshed.workout;
          render(container);
        } catch (err) {
          ctx.toast(err.message, 'error');
        }
        return;
      }

      if (action === 'remove-exercise') {
        const weId = actionBtn.dataset.weId;
        try {
          const res = await api.removeExerciseFromWorkout(activeWorkout.id, weId);
          activeWorkout = res.workout;
          render(container);
          ctx.toast('Usunięto ćwiczenie z treningu.');
        } catch (err) {
          ctx.toast(err.message, 'error');
        }
      }
    });
  }

  function openFinishConfirm(container) {
    const completed = activeWorkout.completedSets;
    const total = activeWorkout.totalSets;
    const warning =
      completed === 0
        ? `<p style="color: var(--accent); font-size: 13.5px; margin: 0 0 12px;">Uwaga: nie oznaczono jeszcze żadnej ukończonej serii (przycisk ✓).</p>`
        : completed < total
          ? `<p class="muted small" style="margin: 0 0 12px;">Ukończono ${completed} z ${total} wpisanych serii. Do wykresów progresji wliczane są serie oznaczone jako ukończone.</p>`
          : `<p class="muted small" style="margin: 0 0 12px;">Świetna robota! Wszystkie ${completed} serii zostały ukończone (objętość: ${formatVolume(activeWorkout.totalVolumeKg)}).</p>`;

    ctx.openModal({
      title: 'Zakończyć trening?',
      bodyHtml: `
        ${warning}
        <div class="field">
          <label class="field-label" for="finish-workout-notes">Notatka do sesji (opcjonalnie)</label>
          <textarea id="finish-workout-notes" class="textarea" placeholder="Jak się dziś trenowało? Energia, technika, progres...">${escapeHtml(activeWorkout.notes || '')}</textarea>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Wróć</button>
        <button type="button" class="btn btn-success btn-sm" id="confirm-finish-workout">
          ${ICONS.check} Zapisz trening
        </button>
      `,
      onMount(modalEl) {
        modalEl.querySelector('#confirm-finish-workout')?.addEventListener('click', async () => {
          const notes = modalEl.querySelector('#finish-workout-notes')?.value.trim() || null;
          try {
            await api.updateWorkout(activeWorkout.id, { status: 'completed', notes });
            activeWorkout = null;
            ctx.timer.reset();
            ctx.timer.close();
            ctx.closeModal();
            ctx.toast('Trening zapisany w historii!', 'success');
            ctx.navigate('history');
          } catch (err) {
            ctx.toast(err.message, 'error');
          }
        });
      },
    });
  }

  async function openExercisePicker(container) {
    let allExercises = [];
    try {
      const res = await api.listExercises();
      allExercises = res.exercises;
    } catch (err) {
      ctx.toast(err.message, 'error');
      return;
    }

    let selectedGroup = '';
    let searchTerm = '';
    let showQuickCreate = false;

    ctx.openModal({
      title: 'Dodaj ćwiczenie',
      bodyHtml: `<div id="picker-content"></div>`,
      onMount(modalEl) {
        const contentEl = modalEl.querySelector('#picker-content');

        function renderPicker() {
          const filtered = allExercises.filter((ex) => {
            if (selectedGroup && ex.muscleGroup !== selectedGroup) return false;
            if (searchTerm && !ex.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
            return true;
          });

          contentEl.innerHTML = `
            <div class="stack" style="gap: 10px;">
              <div class="search-box">
                ${ICONS.search}
                <input
                  type="search"
                  id="picker-search"
                  class="input"
                  placeholder="Szukaj ćwiczenia..."
                  value="${escapeHtml(searchTerm)}"
                />
              </div>

              <div class="chips-row">
                <button type="button" class="chip ${selectedGroup === '' ? 'active' : ''}" data-group="">Wszystkie</button>
                ${MUSCLE_GROUPS.map(
                  (g) => `
                  <button type="button" class="chip ${selectedGroup === g.id ? 'active' : ''}" data-group="${g.id}">
                    ${g.label}
                  </button>
                `,
                ).join('')}
              </div>

              ${
                showQuickCreate
                  ? `
                <form id="quick-create-ex-form" class="card" style="padding: 12px; display:flex; flex-direction:column; gap:10px;">
                  <strong style="font-size:13.5px;">Nowe własne ćwiczenie</strong>
                  <input type="text" id="quick-ex-name" class="input" placeholder="Nazwa ćwiczenia" required minlength="2" maxlength="100" value="${escapeHtml(searchTerm)}" />
                  <select id="quick-ex-group" class="select">
                    ${MUSCLE_GROUPS.map(
                      (g) => `<option value="${g.id}" ${selectedGroup === g.id ? 'selected' : ''}>${g.label}</option>`,
                    ).join('')}
                  </select>
                  <div style="display:flex; gap:8px; justify-content:flex-end;">
                    <button type="button" class="btn btn-ghost btn-sm" id="cancel-quick-ex">Anuluj</button>
                    <button type="submit" class="btn btn-primary btn-sm">Dodaj i wstaw</button>
                  </div>
                </form>
              `
                  : `
                <button type="button" class="btn btn-secondary btn-sm btn-block" id="toggle-quick-ex">
                  ${ICONS.plus} Utwórz własne ćwiczenie
                </button>
              `
              }

              <div class="stack" style="gap: 8px; max-height: 44dvh; overflow-y: auto;">
                ${
                  filtered.length === 0
                    ? `<p class="muted small" style="text-align:center; padding: 16px 0;">Brak pasujących ćwiczeń. Możesz utworzyć własne powyżej.</p>`
                    : filtered
                        .map(
                          (ex) => `
                    <button type="button" class="exercise-item" data-pick-exercise="${escapeHtml(ex.id)}" style="text-align:left; width:100%;">
                      <div class="exercise-item-info">
                        <div class="exercise-item-name">${escapeHtml(ex.name)}</div>
                        <div class="exercise-item-meta">
                          <span class="tag">${escapeHtml(MUSCLE_LABEL_MAP[ex.muscleGroup] || ex.muscleGroup)}</span>
                          ${ex.isCustom ? '<span class="tag tag-custom">Własne</span>' : ''}
                          ${ex.sessionsCount ? `<span class="mono">${ex.sessionsCount} sesji</span>` : ''}
                        </div>
                      </div>
                      <span class="btn btn-primary btn-sm" style="pointer-events:none;">Dodaj</span>
                    </button>
                  `,
                        )
                        .join('')
                }
              </div>
            </div>
          `;

          const searchInput = contentEl.querySelector('#picker-search');
          searchInput?.addEventListener('input', (ev) => {
            searchTerm = ev.target.value;
            renderPicker();
            const nextInput = contentEl.querySelector('#picker-search');
            nextInput?.focus();
            nextInput?.setSelectionRange(searchTerm.length, searchTerm.length);
          });

          contentEl.querySelectorAll('[data-group]').forEach((chip) => {
            chip.addEventListener('click', () => {
              selectedGroup = chip.dataset.group;
              renderPicker();
            });
          });

          contentEl.querySelector('#toggle-quick-ex')?.addEventListener('click', () => {
            showQuickCreate = true;
            renderPicker();
            contentEl.querySelector('#quick-ex-name')?.focus();
          });

          contentEl.querySelector('#cancel-quick-ex')?.addEventListener('click', () => {
            showQuickCreate = false;
            renderPicker();
          });

          contentEl.querySelector('#quick-create-ex-form')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const name = contentEl.querySelector('#quick-ex-name').value.trim();
            const muscleGroup = contentEl.querySelector('#quick-ex-group').value;
            try {
              const { exercise } = await api.createExercise({ name, muscleGroup });
              const res = await api.addExerciseToWorkout(activeWorkout.id, exercise.id);
              activeWorkout = res.workout;
              ctx.closeModal();
              render(container);
              ctx.toast(`Dodano „${exercise.name}” do treningu.`, 'success');
            } catch (err) {
              ctx.toast(err.message, 'error');
            }
          });

          contentEl.querySelectorAll('[data-pick-exercise]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              const exId = btn.dataset.pickExercise;
              try {
                const res = await api.addExerciseToWorkout(activeWorkout.id, exId);
                activeWorkout = res.workout;
                ctx.closeModal();
                render(container);
              } catch (err) {
                ctx.toast(err.message, 'error');
              }
            });
          });
        }

        renderPicker();
      },
    });
  }

  return {
    mount,
    unmount: stopTicker,
  };
}

function suggestWorkoutName() {
  const days = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
  return `Trening — ${days[new Date().getDay()]}`;
}
