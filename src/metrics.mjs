/**
 * Oblicza szacowane 1RM (wzór Epleya) dla pojedynczej serii.
 * Dla reps === 1 zwraca ciężar bez korekty.
 * Dla ciężaru <= 0 lub powtórzeń <= 0 zwraca 0.
 */
export function calculateEstimated1RM(weightKg, reps) {
  const weight = Number(weightKg);
  const repCount = Number(reps);
  if (!Number.isFinite(weight) || !Number.isFinite(repCount) || weight <= 0 || repCount <= 0) {
    return 0;
  }
  if (repCount === 1) {
    return round1(weight);
  }
  return round1(weight * (1 + repCount / 30));
}

/**
 * Oblicza objętość (ciężar * powtórzenia) dla pojedynczej serii.
 */
export function calculateSetVolume(weightKg, reps) {
  const weight = Number(weightKg);
  const repCount = Number(reps);
  if (!Number.isFinite(weight) || !Number.isFinite(repCount) || weight <= 0 || repCount <= 0) {
    return 0;
  }
  return round1(weight * repCount);
}

/**
 * Oblicza statystyki progresji dla listy sesji jednego ćwiczenia.
 * Każda sesja ma postać: { workoutId, workoutName, date, sets: [{ weightKg, reps, rpe, isCompleted }] }
 */
export function computeExerciseProgress(sessions) {
  const points = [];
  let bestE1rm = 0;
  let bestWeight = 0;
  let bestVolume = 0;
  let totalCompletedSets = 0;

  for (const session of sessions) {
    const completedSets = session.sets.filter(
      (s) => Boolean(s.isCompleted) && Number(s.reps) > 0 && Number(s.weightKg) >= 0,
    );

    if (completedSets.length === 0) {
      continue;
    }

    let sessionMaxE1rm = 0;
    let sessionMaxWeight = 0;
    let sessionVolume = 0;
    let topSet = null;

    for (const set of completedSets) {
      const e1rm = calculateEstimated1RM(set.weightKg, set.reps);
      const volume = calculateSetVolume(set.weightKg, set.reps);
      sessionVolume += volume;
      totalCompletedSets += 1;

      if (set.weightKg > sessionMaxWeight) {
        sessionMaxWeight = set.weightKg;
      }

      if (
        e1rm > sessionMaxE1rm ||
        (e1rm === sessionMaxE1rm && (!topSet || set.weightKg > topSet.weightKg))
      ) {
        sessionMaxE1rm = e1rm;
        topSet = {
          weightKg: round1(set.weightKg),
          reps: set.reps,
          rpe: set.rpe ?? null,
        };
      }
    }

    sessionVolume = round1(sessionVolume);
    sessionMaxWeight = round1(sessionMaxWeight);
    sessionMaxE1rm = round1(sessionMaxE1rm);

    if (sessionMaxE1rm > bestE1rm) bestE1rm = sessionMaxE1rm;
    if (sessionMaxWeight > bestWeight) bestWeight = sessionMaxWeight;
    if (sessionVolume > bestVolume) bestVolume = sessionVolume;

    points.push({
      workoutId: session.workoutId,
      workoutName: session.workoutName,
      date: session.date,
      estimated1RM: sessionMaxE1rm,
      maxWeightKg: sessionMaxWeight,
      volumeKg: sessionVolume,
      completedSets: completedSets.length,
      topSet,
    });
  }

  return {
    summary: {
      sessionsCount: points.length,
      totalCompletedSets,
      bestEstimated1RM: round1(bestE1rm),
      bestWeightKg: round1(bestWeight),
      bestSessionVolumeKg: round1(bestVolume),
    },
    points,
  };
}

export function round1(value) {
  return Math.round((Number(value) + Number.EPSILON) * 10) / 10;
}
