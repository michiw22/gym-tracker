import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../src/db.mjs';
import { validateBackupPayload } from '../src/validation.mjs';

test('baza inicjalizuje 36 domyślnych ćwiczeń we wszystkich 6 partiach mięśniowych', () => {
  const store = createDatabase(':memory:');
  try {
    const exercises = store.listExercises();
    assert.equal(exercises.length, 36);
    const groups = new Set(exercises.map((e) => e.muscleGroup));
    assert.deepEqual(groups, new Set(['klatka', 'plecy', 'nogi', 'barki', 'ramiona', 'brzuch']));
  } finally {
    store.close();
  }
});

test('poprzedni wynik i progresja liczą się poprawnie między kolejnymi treningami', () => {
  const store = createDatabase(':memory:');
  try {
    // Trening 1
    const w1 = store.createWorkout({ name: 'Push A' });
    const w1WithEx = store.addExerciseToWorkout(w1.id, 'ex-bench-press');
    const we1 = w1WithEx.exercises[0];
    store.updateSet(we1.sets[0].id, { weightKg: 80, reps: 8, rpe: 8, isCompleted: true });
    const set2 = store.addSetToWorkoutExercise(w1.id, we1.id);
    assert.equal(set2.weightKg, 80); // dziedziczenie ciężaru z poprzedniej serii
    store.updateSet(set2.id, { weightKg: 82.5, reps: 6, rpe: 8.5, isCompleted: true });
    store.updateWorkout(w1.id, { status: 'completed' });

    // Trening 2 (aktywny) powinien widzieć poprzedni wynik dla wyciskania
    const w2 = store.createWorkout({ name: 'Push B' });
    const w2WithEx = store.addExerciseToWorkout(w2.id, 'ex-bench-press');
    const prev = w2WithEx.exercises[0].previousPerformance;
    assert.ok(prev);
    assert.equal(prev.workoutId, w1.id);
    assert.equal(prev.sets.length, 2);
    assert.equal(prev.sets[0].weightKg, 80);
    assert.equal(prev.sets[1].weightKg, 82.5);

    // Ukończenie treningu 2
    store.updateSet(w2WithEx.exercises[0].sets[0].id, { weightKg: 85, reps: 8, rpe: 8.5, isCompleted: true });
    store.updateWorkout(w2.id, { status: 'completed' });

    const progress = store.getExerciseProgress('ex-bench-press');
    assert.equal(progress.summary.sessionsCount, 2);
    assert.equal(progress.points.length, 2);
    assert.equal(progress.summary.bestWeightKg, 85);
  } finally {
    store.close();
  }
});

test('usunięcie użytego własnego ćwiczenia archiwizuje je bez utraty historii', () => {
  const store = createDatabase(':memory:');
  try {
    const custom = store.createExercise({ name: 'Wyciskanie gilotynowe', muscleGroup: 'klatka' });
    const w = store.createWorkout({ name: 'Test' });
    const wWithEx = store.addExerciseToWorkout(w.id, custom.id);
    store.updateSet(wWithEx.exercises[0].sets[0].id, { weightKg: 60, reps: 10, isCompleted: true });
    store.updateWorkout(w.id, { status: 'completed' });

    const del = store.deleteExercise(custom.id);
    assert.equal(del.archived, true);
    assert.equal(del.deleted, false);

    // Historia nadal ma pełny trening z tym ćwiczeniem
    const detail = store.getWorkoutById(w.id);
    assert.equal(detail.exercises[0].exerciseName, 'Wyciskanie gilotynowe');
  } finally {
    store.close();
  }
});

test('eksport i import JSON odtwarza cały stan bazy w transakcji', () => {
  const storeA = createDatabase(':memory:');
  const storeB = createDatabase(':memory:');
  try {
    const custom = storeA.createExercise({ name: 'Wiosłowanie Pendlay', muscleGroup: 'plecy' });
    const w = storeA.createWorkout({ name: 'Pull Day' });
    const wWithEx = storeA.addExerciseToWorkout(w.id, custom.id);
    storeA.updateSet(wWithEx.exercises[0].sets[0].id, { weightKg: 95, reps: 5, rpe: 8, isCompleted: true });
    storeA.updateWorkout(w.id, { status: 'completed', notes: 'Mocna sesja' });

    const backup = storeA.exportBackup();
    const validated = validateBackupPayload(backup);
    const importRes = storeB.importBackup(validated);

    assert.equal(importRes.imported.workouts, 1);
    assert.equal(importRes.imported.workoutSets, 1);

    const importedWorkout = storeB.getWorkoutById(w.id);
    assert.equal(importedWorkout.name, 'Pull Day');
    assert.equal(importedWorkout.notes, 'Mocna sesja');
    assert.equal(importedWorkout.exercises[0].exerciseName, 'Wiosłowanie Pendlay');
    assert.equal(importedWorkout.exercises[0].sets[0].weightKg, 95);
  } finally {
    storeA.close();
    storeB.close();
  }
});
