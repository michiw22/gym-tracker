import { BACKUP_SCHEMA_VERSION, MUSCLE_GROUP_IDS } from './constants.mjs';

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.status = 400;
  }
}

export function validateExercisePayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Nieprawidłowy format danych ćwiczenia.');
  }

  const result = {};

  if (!partial || body.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 100) {
      throw new ValidationError('Nazwa ćwiczenia musi mieć od 2 do 100 znaków.');
    }
    result.name = body.name.trim();
  }

  if (!partial || body.muscleGroup !== undefined) {
    if (typeof body.muscleGroup !== 'string' || !MUSCLE_GROUP_IDS.has(body.muscleGroup)) {
      throw new ValidationError('Wybierz poprawną partię mięśniową.');
    }
    result.muscleGroup = body.muscleGroup;
  }

  if (body.notes !== undefined) {
    if (body.notes !== null && typeof body.notes !== 'string') {
      throw new ValidationError('Notatka ćwiczenia musi być tekstem.');
    }
    result.notes = body.notes ? body.notes.trim().slice(0, 500) : null;
  }

  return result;
}

export function validateWorkoutCreatePayload(body = {}) {
  if (body !== null && typeof body !== 'object') {
    throw new ValidationError('Nieprawidłowy format danych treningu.');
  }
  const safeBody = body || {};
  let name = 'Trening siłowy';
  if (safeBody.name !== undefined && safeBody.name !== null) {
    if (typeof safeBody.name !== 'string') {
      throw new ValidationError('Nazwa treningu musi być tekstem.');
    }
    const trimmed = safeBody.name.trim();
    if (trimmed.length > 0) {
      if (trimmed.length > 100) {
        throw new ValidationError('Nazwa treningu może mieć maksymalnie 100 znaków.');
      }
      name = trimmed;
    }
  }
  const notes =
    typeof safeBody.notes === 'string' && safeBody.notes.trim().length > 0
      ? safeBody.notes.trim().slice(0, 1000)
      : null;

  return { name, notes };
}

export function validateWorkoutUpdatePayload(body) {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Nieprawidłowy format aktualizacji treningu.');
  }
  const result = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length === 0 || body.name.trim().length > 100) {
      throw new ValidationError('Nazwa treningu musi mieć od 1 do 100 znaków.');
    }
    result.name = body.name.trim();
  }

  if (body.notes !== undefined) {
    if (body.notes !== null && typeof body.notes !== 'string') {
      throw new ValidationError('Notatka musi być tekstem.');
    }
    result.notes = body.notes ? body.notes.trim().slice(0, 1000) : null;
  }

  if (body.status !== undefined) {
    if (body.status !== 'in_progress' && body.status !== 'completed') {
      throw new ValidationError('Nieprawidłowy status treningu.');
    }
    result.status = body.status;
  }

  return result;
}

export function validateSetPayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Nieprawidłowy format danych serii.');
  }

  const result = {};

  if (!partial || body.weightKg !== undefined) {
    const w = Number(body.weightKg);
    if (!Number.isFinite(w) || w < 0 || w > 2000) {
      throw new ValidationError('Ciężar musi być liczbą z zakresu 0–2000 kg.');
    }
    result.weightKg = Math.round(w * 100) / 100;
  }

  if (!partial || body.reps !== undefined) {
    const r = Number(body.reps);
    if (!Number.isInteger(r) || r < 0 || r > 500) {
      throw new ValidationError('Liczba powtórzeń musi być liczbą całkowitą z zakresu 0–500.');
    }
    result.reps = r;
  }

  if (body.rpe !== undefined) {
    if (body.rpe === null || body.rpe === '') {
      result.rpe = null;
    } else {
      const rpe = Number(body.rpe);
      if (!Number.isFinite(rpe) || rpe < 1 || rpe > 10 || Math.round(rpe * 2) !== rpe * 2) {
        throw new ValidationError('RPE musi mieścić się w zakresie 1–10 (z krokiem 0.5).');
      }
      result.rpe = rpe;
    }
  }

  if (body.isCompleted !== undefined) {
    result.isCompleted = Boolean(body.isCompleted);
  }

  return result;
}

