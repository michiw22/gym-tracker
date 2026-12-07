async function request(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const bodyStr = typeof options.body === 'string' ? options.body : '';

  if (typeof window !== 'undefined' && window.GymNative && typeof window.GymNative.callApi === 'function') {
    const raw = window.GymNative.callApi(method, path, bodyStr);
    const parsed = JSON.parse(raw);
    if (parsed.status >= 400) {
      throw new Error(parsed.body?.error || `Błąd żądania (${parsed.status})`);
    }
    return parsed.body;
  }

  const res = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new Error(data?.error || `Błąd żądania (${res.status})`);
  }

  return data;
}

export const api = {
  // Ćwiczenia
  listExercises(params = {}) {
    const query = new URLSearchParams();
    if (params.muscleGroup) query.set('muscleGroup', params.muscleGroup);
    if (params.q) query.set('q', params.q);
    if (params.includeArchived) query.set('includeArchived', 'true');
    const qs = query.toString();
    return request(`/api/exercises${qs ? `?${qs}` : ''}`);
  },

  createExercise(payload) {
    return request('/api/exercises', { method: 'POST', body: JSON.stringify(payload) });
  },

  updateExercise(id, payload) {
    return request(`/api/exercises/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteExercise(id) {
    return request(`/api/exercises/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  getExerciseProgress(id) {
    return request(`/api/exercises/${encodeURIComponent(id)}/progress`);
  },

  // Treningi
  getActiveWorkout() {
    return request('/api/workouts/active');
  },

  listWorkouts(params = {}) {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.from) query.set('from', params.from);
    if (params.to) query.set('to', params.to);
    const qs = query.toString();
    return request(`/api/workouts${qs ? `?${qs}` : ''}`);
  },

  getWorkout(id) {
    return request(`/api/workouts/${encodeURIComponent(id)}`);
  },

  createWorkout(payload = {}) {
    return request('/api/workouts', { method: 'POST', body: JSON.stringify(payload) });
  },

  updateWorkout(id, payload) {
    return request(`/api/workouts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteWorkout(id) {
    return request(`/api/workouts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  addExerciseToWorkout(workoutId, exerciseId) {
    return request(`/api/workouts/${encodeURIComponent(workoutId)}/exercises`, {
      method: 'POST',
      body: JSON.stringify({ exerciseId }),
    });
  },

  removeExerciseFromWorkout(workoutId, workoutExerciseId) {
    return request(
      `/api/workouts/${encodeURIComponent(workoutId)}/exercises/${encodeURIComponent(workoutExerciseId)}`,
      { method: 'DELETE' },
    );
  },

  addSet(workoutId, workoutExerciseId, payload = {}) {
    return request(
      `/api/workouts/${encodeURIComponent(workoutId)}/exercises/${encodeURIComponent(workoutExerciseId)}/sets`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  updateSet(setId, payload) {
    return request(`/api/sets/${encodeURIComponent(setId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteSet(setId) {
    return request(`/api/sets/${encodeURIComponent(setId)}`, { method: 'DELETE' });
  },

  // Kopia zapasowa
  importBackup(backupJson) {
    return request('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify(backupJson),
    });
  },
};
