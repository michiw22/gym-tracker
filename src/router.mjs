import {
  ValidationError,
  validateBackupPayload,
  validateExercisePayload,
  validateSetPayload,
  validateWorkoutCreatePayload,
  validateWorkoutUpdatePayload,
} from './validation.mjs';
import { ConflictError, NotFoundError } from './db.mjs';

const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB (wystarczy na duże kopie JSON)

export function createApiHandler(store) {
  return async function handleApiRequest(req, res, url) {
    const method = req.method || 'GET';
    const pathname = url.pathname;

    try {
      // GET /api/health
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { status: 'ok', timestamp: new Date().toISOString() });
      }

      // /api/exercises
      if (pathname === '/api/exercises') {
        if (method === 'GET') {
          const muscleGroup = url.searchParams.get('muscleGroup') || undefined;
          const q = url.searchParams.get('q') || undefined;
          const includeArchived = url.searchParams.get('includeArchived') === 'true';
          const exercises = store.listExercises({ muscleGroup, q, includeArchived });
          return sendJson(res, 200, { exercises });
        }
        if (method === 'POST') {
          const body = await readJsonBody(req);
          const validated = validateExercisePayload(body);
          const exercise = store.createExercise(validated);
          return sendJson(res, 201, { exercise });
        }
      }

      // /api/exercises/:id/previous
      const exPrevMatch = pathname.match(/^\/api\/exercises\/([^/]+)\/previous$/);
      if (exPrevMatch && method === 'GET') {
        const exerciseId = decodeURIComponent(exPrevMatch[1]);
        const excludeWorkoutId = url.searchParams.get('excludeWorkoutId') || null;
        const previous = store.getPreviousExercisePerformance(exerciseId, excludeWorkoutId);
        return sendJson(res, 200, { previous });
      }

      // /api/exercises/:id/progress
      const exProgMatch = pathname.match(/^\/api\/exercises\/([^/]+)\/progress$/);
      if (exProgMatch && method === 'GET') {
        const exerciseId = decodeURIComponent(exProgMatch[1]);
        const progress = store.getExerciseProgress(exerciseId);
        return sendJson(res, 200, progress);
      }

      // /api/exercises/:id
      const exIdMatch = pathname.match(/^\/api\/exercises\/([^/]+)$/);
      if (exIdMatch) {
        const exerciseId = decodeURIComponent(exIdMatch[1]);
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const validated = validateExercisePayload(body, { partial: true });
          const exercise = store.updateExercise(exerciseId, validated);
          return sendJson(res, 200, { exercise });
        }
        if (method === 'DELETE') {
          const result = store.deleteExercise(exerciseId);
          return sendJson(res, 200, result);
        }
      }

      // /api/workouts/active
      if (pathname === '/api/workouts/active' && method === 'GET') {
        const workout = store.getActiveWorkout();
        return sendJson(res, 200, { workout });
      }

      // /api/workouts
      if (pathname === '/api/workouts') {
        if (method === 'GET') {
          const status = url.searchParams.get('status') || undefined;
          const from = url.searchParams.get('from') || undefined;
          const to = url.searchParams.get('to') || undefined;
          const workouts = store.listWorkouts({ status, from, to });
          return sendJson(res, 200, { workouts });
        }
        if (method === 'POST') {
          const body = await readJsonBody(req, { allowEmpty: true });
          const validated = validateWorkoutCreatePayload(body);
          const workout = store.createWorkout(validated);
          return sendJson(res, 201, { workout });
        }
      }

      // /api/workouts/:id/exercises/:weId/sets
      const addSetMatch = pathname.match(/^\/api\/workouts\/([^/]+)\/exercises\/([^/]+)\/sets$/);
      if (addSetMatch && method === 'POST') {
        const workoutId = decodeURIComponent(addSetMatch[1]);
        const weId = decodeURIComponent(addSetMatch[2]);
        const body = await readJsonBody(req, { allowEmpty: true });
        const validated = body && Object.keys(body).length > 0 ? validateSetPayload(body, { partial: true }) : {};
        const set = store.addSetToWorkoutExercise(workoutId, weId, validated);
        return sendJson(res, 201, { set });
      }

      // /api/workouts/:id/exercises/:weId
      const weMatch = pathname.match(/^\/api\/workouts\/([^/]+)\/exercises\/([^/]+)$/);
      if (weMatch && method === 'DELETE') {
        const workoutId = decodeURIComponent(weMatch[1]);
        const weId = decodeURIComponent(weMatch[2]);
        const workout = store.removeExerciseFromWorkout(workoutId, weId);
        return sendJson(res, 200, { workout });
      }

      // /api/workouts/:id/exercises
      const addExMatch = pathname.match(/^\/api\/workouts\/([^/]+)\/exercises$/);
      if (addExMatch && method === 'POST') {
        const workoutId = decodeURIComponent(addExMatch[1]);
        const body = await readJsonBody(req);
        if (!body || typeof body.exerciseId !== 'string' || !body.exerciseId.trim()) {
          throw new ValidationError('Wymagane jest pole exerciseId.');
        }
        const workout = store.addExerciseToWorkout(workoutId, body.exerciseId.trim());
        return sendJson(res, 201, { workout });
      }

      // /api/workouts/:id
      const workoutIdMatch = pathname.match(/^\/api\/workouts\/([^/]+)$/);
      if (workoutIdMatch) {
        const workoutId = decodeURIComponent(workoutIdMatch[1]);
        if (method === 'GET') {
          const workout = store.getWorkoutById(workoutId);
          if (!workout) {
            throw new NotFoundError('Nie znaleziono treningu.');
          }
          return sendJson(res, 200, { workout });
        }
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const validated = validateWorkoutUpdatePayload(body);
          const workout = store.updateWorkout(workoutId, validated);
          return sendJson(res, 200, { workout });
        }
        if (method === 'DELETE') {
          const result = store.deleteWorkout(workoutId);
          return sendJson(res, 200, result);
        }
      }

      // /api/sets/:setId
      const setIdMatch = pathname.match(/^\/api\/sets\/([^/]+)$/);
      if (setIdMatch) {
        const setId = decodeURIComponent(setIdMatch[1]);
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const validated = validateSetPayload(body, { partial: true });
          const set = store.updateSet(setId, validated);
          return sendJson(res, 200, { set });
        }
        if (method === 'DELETE') {
          const result = store.deleteSet(setId);
          return sendJson(res, 200, result);
        }
      }

      // /api/backup/export
      if (pathname === '/api/backup/export' && method === 'GET') {
        const backup = store.exportBackup();
        const dateStamp = new Date().toISOString().slice(0, 10);
        const json = JSON.stringify(backup, null, 2);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="gym-tracker-backup-${dateStamp}.json"`,
          'Cache-Control': 'no-store',
        });
        res.end(json);
        return;
      }

      // /api/backup/import
      if (pathname === '/api/backup/import' && method === 'POST') {
        const body = await readJsonBody(req);
        const validated = validateBackupPayload(body);
        const result = store.importBackup(validated);
        return sendJson(res, 200, result);
      }

      return sendJson(res, 404, { error: 'Nie znaleziono endpointu API.' });
    } catch (err) {
      if (err instanceof ValidationError || err instanceof NotFoundError || err instanceof ConflictError) {
        return sendJson(res, err.status, { error: err.message });
      }
      if (err?.status === 413) {
        return sendJson(res, 413, { error: err.message });
      }
      console.error('[API Error]', err);
      return sendJson(res, 500, { error: 'Wewnętrzny błąd serwera.' });
    }
  };
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function readJsonBody(req, { allowEmpty = false } = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        const err = new Error('Rozmiar żądania przekracza dozwolony limit 5 MB.');
        err.status = 413;
        req.destroy();
        rejectPromise(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        if (allowEmpty) {
          resolvePromise({});
          return;
        }
        rejectPromise(new ValidationError('Oczekiwano danych JSON w treści żądania.'));
        return;
      }
      try {
        resolvePromise(JSON.parse(raw));
      } catch {
        rejectPromise(new ValidationError('Nieprawidłowy format JSON w treści żądania.'));
      }
    });

    req.on('error', (err) => rejectPromise(err));
  });
}
