import { api } from '../api.js';
import { ICONS } from '../icons.js';
import { MUSCLE_GROUPS, MUSCLE_LABEL_MAP, escapeHtml, pluralizePl } from '../state.js';

export function createExercisesView(ctx) {
  let exercises = [];
  let selectedGroup = '';
  let searchQuery = '';

  async function mount(container) {
    container.innerHTML = `<div class="card"><p class="muted">Ładowanie bazy ćwiczeń...</p></div>`;
    try {
      const res = await api.listExercises();
      exercises = res.exercises;
      render(container);
    } catch (err) {
      container.innerHTML = `<div class="card"><p class="muted">Błąd ładowania bazy ćwiczeń: ${escapeHtml(err.message)}</p></div>`;
    }
  }

  function render(container) {
    const counts = new Map();
    for (const ex of exercises) {
      counts.set(ex.muscleGroup, (counts.get(ex.muscleGroup) || 0) + 1);
    }

    const filtered = exercises.filter((ex) => {
      if (selectedGroup && ex.muscleGroup !== selectedGroup) return false;
      if (searchQuery && !ex.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Baza ćwiczeń</h1>
          <p class="page-subtitle">${exercises.length} ćwiczeń z podziałem na 6 partii mięśniowych</p>
        </div>
        <button type="button" id="add-custom-exercise-btn" class="btn btn-primary btn-sm">
          ${ICONS.plus} Dodaj własne
        </button>
      </div>

      <div class="stack">
        <div class="search-box">
          ${ICONS.search}
          <input
            type="search"
            id="exercises-search-input"
            class="input"
            placeholder="Szukaj po nazwie ćwiczenia..."
            value="${escapeHtml(searchQuery)}"
          />
        </div>

        <div class="chips-row">
          <button type="button" class="chip ${selectedGroup === '' ? 'active' : ''}" data-ex-group="">
            Wszystkie <span class="chip-count mono">${exercises.length}</span>
          </button>
          ${MUSCLE_GROUPS.map(
            (g) => `
            <button type="button" class="chip ${selectedGroup === g.id ? 'active' : ''}" data-ex-group="${g.id}">
              ${g.label} <span class="chip-count mono">${counts.get(g.id) || 0}</span>
            </button>
          `,
          ).join('')}
        </div>

        <div class="stack" style="gap: 8px;">
          ${
            filtered.length === 0
              ? `
            <div class="empty-state">
              <div class="empty-state-icon">${ICONS.list}</div>
              <h3>Nie znaleziono ćwiczeń</h3>
              <p>Zmień filtr lub dodaj własne ćwiczenie do bazy.</p>
              <button type="button" class="btn btn-primary btn-sm" id="empty-add-exercise">${ICONS.plus} Dodaj własne ćwiczenie</button>
            </div>
          `
              : filtered
                  .map(
                    (ex) => `
            <article class="exercise-item">
              <div class="exercise-item-info">
                <div class="exercise-item-name">${escapeHtml(ex.name)}</div>
                <div class="exercise-item-meta">
                  <span class="tag">${escapeHtml(MUSCLE_LABEL_MAP[ex.muscleGroup] || ex.muscleGroup)}</span>
                  ${ex.isCustom ? '<span class="tag tag-custom">Własne</span>' : ''}
                  ${ex.sessionsCount ? `<span class="mono">${pluralizePl(ex.sessionsCount, 'sesja', 'sesje', 'sesji')}</span>` : ''}
                </div>
                ${ex.notes ? `<div class="small muted" style="margin-top:4px;">${escapeHtml(ex.notes)}</div>` : ''}
              </div>
              <div class="exercise-item-actions">
                <button
                  type="button"
                  class="icon-btn"
                  data-view-progress="${escapeHtml(ex.id)}"
                  title="Zobacz wykres progresji"
                  aria-label="Zobacz wykres progresji dla ${escapeHtml(ex.name)}"
                >
                  ${ICONS.chart}
                </button>
                ${
                  ex.isCustom
                    ? `
                  <button
                    type="button"
                    class="icon-btn"
                    data-edit-ex="${escapeHtml(ex.id)}"
                    title="Edytuj ćwiczenie"
                    aria-label="Edytuj ćwiczenie"
                  >
                    ${ICONS.edit}
                  </button>
                  <button
                    type="button"
                    class="icon-btn"
                    data-delete-ex="${escapeHtml(ex.id)}"
                    title="Usuń ćwiczenie"
                    aria-label="Usuń ćwiczenie"
                  >
                    ${ICONS.trash}
                  </button>
                `
                    : ''
                }
              </div>
            </article>
          `,
                  )
                  .join('')
          }
        </div>
      </div>
    `;

    const searchInput = container.querySelector('#exercises-search-input');
    searchInput?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      render(container);
      const next = container.querySelector('#exercises-search-input');
      next?.focus();
      next?.setSelectionRange(searchQuery.length, searchQuery.length);
    });

    container.querySelectorAll('[data-ex-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedGroup = btn.dataset.exGroup;
        render(container);
      });
    });

    container.querySelector('#add-custom-exercise-btn')?.addEventListener('click', () => {
      openExerciseForm(container, null);
    });
    container.querySelector('#empty-add-exercise')?.addEventListener('click', () => {
      openExerciseForm(container, null);
    });

    container.querySelectorAll('[data-view-progress]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.navigate('progress', { exerciseId: btn.dataset.viewProgress });
      });
    });

    container.querySelectorAll('[data-edit-ex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = exercises.find((item) => item.id === btn.dataset.editEx);
        if (ex) openExerciseForm(container, ex);
      });
    });

    container.querySelectorAll('[data-delete-ex]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ex = exercises.find((item) => item.id === btn.dataset.deleteEx);
        if (!ex) return;
        try {
          const res = await api.deleteExercise(ex.id);
          ctx.toast(
            res.archived
              ? `Zarchiwizowano „${ex.name}” (historia treningów została zachowana).`
              : `Usunięto ćwiczenie „${ex.name}”.`,
          );
          mount(container);
        } catch (err) {
          ctx.toast(err.message, 'error');
        }
      });
    });
  }

  function openExerciseForm(container, existing) {
    const isEdit = Boolean(existing);
    ctx.openModal({
      title: isEdit ? 'Edytuj ćwiczenie' : 'Nowe własne ćwiczenie',
      bodyHtml: `
        <form id="exercise-modal-form" class="stack" style="gap:12px;">
          <div class="field">
            <label class="field-label" for="ex-form-name">Nazwa ćwiczenia</label>
            <input
              type="text"
              id="ex-form-name"
              class="input"
              required
              minlength="2"
              maxlength="100"
              placeholder="np. Wyciskanie na maszynie Smitha"
              value="${escapeHtml(existing?.name || searchQuery)}"
            />
          </div>

          <div class="field">
            <label class="field-label" for="ex-form-group">Partia mięśniowa</label>
            <select id="ex-form-group" class="select">
              ${MUSCLE_GROUPS.map(
                (g) =>
                  `<option value="${g.id}" ${(existing?.muscleGroup || selectedGroup || 'klatka') === g.id ? 'selected' : ''}>${g.label}</option>`,
              ).join('')}
            </select>
          </div>

          <div class="field">
            <label class="field-label" for="ex-form-notes">Notatka / wskazówki techniczne (opcjonalnie)</label>
            <textarea id="ex-form-notes" class="textarea" placeholder="np. Ustawienie ławki 30°, pauza na dole">${escapeHtml(existing?.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Anuluj</button>
        <button type="submit" form="exercise-modal-form" class="btn btn-primary btn-sm" id="save-exercise-btn">
          ${isEdit ? 'Zapisz zmiany' : 'Dodaj ćwiczenie'}
        </button>
      `,
      onMount(modalEl) {
        const form = modalEl.querySelector('#exercise-modal-form');
        modalEl.querySelector('#ex-form-name')?.focus();
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = {
            name: modalEl.querySelector('#ex-form-name').value.trim(),
            muscleGroup: modalEl.querySelector('#ex-form-group').value,
            notes: modalEl.querySelector('#ex-form-notes').value.trim() || null,
          };
          try {
            if (isEdit) {
              await api.updateExercise(existing.id, payload);
              ctx.toast('Zaktualizowano ćwiczenie.', 'success');
            } else {
              await api.createExercise(payload);
              ctx.toast(`Dodano „${payload.name}” do bazy.`, 'success');
            }
            ctx.closeModal();
            mount(container);
          } catch (err) {
            ctx.toast(err.message, 'error');
          }
        });
      },
    });
  }

  return { mount };
}
