import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../src/server.mjs';

test('pełny przepływ REST API (ćwiczenia -> trening -> serie -> progresja -> eksport/import JSON)', async () => {
  const { server } = createAppServer({ dbPath: ':memory:' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Health check & ćwiczenia
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');

    const exRes = await fetch(`${baseUrl}/api/exercises?muscleGroup=klatka`).then((r) => r.json());
    assert.equal(exRes.exercises.length, 6);

    // 2. Dodanie własnego ćwiczenia
    const createExRes = await fetch(`${baseUrl}/api/exercises`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Wyciskanie ze sztangą na skosie ujemnym', muscleGroup: 'klatka' }),
    });
    assert.equal(createExRes.status, 201);
    const { exercise: customEx } = await createExRes.json();
    assert.equal(customEx.isCustom, true);

    // 3. Walidacja błędnego RPE
    const wRes = await fetch(`${baseUrl}/api/workouts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Klatka i barki' }),
    });
    assert.equal(wRes.status, 201);
    const { workout } = await wRes.json();

    const addExRes = await fetch(`${baseUrl}/api/workouts/${workout.id}/exercises`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exerciseId: customEx.id }),
    }).then((r) => r.json());

    const setId = addExRes.workout.exercises[0].sets[0].id;

    const badRpe = await fetch(`${baseUrl}/api/sets/${setId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rpe: 12 }),
    });
    assert.equal(badRpe.status, 400);

    // 4. Poprawny zapis serii i zakończenie treningu
    const okSet = await fetch(`${baseUrl}/api/sets/${setId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weightKg: 100, reps: 5, rpe: 8.5, isCompleted: true }),
    });
    assert.equal(okSet.status, 200);

    const finishRes = await fetch(`${baseUrl}/api/workouts/${workout.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed' }),
    });
    assert.equal(finishRes.status, 200);

    // 5. Progresja
    const prog = await fetch(`${baseUrl}/api/exercises/${customEx.id}/progress`).then((r) => r.json());
    assert.equal(prog.summary.sessionsCount, 1);
    assert.equal(prog.summary.bestEstimated1RM, 116.7);
    assert.equal(prog.summary.bestSessionVolumeKg, 500);

    // 6. Eksport i import JSON
    const exportRes = await fetch(`${baseUrl}/api/backup/export`);
    assert.equal(exportRes.status, 200);
    const backup = await exportRes.json();
    assert.equal(backup.schemaVersion, 1);
    assert.equal(backup.data.workouts.length, 1);

    const importRes = await fetch(`${baseUrl}/api/backup/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(backup),
    });
    assert.equal(importRes.status, 200);

    // 7. Serwowanie statycznego index.html
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Gym Tracker/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
