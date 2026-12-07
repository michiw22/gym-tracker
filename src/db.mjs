import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { BACKUP_SCHEMA_VERSION } from './constants.mjs';
import { calculateEstimated1RM, calculateSetVolume, computeExerciseProgress, round1 } from './metrics.mjs';
import { DEFAULT_EXERCISES } from './seed.mjs';
import { ValidationError } from './validation.mjs';

export class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
    this.status = 404;
  }
}

export class ConflictError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConflictError';
    this.status = 409;
  }
}

export function createDatabase(dbPath = process.env.GYM_DB_PATH || resolve(process.cwd(), 'data/gym-tracker.db')) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  initSchema(db);
  seedDefaultExercises(db);

  return {
    db,
    close() {
      db.close();
    },

    listExercises({ muscleGroup, q, includeArchived = false } = {}) {
      const conditions = [];
      const params = [];

      if (!includeArchived) {
        conditions.push('e.is_archived = 0');
      }
      if (muscleGroup) {
        conditions.push('e.muscle_group = ?');
        params.push(muscleGroup);
      }
      if (q && q.trim()) {
        conditions.push('LOWER(e.name) LIKE ?');
        params.push(`%${q.trim().toLowerCase()}%`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = db
        .prepare(
          `
          SELECT
            e.id,
            e.name,
            e.muscle_group AS muscleGroup,
            e.is_custom AS isCustom,
            e.is_archived AS isArchived,
            e.notes,
            e.created_at AS createdAt,
            COUNT(DISTINCT CASE WHEN w.status = 'completed' THEN w.id END) AS sessionsCount
          FROM exercises e
          LEFT JOIN workout_exercises we ON we.exercise_id = e.id
          LEFT JOIN workouts w ON w.id = we.workout_id
          ${whereClause}
          GROUP BY e.id
          ORDER BY e.is_custom DESC, e.name COLLATE NOCASE ASC
        `,
        )
        .all(...params);

      return rows.map(mapExerciseRow);
    },

    getExerciseById(id) {
      const row = db
        .prepare(
          `
          SELECT
            id,
            name,
            muscle_group AS muscleGroup,
            is_custom AS isCustom,
            is_archived AS isArchived,
            notes,
            created_at AS createdAt
          FROM exercises
          WHERE id = ?
        `,
        )
        .get(id);
      return row ? mapExerciseRow(row) : null;
    },

    createExercise({ name, muscleGroup, notes = null }) {
      const duplicate = db
        .prepare('SELECT id, is_archived AS isArchived FROM exercises WHERE LOWER(name) = LOWER(?)')
        .get(name);

      if (duplicate) {
        if (duplicate.isArchived) {
          db.prepare('UPDATE exercises SET is_archived = 0, muscle_group = ?, notes = ? WHERE id = ?').run(
            muscleGroup,
            notes,
            duplicate.id,
          );
          return this.getExerciseById(duplicate.id);
        }
        throw new ConflictError(`Ćwiczenie o nazwie „${name}” już istnieje.`);
      }

      const id = `ex-custom-${randomUUID()}`;
      const createdAt = new Date().toISOString();
      db.prepare(
        `
        INSERT INTO exercises (id, name, muscle_group, is_custom, is_archived, notes, created_at)
        VALUES (?, ?, ?, 1, 0, ?, ?)
      `,
      ).run(id, name, muscleGroup, notes, createdAt);

      return this.getExerciseById(id);
    },

    updateExercise(id, patch) {
      const existing = this.getExerciseById(id);
      if (!existing) {
        throw new NotFoundError('Nie znaleziono ćwiczenia.');
      }

      const nextName = patch.name ?? existing.name;
      const nextMuscleGroup = patch.muscleGroup ?? existing.muscleGroup;
      const nextNotes = patch.notes !== undefined ? patch.notes : existing.notes;

      if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
        const duplicate = db
          .prepare('SELECT id FROM exercises WHERE LOWER(name) = LOWER(?) AND id != ?')
          .get(nextName, id);
        if (duplicate) {
          throw new ConflictError(`Ćwiczenie o nazwie „${nextName}” już istnieje.`);
        }
      }

      db.prepare('UPDATE exercises SET name = ?, muscle_group = ?, notes = ? WHERE id = ?').run(
        nextName,
        nextMuscleGroup,
        nextNotes,
        id,
      );

      return this.getExerciseById(id);
    },

    deleteExercise(id) {
      const existing = this.getExerciseById(id);
      if (!existing) {
        throw new NotFoundError('Nie znaleziono ćwiczenia.');
      }

      const usage = db
        .prepare('SELECT COUNT(*) AS count FROM workout_exercises WHERE exercise_id = ?')
        .get(id);

      if (usage.count > 0 || !existing.isCustom) {
        db.prepare('UPDATE exercises SET is_archived = 1 WHERE id = ?').run(id);
        return { id, archived: true, deleted: false };
      }

      db.prepare('DELETE FROM exercises WHERE id = ?').run(id);
      return { id, archived: false, deleted: true };
    },

    getPreviousExercisePerformance(exerciseId, excludeWorkoutId = null) {
      const params = [exerciseId];
      let excludeSql = '';
      if (excludeWorkoutId) {
        excludeSql = 'AND w.id != ?';
        params.push(excludeWorkoutId);
      }

      const prevWe = db
        .prepare(
          `
          SELECT
            we.id AS workoutExerciseId,
            w.id AS workoutId,
            w.name AS workoutName,
            COALESCE(w.finished_at, w.started_at) AS date
          FROM workout_exercises we
          INNER JOIN workouts w ON w.id = we.workout_id
          WHERE we.exercise_id = ?
            AND w.status = 'completed'
            ${excludeSql}
          ORDER BY COALESCE(w.finished_at, w.started_at) DESC
          LIMIT 1
        `,
        )
        .get(...params);

      if (!prevWe) {
        return null;
      }

      const allSets = db
        .prepare(
          `
          SELECT
            id,
            set_number AS setNumber,
            weight_kg AS weightKg,
            reps,
            rpe,
            is_completed AS isCompleted
          FROM workout_sets
          WHERE workout_exercise_id = ?
          ORDER BY set_number ASC
        `,
        )
        .all(prevWe.workoutExerciseId)
        .map(mapSetRow);

      const completedSets = allSets.filter((s) => s.isCompleted);
      const effectiveSets = completedSets.length > 0 ? completedSets : allSets;

      let bestE1rm = 0;
      let totalVolume = 0;
      for (const s of effectiveSets) {
        const e1rm = calculateEstimated1RM(s.weightKg, s.reps);
        if (e1rm > bestE1rm) bestE1rm = e1rm;
        totalVolume += calculateSetVolume(s.weightKg, s.reps);
      }

      return {
        workoutId: prevWe.workoutId,
        workoutName: prevWe.workoutName,
        date: prevWe.date,
        bestEstimated1RM: round1(bestE1rm),
        totalVolumeKg: round1(totalVolume),
        sets: effectiveSets,
      };
    },

    getExerciseProgress(exerciseId) {
      const exercise = this.getExerciseById(exerciseId);
      if (!exercise) {
        throw new NotFoundError('Nie znaleziono ćwiczenia.');
      }

      const rows = db
        .prepare(
          `
          SELECT
            w.id AS workoutId,
            w.name AS workoutName,
            COALESCE(w.finished_at, w.started_at) AS date,
            we.id AS workoutExerciseId,
            ws.weight_kg AS weightKg,
            ws.reps,
            ws.rpe,
            ws.is_completed AS isCompleted
          FROM workout_exercises we
          INNER JOIN workouts w ON w.id = we.workout_id
          INNER JOIN workout_sets ws ON ws.workout_exercise_id = we.id
          WHERE we.exercise_id = ?
            AND w.status = 'completed'
          ORDER BY COALESCE(w.finished_at, w.started_at) ASC, ws.set_number ASC
        `,
        )
        .all(exerciseId);

      const sessionMap = new Map();
      for (const row of rows) {
        const key = row.workoutExerciseId;
        if (!sessionMap.has(key)) {
          sessionMap.set(key, {
            workoutId: row.workoutId,
            workoutName: row.workoutName,
            date: row.date,
            sets: [],
          });
        }
        sessionMap.get(key).sets.push({
          weightKg: Number(row.weightKg),
          reps: Number(row.reps),
          rpe: row.rpe === null ? null : Number(row.rpe),
          isCompleted: Boolean(row.isCompleted),
        });
      }

      const progress = computeExerciseProgress(Array.from(sessionMap.values()));
      return {
        exercise,
        ...progress,
      };
    },

    listWorkouts({ status, from, to } = {}) {
      const conditions = [];
      const params = [];

      if (status) {
        conditions.push('w.status = ?');
        params.push(status);
      }
      if (from) {
        conditions.push('w.started_at >= ?');
        params.push(from);
      }
      if (to) {
        conditions.push('w.started_at <= ?');
        params.push(to);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const workouts = db
        .prepare(
          `
          SELECT
            w.id,
            w.name,
            w.status,
            w.started_at AS startedAt,
            w.finished_at AS finishedAt,
            w.notes
          FROM workouts w
          ${whereClause}
          ORDER BY w.started_at DESC
        `,
        )
        .all(...params);

      return workouts.map((w) => {
        const exercises = db
          .prepare(
            `
            SELECT
              we.id,
              e.name AS exerciseName,
              e.muscle_group AS muscleGroup
            FROM workout_exercises we
            INNER JOIN exercises e ON e.id = we.exercise_id
            WHERE we.workout_id = ?
            ORDER BY we.sort_order ASC
          `,
          )
          .all(w.id);

        const sets = db
          .prepare(
            `
            SELECT
              ws.weight_kg AS weightKg,
              ws.reps,
              ws.is_completed AS isCompleted
            FROM workout_sets ws
            INNER JOIN workout_exercises we ON we.id = ws.workout_exercise_id
            WHERE we.workout_id = ?
          `,
          )
          .all(w.id);

        let completedSets = 0;
        let totalVolumeKg = 0;
        for (const s of sets) {
          if (s.isCompleted) {
            completedSets += 1;
            totalVolumeKg += calculateSetVolume(s.weightKg, s.reps);
          }
        }

        const durationSeconds = computeDurationSeconds(w.startedAt, w.finishedAt);

        return {
          id: w.id,
          name: w.name,
          status: w.status,
          startedAt: w.startedAt,
          finishedAt: w.finishedAt,
          notes: w.notes,
          durationSeconds,
          exercisesCount: exercises.length,
          exerciseNames: exercises.map((e) => e.exerciseName),
          muscleGroups: [...new Set(exercises.map((e) => e.muscleGroup))],
          totalSets: sets.length,
          completedSets,
          totalVolumeKg: round1(totalVolumeKg),
        };
      });
    },

    getActiveWorkout() {
      const row = db
        .prepare(
          `
          SELECT id
          FROM workouts
          WHERE status = 'in_progress'
          ORDER BY started_at DESC
          LIMIT 1
        `,
        )
        .get();
      return row ? this.getWorkoutById(row.id) : null;
    },

    getWorkoutById(id) {
      const workout = db
        .prepare(
          `
          SELECT
            id,
            name,
            status,
            started_at AS startedAt,
            finished_at AS finishedAt,
            notes
          FROM workouts
          WHERE id = ?
        `,
        )
        .get(id);

      if (!workout) {
        return null;
      }

      const workoutExercises = db
        .prepare(
          `
          SELECT
            we.id,
            we.workout_id AS workoutId,
            we.exercise_id AS exerciseId,
            we.sort_order AS sortOrder,
            we.notes,
            e.name AS exerciseName,
            e.muscle_group AS muscleGroup
          FROM workout_exercises we
          INNER JOIN exercises e ON e.id = we.exercise_id
          WHERE we.workout_id = ?
          ORDER BY we.sort_order ASC
        `,
        )
        .all(id);

      let totalSets = 0;
      let completedSets = 0;
      let totalVolumeKg = 0;

      const enrichedExercises = workoutExercises.map((we) => {
        const sets = db
          .prepare(
            `
            SELECT
              id,
              workout_exercise_id AS workoutExerciseId,
              set_number AS setNumber,
              weight_kg AS weightKg,
              reps,
              rpe,
              is_completed AS isCompleted,
              completed_at AS completedAt
            FROM workout_sets
            WHERE workout_exercise_id = ?
            ORDER BY set_number ASC
          `,
          )
          .all(we.id)
          .map(mapSetRow);

        let exerciseVolume = 0;
        for (const s of sets) {
          totalSets += 1;
          if (s.isCompleted) {
            completedSets += 1;
            const vol = calculateSetVolume(s.weightKg, s.reps);
            exerciseVolume += vol;
            totalVolumeKg += vol;
          }
        }

        const previousPerformance =
          workout.status === 'in_progress'
            ? this.getPreviousExercisePerformance(we.exerciseId, workout.id)
            : null;

        return {
          id: we.id,
          workoutId: we.workoutId,
          exerciseId: we.exerciseId,
          exerciseName: we.exerciseName,
          muscleGroup: we.muscleGroup,
          sortOrder: we.sortOrder,
          notes: we.notes,
          volumeKg: round1(exerciseVolume),
          sets,
          previousPerformance,
        };
      });

      return {
        id: workout.id,
        name: workout.name,
        status: workout.status,
        startedAt: workout.startedAt,
        finishedAt: workout.finishedAt,
        notes: workout.notes,
        durationSeconds: computeDurationSeconds(workout.startedAt, workout.finishedAt),
        totalSets,
        completedSets,
        totalVolumeKg: round1(totalVolumeKg),
        exercises: enrichedExercises,
      };
    },

    createWorkout({ name, notes = null }) {
      const existingActive = this.getActiveWorkout();
      if (existingActive) {
        return existingActive;
      }

      const id = randomUUID();
      const startedAt = new Date().toISOString();
      db.prepare(
        `
        INSERT INTO workouts (id, name, status, started_at, finished_at, notes)
        VALUES (?, ?, 'in_progress', ?, NULL, ?)
      `,
      ).run(id, name, startedAt, notes);

      return this.getWorkoutById(id);
    },

    updateWorkout(id, patch) {
      const existing = db
        .prepare('SELECT id, name, status, started_at AS startedAt, finished_at AS finishedAt, notes FROM workouts WHERE id = ?')
        .get(id);

      if (!existing) {
        throw new NotFoundError('Nie znaleziono treningu.');
      }

      const nextName = patch.name ?? existing.name;
      const nextNotes = patch.notes !== undefined ? patch.notes : existing.notes;
      const nextStatus = patch.status ?? existing.status;
      let nextFinishedAt = existing.finishedAt;

      if (nextStatus === 'completed' && !nextFinishedAt) {
        nextFinishedAt = new Date().toISOString();
      } else if (nextStatus === 'in_progress') {
        nextFinishedAt = null;
      }

      db.prepare('UPDATE workouts SET name = ?, status = ?, finished_at = ?, notes = ? WHERE id = ?').run(
        nextName,
        nextStatus,
        nextFinishedAt,
        nextNotes,
        id,
      );

      return this.getWorkoutById(id);
    },

    deleteWorkout(id) {
      const existing = db.prepare('SELECT id FROM workouts WHERE id = ?').get(id);
      if (!existing) {
        throw new NotFoundError('Nie znaleziono treningu.');
      }
      db.prepare('DELETE FROM workouts WHERE id = ?').run(id);
      return { id, deleted: true };
    },

    addExerciseToWorkout(workoutId, exerciseId) {
      const workout = db.prepare('SELECT id FROM workouts WHERE id = ?').get(workoutId);
      if (!workout) {
        throw new NotFoundError('Nie znaleziono treningu.');
      }
      const exercise = db.prepare('SELECT id FROM exercises WHERE id = ?').get(exerciseId);
      if (!exercise) {
        throw new NotFoundError('Nie znaleziono ćwiczenia.');
      }

      const maxOrder = db
        .prepare('SELECT COALESCE(MAX(sort_order), -1) AS maxOrder FROM workout_exercises WHERE workout_id = ?')
        .get(workoutId).maxOrder;

      const weId = randomUUID();
      const setId = randomUUID();

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(
          `
          INSERT INTO workout_exercises (id, workout_id, exercise_id, sort_order, notes)
          VALUES (?, ?, ?, ?, NULL)
        `,
        ).run(weId, workoutId, exerciseId, maxOrder + 1);

        db.prepare(
          `
          INSERT INTO workout_sets (id, workout_exercise_id, set_number, weight_kg, reps, rpe, is_completed, completed_at)
          VALUES (?, ?, 1, 0, 0, NULL, 0, NULL)
        `,
        ).run(setId, weId);

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      return this.getWorkoutById(workoutId);
    },

    removeExerciseFromWorkout(workoutId, workoutExerciseId) {
      const row = db
        .prepare('SELECT id FROM workout_exercises WHERE id = ? AND workout_id = ?')
        .get(workoutExerciseId, workoutId);
      if (!row) {
        throw new NotFoundError('Nie znaleziono ćwiczenia w tym treningu.');
      }
      db.prepare('DELETE FROM workout_exercises WHERE id = ?').run(workoutExerciseId);
      return this.getWorkoutById(workoutId);
    },

    addSetToWorkoutExercise(workoutId, workoutExerciseId, initialValues = {}) {
      const row = db
        .prepare('SELECT id FROM workout_exercises WHERE id = ? AND workout_id = ?')
        .get(workoutExerciseId, workoutId);
      if (!row) {
        throw new NotFoundError('Nie znaleziono ćwiczenia w tym treningu.');
      }

      const lastSet = db
        .prepare(
          `
          SELECT set_number AS setNumber, weight_kg AS weightKg, reps, rpe
          FROM workout_sets
          WHERE workout_exercise_id = ?
          ORDER BY set_number DESC
          LIMIT 1
        `,
        )
        .get(workoutExerciseId);

      const nextSetNumber = lastSet ? lastSet.setNumber + 1 : 1;
      const weightKg = initialValues.weightKg ?? (lastSet ? Number(lastSet.weightKg) : 0);
      const reps = initialValues.reps ?? (lastSet ? Number(lastSet.reps) : 0);
      const rpe = initialValues.rpe ?? null;

      const setId = randomUUID();
      db.prepare(
        `
        INSERT INTO workout_sets (id, workout_exercise_id, set_number, weight_kg, reps, rpe, is_completed, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, NULL)
      `,
      ).run(setId, workoutExerciseId, nextSetNumber, weightKg, reps, rpe);

      const inserted = db
        .prepare(
          `
          SELECT
            id,
            workout_exercise_id AS workoutExerciseId,
            set_number AS setNumber,
            weight_kg AS weightKg,
            reps,
            rpe,
            is_completed AS isCompleted,
            completed_at AS completedAt
          FROM workout_sets
          WHERE id = ?
        `,
        )
        .get(setId);

      return mapSetRow(inserted);
    },

    updateSet(setId, patch) {
      const existing = db
        .prepare(
          `
          SELECT
            id,
            workout_exercise_id AS workoutExerciseId,
            set_number AS setNumber,
            weight_kg AS weightKg,
            reps,
            rpe,
            is_completed AS isCompleted,
            completed_at AS completedAt
          FROM workout_sets
          WHERE id = ?
        `,
        )
        .get(setId);

      if (!existing) {
        throw new NotFoundError('Nie znaleziono serii.');
      }

      const nextWeight = patch.weightKg !== undefined ? patch.weightKg : Number(existing.weightKg);
      const nextReps = patch.reps !== undefined ? patch.reps : Number(existing.reps);
      const nextRpe = patch.rpe !== undefined ? patch.rpe : existing.rpe;
      const nextCompleted = patch.isCompleted !== undefined ? patch.isCompleted : Boolean(existing.isCompleted);

      let nextCompletedAt = existing.completedAt;
      if (nextCompleted && !existing.isCompleted) {
        nextCompletedAt = new Date().toISOString();
      } else if (!nextCompleted) {
        nextCompletedAt = null;
      }

      db.prepare(
        `
        UPDATE workout_sets
        SET weight_kg = ?, reps = ?, rpe = ?, is_completed = ?, completed_at = ?
        WHERE id = ?
      `,
      ).run(nextWeight, nextReps, nextRpe, nextCompleted ? 1 : 0, nextCompletedAt, setId);

      const updated = db
        .prepare(
          `
          SELECT
            id,
            workout_exercise_id AS workoutExerciseId,
            set_number AS setNumber,
            weight_kg AS weightKg,
            reps,
            rpe,
            is_completed AS isCompleted,
            completed_at AS completedAt
          FROM workout_sets
          WHERE id = ?
        `,
        )
        .get(setId);

      return mapSetRow(updated);
    },

    deleteSet(setId) {
      const existing = db
        .prepare('SELECT id, workout_exercise_id AS workoutExerciseId FROM workout_sets WHERE id = ?')
        .get(setId);
      if (!existing) {
        throw new NotFoundError('Nie znaleziono serii.');
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('DELETE FROM workout_sets WHERE id = ?').run(setId);
        const remaining = db
          .prepare('SELECT id FROM workout_sets WHERE workout_exercise_id = ? ORDER BY set_number ASC')
          .all(existing.workoutExerciseId);
        const updateStmt = db.prepare('UPDATE workout_sets SET set_number = ? WHERE id = ?');
        remaining.forEach((row, index) => {
          updateStmt.run(index + 1, row.id);
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      return { id: setId, deleted: true };
    },

    exportBackup() {
      const exercises = db
        .prepare(
          `
          SELECT
            id,
            name,
            muscle_group AS muscleGroup,
            is_custom AS isCustom,
            is_archived AS isArchived,
            notes,
            created_at AS createdAt
          FROM exercises
          ORDER BY created_at ASC, id ASC
        `,
        )
        .all()
        .map((r) => ({
          id: r.id,
          name: r.name,
          muscleGroup: r.muscleGroup,
          isCustom: Boolean(r.isCustom),
          isArchived: Boolean(r.isArchived),
          notes: r.notes,
          createdAt: r.createdAt,
        }));

      const workouts = db
        .prepare(
          `
          SELECT
            id,
            name,
            status,
            started_at AS startedAt,
            finished_at AS finishedAt,
            notes
          FROM workouts
          ORDER BY started_at ASC
        `,
        )
        .all()
        .map((r) => ({ ...r }));

      const workoutExercises = db
        .prepare(
          `
          SELECT
            id,
            workout_id AS workoutId,
            exercise_id AS exerciseId,
            sort_order AS sortOrder,
            notes
          FROM workout_exercises
          ORDER BY workout_id ASC, sort_order ASC
        `,
        )
        .all()
        .map((r) => ({ ...r }));

      const workoutSets = db
        .prepare(
          `
          SELECT
            id,
            workout_exercise_id AS workoutExerciseId,
            set_number AS setNumber,
            weight_kg AS weightKg,
            reps,
            rpe,
            is_completed AS isCompleted,
            completed_at AS completedAt
          FROM workout_sets
          ORDER BY workout_exercise_id ASC, set_number ASC
        `,
        )
        .all()
        .map(mapSetRow);

      return {
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        data: {
          exercises,
          workouts,
          workoutExercises,
          workoutSets,
        },
      };
    },

    importBackup(validatedBackup) {
      const { exercises, workouts, workoutExercises, workoutSets } = validatedBackup.data;

      if (exercises.length === 0) {
        throw new ValidationError('Kopia zapasowa musi zawierać co najmniej jedno ćwiczenie.');
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec('DELETE FROM workout_sets;');
        db.exec('DELETE FROM workout_exercises;');
        db.exec('DELETE FROM workouts;');
        db.exec('DELETE FROM exercises;');

        const insertEx = db.prepare(
          `
          INSERT INTO exercises (id, name, muscle_group, is_custom, is_archived, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        );
        for (const ex of exercises) {
          insertEx.run(
            ex.id,
            ex.name,
            ex.muscleGroup,
            ex.isCustom ? 1 : 0,
            ex.isArchived ? 1 : 0,
            ex.notes,
            ex.createdAt,
          );
        }

        const insertWorkout = db.prepare(
          `
          INSERT INTO workouts (id, name, status, started_at, finished_at, notes)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        );
        for (const w of workouts) {
          insertWorkout.run(w.id, w.name, w.status, w.startedAt, w.finishedAt, w.notes);
        }

        const insertWe = db.prepare(
          `
          INSERT INTO workout_exercises (id, workout_id, exercise_id, sort_order, notes)
          VALUES (?, ?, ?, ?, ?)
        `,
        );
        for (const we of workoutExercises) {
          insertWe.run(we.id, we.workoutId, we.exerciseId, we.sortOrder, we.notes);
        }

        const insertSet = db.prepare(
          `
          INSERT INTO workout_sets (id, workout_exercise_id, set_number, weight_kg, reps, rpe, is_completed, completed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        );
        for (const s of workoutSets) {
          insertSet.run(
            s.id,
            s.workoutExerciseId,
            s.setNumber,
            s.weightKg,
            s.reps,
            s.rpe,
            s.isCompleted ? 1 : 0,
            s.completedAt,
          );
        }

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      return {
        imported: {
          exercises: exercises.length,
          workouts: workouts.length,
          workoutExercises: workoutExercises.length,
          workoutSets: workoutSets.length,
        },
      };
    },
  };
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      muscle_group TEXT NOT NULL,
      is_custom INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workouts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress',
      started_at TEXT NOT NULL,
      finished_at TEXT,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS workout_exercises (
      id TEXT PRIMARY KEY,
      workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
      exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
      sort_order INTEGER NOT NULL,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS workout_sets (
      id TEXT PRIMARY KEY,
      workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
      set_number INTEGER NOT NULL,
      weight_kg REAL NOT NULL DEFAULT 0,
      reps INTEGER NOT NULL DEFAULT 0,
      rpe REAL,
      is_completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_exercises_muscle_group ON exercises(muscle_group);
    CREATE INDEX IF NOT EXISTS idx_workouts_status_started ON workouts(status, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_workout_exercises_workout_order ON workout_exercises(workout_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_workout_exercises_exercise ON workout_exercises(exercise_id);
    CREATE INDEX IF NOT EXISTS idx_workout_sets_we_number ON workout_sets(workout_exercise_id, set_number);
  `);
}

function seedDefaultExercises(db) {
  const count = db.prepare('SELECT COUNT(*) AS count FROM exercises').get().count;
  if (count > 0) {
    return;
  }

  const now = new Date().toISOString();
  const stmt = db.prepare(
    `
    INSERT INTO exercises (id, name, muscle_group, is_custom, is_archived, notes, created_at)
    VALUES (?, ?, ?, 0, 0, NULL, ?)
  `,
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const ex of DEFAULT_EXERCISES) {
      stmt.run(ex.id, ex.name, ex.muscleGroup, now);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function mapExerciseRow(row) {
  return {
    id: row.id,
    name: row.name,
    muscleGroup: row.muscleGroup,
    isCustom: Boolean(row.isCustom),
    isArchived: Boolean(row.isArchived),
    notes: row.notes ?? null,
    createdAt: row.createdAt,
    ...(row.sessionsCount !== undefined ? { sessionsCount: Number(row.sessionsCount) } : {}),
  };
}

function mapSetRow(row) {
  return {
    id: row.id,
    ...(row.workoutExerciseId !== undefined ? { workoutExerciseId: row.workoutExerciseId } : {}),
    setNumber: Number(row.setNumber),
    weightKg: Number(row.weightKg),
    reps: Number(row.reps),
    rpe: row.rpe === null || row.rpe === undefined ? null : Number(row.rpe),
    isCompleted: Boolean(row.isCompleted),
    ...(row.completedAt !== undefined ? { completedAt: row.completedAt } : {}),
  };
}

function computeDurationSeconds(startedAt, finishedAt) {
  const start = Date.parse(startedAt);
  const end = finishedAt ? Date.parse(finishedAt) : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
    return 0;
  }
  return Math.floor((end - start) / 1000);
}