export function validateBackupPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new ValidationError('Plik kopii zapasowej ma nieprawidłową strukturę JSON.');
  }

  if (payload.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new ValidationError(
      `Nieobsługiwana wersja kopii zapasowej (oczekiwano wersji ${BACKUP_SCHEMA_VERSION}).`,
    );
  }

  const data = payload.data;
  if (!data || typeof data !== 'object') {
    throw new ValidationError('Brak sekcji "data" w pliku kopii zapasowej.');
  }

  const { exercises, workouts, workoutExercises, workoutSets } = data;
  if (
    !Array.isArray(exercises) ||
    !Array.isArray(workouts) ||
    !Array.isArray(workoutExercises) ||
    !Array.isArray(workoutSets)
  ) {
    throw new ValidationError(
      'Kopia zapasowa musi zawierać tablice: exercises, workouts, workoutExercises, workoutSets.',
    );
  }

  const exerciseIds = new Set();
  const normalizedExercises = exercises.map((ex, idx) => {
    if (!ex || typeof ex !== 'object' || typeof ex.id !== 'string' || !ex.id.trim()) {
      throw new ValidationError(`Nieprawidłowe ćwiczenie na pozycji ${idx + 1}.`);
    }
    const base = validateExercisePayload({
      name: ex.name,
      muscleGroup: ex.muscleGroup ?? ex.muscle_group,
      notes: ex.notes ?? null,
    });
    if (exerciseIds.has(ex.id)) {
      throw new ValidationError(`Zduplikowane ID ćwiczenia: ${ex.id}`);
    }
    exerciseIds.add(ex.id);
    return {
      id: ex.id,
      name: base.name,
      muscleGroup: base.muscleGroup,
      isCustom: Boolean(ex.isCustom ?? ex.is_custom),
      isArchived: Boolean(ex.isArchived ?? ex.is_archived),
      notes: base.notes ?? null,
      createdAt: isValidIsoString(ex.createdAt ?? ex.created_at)
        ? (ex.createdAt ?? ex.created_at)
        : new Date().toISOString(),
    };
  });

  const workoutIds = new Set();
  const normalizedWorkouts = workouts.map((w, idx) => {
    if (!w || typeof w !== 'object' || typeof w.id !== 'string' || !w.id.trim()) {
      throw new ValidationError(`Nieprawidłowy trening na pozycji ${idx + 1}.`);
    }
    if (workoutIds.has(w.id)) {
      throw new ValidationError(`Zduplikowane ID treningu: ${w.id}`);
    }
    const status = w.status === 'in_progress' ? 'in_progress' : 'completed';
    const startedAt = w.startedAt ?? w.started_at;
    if (!isValidIsoString(startedAt)) {
      throw new ValidationError(`Nieprawidłowa data rozpoczęcia w treningu ${w.id}.`);
    }
    const finishedAt = w.finishedAt ?? w.finished_at ?? null;
    if (finishedAt !== null && !isValidIsoString(finishedAt)) {
      throw new ValidationError(`Nieprawidłowa data zakończenia w treningu ${w.id}.`);
    }
    workoutIds.add(w.id);
    return {
      id: w.id,
      name: typeof w.name === 'string' && w.name.trim() ? w.name.trim().slice(0, 100) : 'Trening siłowy',
      status,
      startedAt,
      finishedAt,
      notes: typeof w.notes === 'string' && w.notes.trim() ? w.notes.trim().slice(0, 1000) : null,
    };
  });

  const workoutExerciseIds = new Set();
  const normalizedWorkoutExercises = workoutExercises.map((we, idx) => {
    if (!we || typeof we !== 'object' || typeof we.id !== 'string' || !we.id.trim()) {
      throw new ValidationError(`Nieprawidłowa pozycja ćwiczenia w treningu (${idx + 1}).`);
    }
    const workoutId = we.workoutId ?? we.workout_id;
    const exerciseId = we.exerciseId ?? we.exercise_id;
    if (!workoutIds.has(workoutId)) {
      throw new ValidationError(`Pozycja ${we.id} wskazuje na nieistniejący trening ${workoutId}.`);
    }
    if (!exerciseIds.has(exerciseId)) {
      throw new ValidationError(`Pozycja ${we.id} wskazuje na nieistniejące ćwiczenie ${exerciseId}.`);
    }
    if (workoutExerciseIds.has(we.id)) {
      throw new ValidationError(`Zduplikowane ID workoutExercise: ${we.id}`);
    }
    workoutExerciseIds.add(we.id);
    return {
      id: we.id,
      workoutId,
      exerciseId,
      sortOrder: Number.isInteger(we.sortOrder ?? we.sort_order) ? (we.sortOrder ?? we.sort_order) : idx,
      notes: typeof we.notes === 'string' && we.notes.trim() ? we.notes.trim().slice(0, 500) : null,
    };
  });

  const setIds = new Set();
  const normalizedSets = workoutSets.map((s, idx) => {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !s.id.trim()) {
      throw new ValidationError(`Nieprawidłowa seria na pozycji ${idx + 1}.`);
    }
    const workoutExerciseId = s.workoutExerciseId ?? s.workout_exercise_id;
    if (!workoutExerciseIds.has(workoutExerciseId)) {
      throw new ValidationError(`Seria ${s.id} wskazuje na nieistniejące ćwiczenie w treningu.`);
    }
    if (setIds.has(s.id)) {
      throw new ValidationError(`Zduplikowane ID serii: ${s.id}`);
    }
    const validated = validateSetPayload({
      weightKg: s.weightKg ?? s.weight_kg ?? 0,
      reps: s.reps ?? 0,
      rpe: s.rpe ?? null,
      isCompleted: s.isCompleted ?? s.is_completed ?? false,
    });
    const completedAt = s.completedAt ?? s.completed_at ?? null;
    if (completedAt !== null && !isValidIsoString(completedAt)) {
      throw new ValidationError(`Nieprawidłowa data ukończenia w serii ${s.id}.`);
    }
    setIds.add(s.id);
    return {
      id: s.id,
      workoutExerciseId,
      setNumber: Number.isInteger(s.setNumber ?? s.set_number) ? (s.setNumber ?? s.set_number) : idx + 1,
      weightKg: validated.weightKg,
      reps: validated.reps,
      rpe: validated.rpe ?? null,
      isCompleted: validated.isCompleted ?? false,
      completedAt,
    };
  });

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: payload.exportedAt ?? new Date().toISOString(),
    data: {
      exercises: normalizedExercises,
      workouts: normalizedWorkouts,
      workoutExercises: normalizedWorkoutExercises,
      workoutSets: normalizedSets,
    },
  };
}

function isValidIsoString(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}
