import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateEstimated1RM, calculateSetVolume, computeExerciseProgress } from '../src/metrics.mjs';

test('calculateEstimated1RM liczy poprawnie wzór Epleya oraz przypadki brzegowe', () => {
  assert.equal(calculateEstimated1RM(100, 1), 100);
  assert.equal(calculateEstimated1RM(100, 10), 133.3);
  assert.equal(calculateEstimated1RM(80, 6), 96);
  assert.equal(calculateEstimated1RM(0, 10), 0);
  assert.equal(calculateEstimated1RM(100, 0), 0);
  assert.equal(calculateEstimated1RM(-20, 5), 0);
});

test('calculateSetVolume liczy objętość dla pojedynczej serii', () => {
  assert.equal(calculateSetVolume(82.5, 8), 660);
  assert.equal(calculateSetVolume(0, 10), 0);
  assert.equal(calculateSetVolume(50, 0), 0);
});

test('computeExerciseProgress ignoruje nieukończone serie i wylicza rekordy PR', () => {
  const result = computeExerciseProgress([
    {
      workoutId: 'w1',
      workoutName: 'Push 1',
      date: '2026-10-01T10:00:00.000Z',
      sets: [
        { weightKg: 80, reps: 8, rpe: 8, isCompleted: true },
        { weightKg: 85, reps: 6, rpe: 8.5, isCompleted: true },
        { weightKg: 120, reps: 5, rpe: 10, isCompleted: false },
      ],
    },
    {
      workoutId: 'w2',
      workoutName: 'Push 2',
      date: '2026-10-05T10:00:00.000Z',
      sets: [
        { weightKg: 90, reps: 5, rpe: 8.5, isCompleted: true },
        { weightKg: 90, reps: 5, rpe: 9, isCompleted: true },
      ],
    },
  ]);

  assert.equal(result.summary.sessionsCount, 2);
  assert.equal(result.summary.totalCompletedSets, 4);
  assert.equal(result.summary.bestWeightKg, 90);
  assert.equal(result.summary.bestEstimated1RM, 105);
  assert.equal(result.summary.bestSessionVolumeKg, 1150);
  assert.equal(result.points[0].volumeKg, 1150);
  assert.equal(result.points[1].estimated1RM, 105);
});
