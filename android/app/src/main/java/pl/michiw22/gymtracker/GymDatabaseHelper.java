package pl.michiw22.gymtracker;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.UUID;

public class GymDatabaseHelper extends SQLiteOpenHelper {

    public static final String DB_NAME = "gym-tracker.db";
    public static final int DB_VERSION = 1;
    public static final int BACKUP_SCHEMA_VERSION = 1;

    private static final Set<String> MUSCLE_GROUP_IDS = new HashSet<>(
            Arrays.asList("klatka", "plecy", "nogi", "barki", "ramiona", "brzuch")
    );

    private static final String[][] DEFAULT_EXERCISES = new String[][]{
            // Klatka
            {"ex-bench-press", "Wyciskanie sztangi na ławce płaskiej", "klatka"},
            {"ex-incline-db-press", "Wyciskanie hantli na ławce skośnej", "klatka"},
            {"ex-chest-dips", "Pompki na poręczach (dipy)", "klatka"},
            {"ex-cable-fly", "Rozpiętki na bramie", "klatka"},
            {"ex-db-bench-press", "Wyciskanie hantli na ławce płaskiej", "klatka"},
            {"ex-machine-chest-press", "Wyciskanie na maszynie (klatka)", "klatka"},
            // Plecy
            {"ex-deadlift", "Martwy ciąg klasyczny", "plecy"},
            {"ex-pull-ups", "Podciąganie na drążku nachwytem", "plecy"},
            {"ex-barbell-row", "Wiosłowanie sztangą w opadzie", "plecy"},
            {"ex-lat-pulldown", "Ściąganie drążka wyciągu górnego", "plecy"},
            {"ex-seated-cable-row", "Wiosłowanie na wyciągu dolnym", "plecy"},
            {"ex-single-arm-db-row", "Wiosłowanie hantlem jednorącz", "plecy"},
            // Nogi
            {"ex-back-squat", "Przysiad ze sztangą na plecach", "nogi"},
            {"ex-rdl", "Rumuński martwy ciąg (RDL)", "nogi"},
            {"ex-leg-press", "Wypychanie nóg na suwnicy", "nogi"},
            {"ex-bulgarian-split-squat", "Przysiad bułgarski z hantlami", "nogi"},
            {"ex-leg-curl", "Uginanie nóg na maszynie (dwugłowe)", "nogi"},
            {"ex-calf-raise", "Wspięcia na palce stojąc", "nogi"},
            // Barki
            {"ex-ohp", "Wyciskanie żołnierskie sztangą (OHP)", "barki"},
            {"ex-seated-db-ohp", "Wyciskanie hantli nad głowę siedząc", "barki"},
            {"ex-lateral-raise", "Wznosy hantli bokiem", "barki"},
            {"ex-face-pull", "Face pull na wyciągu górnym", "barki"},
            {"ex-rear-delt-fly", "Odwrotne rozpiętki na maszynie", "barki"},
            {"ex-cable-lateral-raise", "Wznosy ramienia bokiem na wyciągu", "barki"},
            // Ramiona
            {"ex-barbell-curl", "Uginanie ramion ze sztangą (biceps)", "ramiona"},
            {"ex-hammer-curl", "Uginanie młotkowe z hantlami", "ramiona"},
            {"ex-incline-db-curl", "Uginanie ramion z hantlami na skosie", "ramiona"},
            {"ex-triceps-pushdown", "Prostowanie ramion na wyciągu (triceps)", "ramiona"},
            {"ex-skull-crusher", "Wyciskanie francuskie sztangą łamaną", "ramiona"},
            {"ex-overhead-triceps-ext", "Prostowanie ramion z linką nad głową", "ramiona"},
            // Brzuch
            {"ex-hanging-leg-raise", "Unoszenie nóg w zwisie na drążku", "brzuch"},
            {"ex-cable-crunch", "Allahy (spięcia brzucha na wyciągu)", "brzuch"},
            {"ex-ab-wheel", "Kółko do brzucha (Ab Wheel)", "brzuch"},
            {"ex-plank-weighted", "Deska z obciążeniem (Plank)", "brzuch"},
            {"ex-pallof-press", "Pallof press na wyciągu", "brzuch"},
            {"ex-dead-bug", "Dead bug z kontrolą oddechu", "brzuch"},
    };

    public static class ApiException extends Exception {
        public final int status;

        public ApiException(int status, String message) {
            super(message);
            this.status = status;
        }
    }

    public GymDatabaseHelper(Context context) {
        super(context, DB_NAME, null, DB_VERSION);
    }

    @Override
    public void onConfigure(SQLiteDatabase db) {
        super.onConfigure(db);
        db.setForeignKeyConstraintsEnabled(true);
        db.enableWriteAheadLogging();
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL(
                "CREATE TABLE IF NOT EXISTS exercises (" +
                        "id TEXT PRIMARY KEY, " +
                        "name TEXT NOT NULL, " +
                        "muscle_group TEXT NOT NULL, " +
                        "is_custom INTEGER NOT NULL DEFAULT 0, " +
                        "is_archived INTEGER NOT NULL DEFAULT 0, " +
                        "notes TEXT, " +
                        "created_at TEXT NOT NULL)"
        );

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS workouts (" +
                        "id TEXT PRIMARY KEY, " +
                        "name TEXT NOT NULL, " +
                        "status TEXT NOT NULL DEFAULT 'in_progress', " +
                        "started_at TEXT NOT NULL, " +
                        "finished_at TEXT, " +
                        "notes TEXT)"
        );

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS workout_exercises (" +
                        "id TEXT PRIMARY KEY, " +
                        "workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE, " +
                        "exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT, " +
                        "sort_order INTEGER NOT NULL, " +
                        "notes TEXT)"
        );

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS workout_sets (" +
                        "id TEXT PRIMARY KEY, " +
                        "workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE, " +
                        "set_number INTEGER NOT NULL, " +
                        "weight_kg REAL NOT NULL DEFAULT 0, " +
                        "reps INTEGER NOT NULL DEFAULT 0, " +
                        "rpe REAL, " +
                        "is_completed INTEGER NOT NULL DEFAULT 0, " +
                        "completed_at TEXT)"
        );

        db.execSQL("CREATE INDEX IF NOT EXISTS idx_exercises_muscle_group ON exercises(muscle_group)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_workouts_status_started ON workouts(status, started_at DESC)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_workout_exercises_workout_order ON workout_exercises(workout_id, sort_order)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_workout_exercises_exercise ON workout_exercises(exercise_id)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_workout_sets_we_number ON workout_sets(workout_exercise_id, set_number)");

        seedDefaults(db);
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        // Wersja 1 schematu — brak migracji
    }

    private void seedDefaults(SQLiteDatabase db) {
        String now = nowIso();
        db.beginTransaction();
        try {
            for (String[] ex : DEFAULT_EXERCISES) {
                ContentValues cv = new ContentValues();
                cv.put("id", ex[0]);
                cv.put("name", ex[1]);
                cv.put("muscle_group", ex[2]);
                cv.put("is_custom", 0);
                cv.put("is_archived", 0);
                cv.putNull("notes");
                cv.put("created_at", now);
                db.insert("exercises", null, cv);
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    // ==================== ĆWICZENIA ====================

    public JSONArray listExercises(String muscleGroup, String q, boolean includeArchived) throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        List<String> conds = new ArrayList<>();
        List<String> args = new ArrayList<>();

        if (!includeArchived) {
            conds.add("e.is_archived = 0");
        }
        if (muscleGroup != null && !muscleGroup.isEmpty()) {
            conds.add("e.muscle_group = ?");
            args.add(muscleGroup);
        }
        if (q != null && !q.trim().isEmpty()) {
            conds.add("LOWER(e.name) LIKE ?");
            args.add("%" + q.trim().toLowerCase(Locale.ROOT) + "%");
        }

        String where = conds.isEmpty() ? "" : "WHERE " + String.join(" AND ", conds);
        String sql = "SELECT e.id, e.name, e.muscle_group, e.is_custom, e.is_archived, e.notes, e.created_at, " +
                "COUNT(DISTINCT CASE WHEN w.status = 'completed' THEN w.id END) AS sessions_count " +
                "FROM exercises e " +
                "LEFT JOIN workout_exercises we ON we.exercise_id = e.id " +
                "LEFT JOIN workouts w ON w.id = we.workout_id " +
                where + " " +
                "GROUP BY e.id " +
                "ORDER BY e.is_custom DESC, e.name COLLATE NOCASE ASC";

        JSONArray result = new JSONArray();
        try (Cursor c = db.rawQuery(sql, args.toArray(new String[0]))) {
            while (c.moveToNext()) {
                JSONObject obj = new JSONObject();
                obj.put("id", c.getString(0));
                obj.put("name", c.getString(1));
                obj.put("muscleGroup", c.getString(2));
                obj.put("isCustom", c.getInt(3) != 0);
                obj.put("isArchived", c.getInt(4) != 0);
                obj.put("notes", c.isNull(5) ? JSONObject.NULL : c.getString(5));
                obj.put("createdAt", c.getString(6));
                obj.put("sessionsCount", c.getInt(7));
                result.put(obj);
            }
        }
        return result;
    }

    public JSONObject getExerciseById(String id) throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor c = db.rawQuery(
                "SELECT id, name, muscle_group, is_custom, is_archived, notes, created_at FROM exercises WHERE id = ?",
                new String[]{id})) {
            if (!c.moveToFirst()) return null;
            JSONObject obj = new JSONObject();
            obj.put("id", c.getString(0));
            obj.put("name", c.getString(1));
            obj.put("muscleGroup", c.getString(2));
            obj.put("isCustom", c.getInt(3) != 0);
            obj.put("isArchived", c.getInt(4) != 0);
            obj.put("notes", c.isNull(5) ? JSONObject.NULL : c.getString(5));
            obj.put("createdAt", c.getString(6));
            return obj;
        }
    }

    public JSONObject createExercise(JSONObject body) throws ApiException, JSONException {
        String name = optCleanString(body, "name");
        if (name == null || name.length() < 2 || name.length() > 100) {
            throw new ApiException(400, "Nazwa ćwiczenia musi mieć od 2 do 100 znaków.");
        }
        String muscleGroup = optCleanString(body, "muscleGroup");
        if (muscleGroup == null || !MUSCLE_GROUP_IDS.contains(muscleGroup)) {
            throw new ApiException(400, "Wybierz poprawną partię mięśniową.");
        }
        String notes = optNullableNote(body, "notes", 500);

        SQLiteDatabase db = getWritableDatabase();
        try (Cursor c = db.rawQuery(
                "SELECT id, is_archived FROM exercises WHERE LOWER(name) = LOWER(?)",
                new String[]{name})) {
            if (c.moveToFirst()) {
                String dupId = c.getString(0);
                boolean isArchived = c.getInt(1) != 0;
                if (isArchived) {
                    ContentValues cv = new ContentValues();
                    cv.put("is_archived", 0);
                    cv.put("muscle_group", muscleGroup);
                    if (notes == null) cv.putNull("notes");
                    else cv.put("notes", notes);
                    db.update("exercises", cv, "id = ?", new String[]{dupId});
                    return getExerciseById(dupId);
                }
                throw new ApiException(409, "Ćwiczenie o nazwie „" + name + "” już istnieje.");
            }
        }

        String id = "ex-custom-" + UUID.randomUUID().toString();
        ContentValues cv = new ContentValues();
        cv.put("id", id);
        cv.put("name", name);
        cv.put("muscle_group", muscleGroup);
        cv.put("is_custom", 1);
        cv.put("is_archived", 0);
        if (notes == null) cv.putNull("notes");
        else cv.put("notes", notes);
        cv.put("created_at", nowIso());
        db.insertOrThrow("exercises", null, cv);

        return getExerciseById(id);
    }

    public JSONObject updateExercise(String id, JSONObject body) throws ApiException, JSONException {
        JSONObject existing = getExerciseById(id);
        if (existing == null) {
            throw new ApiException(404, "Nie znaleziono ćwiczenia.");
        }

        String nextName = existing.getString("name");
        if (body.has("name")) {
            String candidate = optCleanString(body, "name");
            if (candidate == null || candidate.length() < 2 || candidate.length() > 100) {
                throw new ApiException(400, "Nazwa ćwiczenia musi mieć od 2 do 100 znaków.");
            }
            nextName = candidate;
        }

        String nextGroup = existing.getString("muscleGroup");
        if (body.has("muscleGroup")) {
            String candidate = optCleanString(body, "muscleGroup");
            if (candidate == null || !MUSCLE_GROUP_IDS.contains(candidate)) {
                throw new ApiException(400, "Wybierz poprawną partię mięśniową.");
            }
            nextGroup = candidate;
        }

        String nextNotes = existing.isNull("notes") ? null : existing.getString("notes");
        if (body.has("notes")) {
            nextNotes = optNullableNote(body, "notes", 500);
        }

        SQLiteDatabase db = getWritableDatabase();
        if (!nextName.equalsIgnoreCase(existing.getString("name"))) {
            try (Cursor c = db.rawQuery(
                    "SELECT id FROM exercises WHERE LOWER(name) = LOWER(?) AND id != ?",
                    new String[]{nextName, id})) {
                if (c.moveToFirst()) {
                    throw new ApiException(409, "Ćwiczenie o nazwie „" + nextName + "” już istnieje.");
                }
            }
        }

        ContentValues cv = new ContentValues();
        cv.put("name", nextName);
        cv.put("muscle_group", nextGroup);
        if (nextNotes == null) cv.putNull("notes");
        else cv.put("notes", nextNotes);
        db.update("exercises", cv, "id = ?", new String[]{id});

        return getExerciseById(id);
    }

    public JSONObject deleteExercise(String id) throws ApiException, JSONException {
        JSONObject existing = getExerciseById(id);
        if (existing == null) {
            throw new ApiException(404, "Nie znaleziono ćwiczenia.");
        }

        SQLiteDatabase db = getWritableDatabase();
        int usageCount = 0;
        try (Cursor c = db.rawQuery(
                "SELECT COUNT(*) FROM workout_exercises WHERE exercise_id = ?",
                new String[]{id})) {
            if (c.moveToFirst()) usageCount = c.getInt(0);
        }

        JSONObject result = new JSONObject();
        result.put("id", id);
        if (usageCount > 0 || !existing.getBoolean("isCustom")) {
            ContentValues cv = new ContentValues();
            cv.put("is_archived", 1);
            db.update("exercises", cv, "id = ?", new String[]{id});
            result.put("archived", true);
            result.put("deleted", false);
        } else {
            db.delete("exercises", "id = ?", new String[]{id});
            result.put("archived", false);
            result.put("deleted", true);
        }
        return result;
    }

    public JSONObject getPreviousExercisePerformance(String exerciseId, String excludeWorkoutId) throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        String sql;
        String[] args;
        if (excludeWorkoutId != null && !excludeWorkoutId.isEmpty()) {
            sql = "SELECT we.id, w.id, w.name, COALESCE(w.finished_at, w.started_at) AS dt " +
                    "FROM workout_exercises we INNER JOIN workouts w ON w.id = we.workout_id " +
                    "WHERE we.exercise_id = ? AND w.status = 'completed' AND w.id != ? " +
                    "ORDER BY dt DESC LIMIT 1";
            args = new String[]{exerciseId, excludeWorkoutId};
        } else {
            sql = "SELECT we.id, w.id, w.name, COALESCE(w.finished_at, w.started_at) AS dt " +
                    "FROM workout_exercises we INNER JOIN workouts w ON w.id = we.workout_id " +
                    "WHERE we.exercise_id = ? AND w.status = 'completed' " +
                    "ORDER BY dt DESC LIMIT 1";
            args = new String[]{exerciseId};
        }

        String prevWeId;
        String prevWorkoutId;
        String prevWorkoutName;
        String prevDate;
        try (Cursor c = db.rawQuery(sql, args)) {
            if (!c.moveToFirst()) return null;
            prevWeId = c.getString(0);
            prevWorkoutId = c.getString(1);
            prevWorkoutName = c.getString(2);
            prevDate = c.getString(3);
        }

        List<JSONObject> allSets = new ArrayList<>();
        List<JSONObject> completedSets = new ArrayList<>();
        try (Cursor c = db.rawQuery(
                "SELECT id, set_number, weight_kg, reps, rpe, is_completed FROM workout_sets " +
                        "WHERE workout_exercise_id = ? ORDER BY set_number ASC",
                new String[]{prevWeId})) {
            while (c.moveToNext()) {
                JSONObject s = new JSONObject();
                s.put("id", c.getString(0));
                s.put("setNumber", c.getInt(1));
                s.put("weightKg", c.getDouble(2));
                s.put("reps", c.getInt(3));
                s.put("rpe", c.isNull(4) ? JSONObject.NULL : c.getDouble(4));
                boolean done = c.getInt(5) != 0;
                s.put("isCompleted", done);
                allSets.add(s);
                if (done) completedSets.add(s);
            }
        }

        List<JSONObject> effective = completedSets.isEmpty() ? allSets : completedSets;
        double bestE1rm = 0;
        double totalVol = 0;
        JSONArray setsArr = new JSONArray();
        for (JSONObject s : effective) {
            double w = s.getDouble("weightKg");
            int r = s.getInt("reps");
            double e1rm = calcE1RM(w, r);
            if (e1rm > bestE1rm) bestE1rm = e1rm;
            totalVol += calcSetVolume(w, r);
            setsArr.put(s);
        }

        JSONObject prev = new JSONObject();
        prev.put("workoutId", prevWorkoutId);
        prev.put("workoutName", prevWorkoutName);
        prev.put("date", prevDate);
        prev.put("bestEstimated1RM", round1(bestE1rm));
        prev.put("totalVolumeKg", round1(totalVol));
        prev.put("sets", setsArr);
        return prev;
    }

    public JSONObject getExerciseProgress(String exerciseId) throws ApiException, JSONException {
        JSONObject exercise = getExerciseById(exerciseId);
        if (exercise == null) {
            throw new ApiException(404, "Nie znaleziono ćwiczenia.");
        }

        SQLiteDatabase db = getReadableDatabase();
        String sql = "SELECT w.id, w.name, COALESCE(w.finished_at, w.started_at) AS dt, we.id, " +
                "ws.weight_kg, ws.reps, ws.rpe, ws.is_completed " +
                "FROM workout_exercises we " +
                "INNER JOIN workouts w ON w.id = we.workout_id " +
                "INNER JOIN workout_sets ws ON ws.workout_exercise_id = we.id " +
                "WHERE we.exercise_id = ? AND w.status = 'completed' " +
                "ORDER BY dt ASC, ws.set_number ASC";

        Map<String, SessionData> sessions = new LinkedHashMap<>();
        try (Cursor c = db.rawQuery(sql, new String[]{exerciseId})) {
            while (c.moveToNext()) {
                String weId = c.getString(3);
                SessionData sd = sessions.get(weId);
                if (sd == null) {
                    sd = new SessionData(c.getString(0), c.getString(1), c.getString(2));
                    sessions.put(weId, sd);
                }
                Double rpe = c.isNull(6) ? null : c.getDouble(6);
                sd.sets.add(new SetRow(c.getDouble(4), c.getInt(5), rpe, c.getInt(7) != 0));
            }
        }

        JSONArray points = new JSONArray();
        double bestE1rm = 0;
        double bestWeight = 0;
        double bestVolume = 0;
        int totalCompletedSets = 0;

        for (SessionData sd : sessions.values()) {
            double sessMaxE1rm = 0;
            double sessMaxWeight = 0;
            double sessVol = 0;
            int doneCount = 0;
            SetRow topSet = null;

            for (SetRow s : sd.sets) {
                if (!s.isCompleted || s.reps <= 0 || s.weightKg < 0) continue;
                doneCount++;
                totalCompletedSets++;
                double e1rm = calcE1RM(s.weightKg, s.reps);
                sessVol += calcSetVolume(s.weightKg, s.reps);
                if (s.weightKg > sessMaxWeight) sessMaxWeight = s.weightKg;
                if (e1rm > sessMaxE1rm || (e1rm == sessMaxE1rm && (topSet == null || s.weightKg > topSet.weightKg))) {
                    sessMaxE1rm = e1rm;
                    topSet = s;
                }
            }
            if (doneCount == 0) continue;

            sessMaxE1rm = round1(sessMaxE1rm);
            sessMaxWeight = round1(sessMaxWeight);
            sessVol = round1(sessVol);

            if (sessMaxE1rm > bestE1rm) bestE1rm = sessMaxE1rm;
            if (sessMaxWeight > bestWeight) bestWeight = sessMaxWeight;
            if (sessVol > bestVolume) bestVolume = sessVol;

            JSONObject pt = new JSONObject();
            pt.put("workoutId", sd.workoutId);
            pt.put("workoutName", sd.workoutName);
            pt.put("date", sd.date);
            pt.put("estimated1RM", sessMaxE1rm);
            pt.put("maxWeightKg", sessMaxWeight);
            pt.put("volumeKg", sessVol);
            pt.put("completedSets", doneCount);
            if (topSet != null) {
                JSONObject ts = new JSONObject();
                ts.put("weightKg", round1(topSet.weightKg));
                ts.put("reps", topSet.reps);
                ts.put("rpe", topSet.rpe == null ? JSONObject.NULL : topSet.rpe);
                pt.put("topSet", ts);
            } else {
                pt.put("topSet", JSONObject.NULL);
            }
            points.put(pt);
        }

        JSONObject summary = new JSONObject();
        summary.put("sessionsCount", points.length());
        summary.put("totalCompletedSets", totalCompletedSets);
        summary.put("bestEstimated1RM", round1(bestE1rm));
        summary.put("bestWeightKg", round1(bestWeight));
        summary.put("bestSessionVolumeKg", round1(bestVolume));

        JSONObject out = new JSONObject();
        out.put("exercise", exercise);
        out.put("summary", summary);
        out.put("points", points);
        return out;
    }

    // ==================== TRENINGI ====================

    public JSONArray listWorkouts(String status, String from, String to) throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        List<String> conds = new ArrayList<>();
        List<String> args = new ArrayList<>();

        if (status != null && !status.isEmpty()) {
            conds.add("status = ?");
            args.add(status);
        }
        if (from != null && !from.isEmpty()) {
            conds.add("started_at >= ?");
            args.add(from);
        }
        if (to != null && !to.isEmpty()) {
            conds.add("started_at <= ?");
            args.add(to);
        }

        String where = conds.isEmpty() ? "" : "WHERE " + String.join(" AND ", conds);
        JSONArray result = new JSONArray();

        try (Cursor c = db.rawQuery(
                "SELECT id, name, status, started_at, finished_at, notes FROM workouts " + where + " ORDER BY started_at DESC",
                args.toArray(new String[0]))) {
            while (c.moveToNext()) {
                String wId = c.getString(0);
                String wName = c.getString(1);
                String wStatus = c.getString(2);
                String startedAt = c.getString(3);
                String finishedAt = c.isNull(4) ? null : c.getString(4);
                String notes = c.isNull(5) ? null : c.getString(5);

                JSONArray exNames = new JSONArray();
                Set<String> groups = new LinkedHashSet<>();
                int exCount = 0;
                try (Cursor ec = db.rawQuery(
                        "SELECT e.name, e.muscle_group FROM workout_exercises we " +
                                "INNER JOIN exercises e ON e.id = we.exercise_id " +
                                "WHERE we.workout_id = ? ORDER BY we.sort_order ASC",
                        new String[]{wId})) {
                    while (ec.moveToNext()) {
                        exCount++;
                        exNames.put(ec.getString(0));
                        groups.add(ec.getString(1));
                    }
                }

                int totalSets = 0;
                int completedSets = 0;
                double totalVol = 0;
                try (Cursor sc = db.rawQuery(
                        "SELECT ws.weight_kg, ws.reps, ws.is_completed FROM workout_sets ws " +
                                "INNER JOIN workout_exercises we ON we.id = ws.workout_exercise_id " +
                                "WHERE we.workout_id = ?",
                        new String[]{wId})) {
                    while (sc.moveToNext()) {
                        totalSets++;
                        if (sc.getInt(2) != 0) {
                            completedSets++;
                            totalVol += calcSetVolume(sc.getDouble(0), sc.getInt(1));
                        }
                    }
                }

                JSONObject wObj = new JSONObject();
                wObj.put("id", wId);
                wObj.put("name", wName);
                wObj.put("status", wStatus);
                wObj.put("startedAt", startedAt);
                wObj.put("finishedAt", finishedAt == null ? JSONObject.NULL : finishedAt);
                wObj.put("notes", notes == null ? JSONObject.NULL : notes);
                wObj.put("durationSeconds", computeDurationSeconds(startedAt, finishedAt));
                wObj.put("exercisesCount", exCount);
                wObj.put("exerciseNames", exNames);
                wObj.put("muscleGroups", new JSONArray(groups));
                wObj.put("totalSets", totalSets);
                wObj.put("completedSets", completedSets);
                wObj.put("totalVolumeKg", round1(totalVol));
                result.put(wObj);
            }
        }
        return result;
    }

    public JSONObject getActiveWorkout() throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        String activeId = null;
        try (Cursor c = db.rawQuery(
                "SELECT id FROM workouts WHERE status = 'in_progress' ORDER BY started_at DESC LIMIT 1",
                null)) {
            if (c.moveToFirst()) activeId = c.getString(0);
        }
        return activeId == null ? null : getWorkoutById(activeId);
    }

    public JSONObject getWorkoutById(String id) throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        String wName;
        String wStatus;
        String startedAt;
        String finishedAt;
        String notes;

        try (Cursor c = db.rawQuery(
                "SELECT name, status, started_at, finished_at, notes FROM workouts WHERE id = ?",
                new String[]{id})) {
            if (!c.moveToFirst()) return null;
            wName = c.getString(0);
            wStatus = c.getString(1);
            startedAt = c.getString(2);
            finishedAt = c.isNull(3) ? null : c.getString(3);
            notes = c.isNull(4) ? null : c.getString(4);
        }

        int totalSets = 0;
        int completedSets = 0;
        double totalVol = 0;
        JSONArray exercisesArr = new JSONArray();

        try (Cursor ec = db.rawQuery(
                "SELECT we.id, we.exercise_id, we.sort_order, we.notes, e.name, e.muscle_group " +
                        "FROM workout_exercises we INNER JOIN exercises e ON e.id = we.exercise_id " +
                        "WHERE we.workout_id = ? ORDER BY we.sort_order ASC",
                new String[]{id})) {
            while (ec.moveToNext()) {
                String weId = ec.getString(0);
                String exerciseId = ec.getString(1);
                int sortOrder = ec.getInt(2);
                String weNotes = ec.isNull(3) ? null : ec.getString(3);
                String exName = ec.getString(4);
                String muscleGroup = ec.getString(5);

                JSONArray setsArr = new JSONArray();
                double exVol = 0;
                try (Cursor sc = db.rawQuery(
                        "SELECT id, set_number, weight_kg, reps, rpe, is_completed, completed_at " +
                                "FROM workout_sets WHERE workout_exercise_id = ? ORDER BY set_number ASC",
                        new String[]{weId})) {
                    while (sc.moveToNext()) {
                        totalSets++;
                        double wKg = sc.getDouble(2);
                        int reps = sc.getInt(3);
                        boolean done = sc.getInt(5) != 0;
                        if (done) {
                            completedSets++;
                            double v = calcSetVolume(wKg, reps);
                            exVol += v;
                            totalVol += v;
                        }
                        JSONObject sObj = new JSONObject();
                        sObj.put("id", sc.getString(0));
                        sObj.put("workoutExerciseId", weId);
                        sObj.put("setNumber", sc.getInt(1));
                        sObj.put("weightKg", wKg);
                        sObj.put("reps", reps);
                        sObj.put("rpe", sc.isNull(4) ? JSONObject.NULL : sc.getDouble(4));
                        sObj.put("isCompleted", done);
                        sObj.put("completedAt", sc.isNull(6) ? JSONObject.NULL : sc.getString(6));
                        setsArr.put(sObj);
                    }
                }

                JSONObject prevPerf = "in_progress".equals(wStatus)
                        ? getPreviousExercisePerformance(exerciseId, id)
                        : null;

                JSONObject exObj = new JSONObject();
                exObj.put("id", weId);
                exObj.put("workoutId", id);
                exObj.put("exerciseId", exerciseId);
                exObj.put("exerciseName", exName);
                exObj.put("muscleGroup", muscleGroup);
                exObj.put("sortOrder", sortOrder);
                exObj.put("notes", weNotes == null ? JSONObject.NULL : weNotes);
                exObj.put("volumeKg", round1(exVol));
                exObj.put("sets", setsArr);
                exObj.put("previousPerformance", prevPerf == null ? JSONObject.NULL : prevPerf);
                exercisesArr.put(exObj);
            }
        }

        JSONObject wObj = new JSONObject();
        wObj.put("id", id);
        wObj.put("name", wName);
        wObj.put("status", wStatus);
        wObj.put("startedAt", startedAt);
        wObj.put("finishedAt", finishedAt == null ? JSONObject.NULL : finishedAt);
        wObj.put("notes", notes == null ? JSONObject.NULL : notes);
        wObj.put("durationSeconds", computeDurationSeconds(startedAt, finishedAt));
        wObj.put("totalSets", totalSets);
        wObj.put("completedSets", completedSets);
        wObj.put("totalVolumeKg", round1(totalVol));
        wObj.put("exercises", exercisesArr);
        return wObj;
    }

    public JSONObject createWorkout(JSONObject body) throws ApiException, JSONException {
        JSONObject active = getActiveWorkout();
        if (active != null) return active;

        String name = "Trening siłowy";
        if (body != null && body.has("name") && !body.isNull("name")) {
            String candidate = body.optString("name", "").trim();
            if (!candidate.isEmpty()) {
                if (candidate.length() > 100) {
                    throw new ApiException(400, "Nazwa treningu może mieć maksymalnie 100 znaków.");
                }
                name = candidate;
            }
        }
        String notes = body != null ? optNullableNote(body, "notes", 1000) : null;

        String id = UUID.randomUUID().toString();
        ContentValues cv = new ContentValues();
        cv.put("id", id);
        cv.put("name", name);
        cv.put("status", "in_progress");
        cv.put("started_at", nowIso());
        cv.putNull("finished_at");
        if (notes == null) cv.putNull("notes");
        else cv.put("notes", notes);

        getWritableDatabase().insertOrThrow("workouts", null, cv);
        return getWorkoutById(id);
    }

    public JSONObject updateWorkout(String id, JSONObject body) throws ApiException, JSONException {
        SQLiteDatabase db = getWritableDatabase();
        String currName;
        String currStatus;
        String currFinishedAt;
        String currNotes;

        try (Cursor c = db.rawQuery(
                "SELECT name, status, finished_at, notes FROM workouts WHERE id = ?",
                new String[]{id})) {
            if (!c.moveToFirst()) throw new ApiException(404, "Nie znaleziono treningu.");
            currName = c.getString(0);
            currStatus = c.getString(1);
            currFinishedAt = c.isNull(2) ? null : c.getString(2);
            currNotes = c.isNull(3) ? null : c.getString(3);
        }

        String nextName = currName;
        if (body.has("name")) {
            String cand = optCleanString(body, "name");
            if (cand == null || cand.isEmpty() || cand.length() > 100) {
                throw new ApiException(400, "Nazwa treningu musi mieć od 1 do 100 znaków.");
            }
            nextName = cand;
        }

        String nextStatus = currStatus;
        if (body.has("status")) {
            String cand = optCleanString(body, "status");
            if (!"in_progress".equals(cand) && !"completed".equals(cand)) {
                throw new ApiException(400, "Nieprawidłowy status treningu.");
            }
            nextStatus = cand;
        }

        String nextNotes = body.has("notes") ? optNullableNote(body, "notes", 1000) : currNotes;
        String nextFinishedAt = currFinishedAt;
        if ("completed".equals(nextStatus) && nextFinishedAt == null) {
            nextFinishedAt = nowIso();
        } else if ("in_progress".equals(nextStatus)) {
            nextFinishedAt = null;
        }

        ContentValues cv = new ContentValues();
        cv.put("name", nextName);
        cv.put("status", nextStatus);
        if (nextFinishedAt == null) cv.putNull("finished_at");
        else cv.put("finished_at", nextFinishedAt);
        if (nextNotes == null) cv.putNull("notes");
        else cv.put("notes", nextNotes);

        db.update("workouts", cv, "id = ?", new String[]{id});
        return getWorkoutById(id);
    }

    public JSONObject deleteWorkout(String id) throws ApiException, JSONException {
        SQLiteDatabase db = getWritableDatabase();
        int deleted = db.delete("workouts", "id = ?", new String[]{id});
        if (deleted == 0) {
            throw new ApiException(404, "Nie znaleziono treningu.");
        }
        JSONObject out = new JSONObject();
        out.put("id", id);
        out.put("deleted", true);
        return out;
    }

    public JSONObject addExerciseToWorkout(String workoutId, String exerciseId) throws ApiException, JSONException {
        SQLiteDatabase db = getWritableDatabase();
        if (!exists(db, "workouts", workoutId)) throw new ApiException(404, "Nie znaleziono treningu.");
        if (!exists(db, "exercises", exerciseId)) throw new ApiException(404, "Nie znaleziono ćwiczenia.");

        int maxOrder = -1;
        try (Cursor c = db.rawQuery(
                "SELECT COALESCE(MAX(sort_order), -1) FROM workout_exercises WHERE workout_id = ?",
                new String[]{workoutId})) {
            if (c.moveToFirst()) maxOrder = c.getInt(0);
        }

        String weId = UUID.randomUUID().toString();
        String setId = UUID.randomUUID().toString();

        db.beginTransaction();
        try {
            ContentValues weCv = new ContentValues();
            weCv.put("id", weId);
            weCv.put("workout_id", workoutId);
            weCv.put("exercise_id", exerciseId);
            weCv.put("sort_order", maxOrder + 1);
            weCv.putNull("notes");
            db.insertOrThrow("workout_exercises", null, weCv);

            ContentValues setCv = new ContentValues();
            setCv.put("id", setId);
            setCv.put("workout_exercise_id", weId);
            setCv.put("set_number", 1);
            setCv.put("weight_kg", 0.0);
            setCv.put("reps", 0);
            setCv.putNull("rpe");
            setCv.put("is_completed", 0);
            setCv.putNull("completed_at");
            db.insertOrThrow("workout_sets", null, setCv);

            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
        return getWorkoutById(workoutId);
    }

    public JSONObject removeExerciseFromWorkout(String workoutId, String weId) throws ApiException, JSONException {
        SQLiteDatabase db = getWritableDatabase();
        int deleted = db.delete("workout_exercises", "id = ? AND workout_id = ?", new String[]{weId, workoutId});
        if (deleted == 0) {
            throw new ApiException(404, "Nie znaleziono ćwiczenia w tym treningu.");
        }
        return getWorkoutById(workoutId);
    }

    public JSONObject addSetToWorkoutExercise(String workoutId, String weId, JSONObject body) throws ApiException, JSONException {
        SQLiteDatabase db = getWritableDatabase();
        try (Cursor c = db.rawQuery(
                "SELECT id FROM workout_exercises WHERE id = ? AND workout_id = ?",
                new String[]{weId, workoutId})) {
            if (!c.moveToFirst()) throw new ApiException(404, "Nie znaleziono ćwiczenia w tym treningu.");
        }

        int nextNum = 1;
        double weightKg = 0;
        int reps = 0;
        try (Cursor c = db.rawQuery(
                "SELECT set_number, weight_kg, reps FROM workout_sets WHERE workout_exercise_id = ? ORDER BY set_number DESC LIMIT 1",
                new String[]{weId})) {
            if (c.moveToFirst()) {
                nextNum = c.getInt(0) + 1;
                weightKg = c.getDouble(1);
                reps = c.getInt(2);
            }
        }

        Double rpe = null;
        if (body != null) {
            if (body.has("weightKg") && !body.isNull("weightKg")) {
                weightKg = validateWeight(body.optDouble("weightKg", -1));
            }
            if (body.has("reps") && !body.isNull("reps")) {
                reps = validateReps(body.optDouble("reps", -1));
            }
            if (body.has("rpe")) {
                rpe = validateRpe(body);
            }
        }

        String setId = UUID.randomUUID().toString();
        ContentValues cv = new ContentValues();
        cv.put("id", setId);
        cv.put("workout_exercise_id", weId);
        cv.put("set_number", nextNum);
        cv.put("weight_kg", weightKg);
        cv.put("reps", reps);
        if (rpe == null) cv.putNull("rpe");
        else cv.put("rpe", rpe);
        cv.put("is_completed", 0);
        cv.putNull("completed_at");
        db.insertOrThrow("workout_sets", null, cv);

        return getSetById(setId);
    }

    public JSONObject updateSet(String setId, JSONObject body) throws ApiException, JSONException {
        SQLiteDatabase db = getWritableDatabase();
        double currWeight;
        int currReps;
        Double currRpe;
        boolean currCompleted;
        String currCompletedAt;

        try (Cursor c = db.rawQuery(
                "SELECT weight_kg, reps, rpe, is_completed, completed_at FROM workout_sets WHERE id = ?",
                new String[]{setId})) {
            if (!c.moveToFirst()) throw new ApiException(404, "Nie znaleziono serii.");
            currWeight = c.getDouble(0);
            currReps = c.getInt(1);
            currRpe = c.isNull(2) ? null : c.getDouble(2);
            currCompleted = c.getInt(3) != 0;
            currCompletedAt = c.isNull(4) ? null : c.getString(4);
        }

        double nextWeight = body.has("weightKg") ? validateWeight(body.optDouble("weightKg", -1)) : currWeight;
        int nextReps = body.has("reps") ? validateReps(body.optDouble("reps", -1)) : currReps;
        Double nextRpe = body.has("rpe") ? validateRpe(body) : currRpe;
        boolean nextCompleted = body.has("isCompleted") ? body.optBoolean("isCompleted", false) : currCompleted;

        String nextCompletedAt = currCompletedAt;
        if (nextCompleted && !currCompleted) {
            nextCompletedAt = nowIso();
        } else if (!nextCompleted) {
            nextCompletedAt = null;
        }

        ContentValues cv = new ContentValues();
        cv.put("weight_kg", nextWeight);
        cv.put("reps", nextReps);
        if (nextRpe == null) cv.putNull("rpe");
        else cv.put("rpe", nextRpe);
        cv.put("is_completed", nextCompleted ? 1 : 0);
        if (nextCompletedAt == null) cv.putNull("completed_at");
        else cv.put("completed_at", nextCompletedAt);

        db.update("workout_sets", cv, "id = ?", new String[]{setId});
        return getSetById(setId);
    }

    public JSONObject deleteSet(String setId) throws ApiException, JSONException {
        SQLiteDatabase db = getWritableDatabase();
        String weId;
        try (Cursor c = db.rawQuery("SELECT workout_exercise_id FROM workout_sets WHERE id = ?", new String[]{setId})) {
            if (!c.moveToFirst()) throw new ApiException(404, "Nie znaleziono serii.");
            weId = c.getString(0);
        }

        db.beginTransaction();
        try {
            db.delete("workout_sets", "id = ?", new String[]{setId});
            List<String> remaining = new ArrayList<>();
            try (Cursor c = db.rawQuery(
                    "SELECT id FROM workout_sets WHERE workout_exercise_id = ? ORDER BY set_number ASC",
                    new String[]{weId})) {
                while (c.moveToNext()) remaining.add(c.getString(0));
            }
            for (int i = 0; i < remaining.size(); i++) {
                ContentValues cv = new ContentValues();
                cv.put("set_number", i + 1);
                db.update("workout_sets", cv, "id = ?", new String[]{remaining.get(i)});
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }

        JSONObject out = new JSONObject();
        out.put("id", setId);
        out.put("deleted", true);
        return out;
    }

    private JSONObject getSetById(String setId) throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor c = db.rawQuery(
                "SELECT id, workout_exercise_id, set_number, weight_kg, reps, rpe, is_completed, completed_at " +
                        "FROM workout_sets WHERE id = ?",
                new String[]{setId})) {
            if (!c.moveToFirst()) return null;
            JSONObject obj = new JSONObject();
            obj.put("id", c.getString(0));
            obj.put("workoutExerciseId", c.getString(1));
            obj.put("setNumber", c.getInt(2));
            obj.put("weightKg", c.getDouble(3));
            obj.put("reps", c.getInt(4));
            obj.put("rpe", c.isNull(5) ? JSONObject.NULL : c.getDouble(5));
            obj.put("isCompleted", c.getInt(6) != 0);
            obj.put("completedAt", c.isNull(7) ? JSONObject.NULL : c.getString(7));
            return obj;
        }
    }

    // ==================== KOPIA ZAPASOWA JSON ====================

    public JSONObject exportBackup() throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        JSONArray exercises = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id, name, muscle_group, is_custom, is_archived, notes, created_at FROM exercises ORDER BY created_at ASC, id ASC",
                null)) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getString(0));
                o.put("name", c.getString(1));
                o.put("muscleGroup", c.getString(2));
                o.put("isCustom", c.getInt(3) != 0);
                o.put("isArchived", c.getInt(4) != 0);
                o.put("notes", c.isNull(5) ? JSONObject.NULL : c.getString(5));
                o.put("createdAt", c.getString(6));
                exercises.put(o);
            }
        }

        JSONArray workouts = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id, name, status, started_at, finished_at, notes FROM workouts ORDER BY started_at ASC",
                null)) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getString(0));
                o.put("name", c.getString(1));
                o.put("status", c.getString(2));
                o.put("startedAt", c.getString(3));
                o.put("finishedAt", c.isNull(4) ? JSONObject.NULL : c.getString(4));
                o.put("notes", c.isNull(5) ? JSONObject.NULL : c.getString(5));
                workouts.put(o);
            }
        }

        JSONArray workoutExercises = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id, workout_id, exercise_id, sort_order, notes FROM workout_exercises ORDER BY workout_id ASC, sort_order ASC",
                null)) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getString(0));
                o.put("workoutId", c.getString(1));
                o.put("exerciseId", c.getString(2));
                o.put("sortOrder", c.getInt(3));
                o.put("notes", c.isNull(4) ? JSONObject.NULL : c.getString(4));
                workoutExercises.put(o);
            }
        }

        JSONArray workoutSets = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id, workout_exercise_id, set_number, weight_kg, reps, rpe, is_completed, completed_at " +
                        "FROM workout_sets ORDER BY workout_exercise_id ASC, set_number ASC",
                null)) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getString(0));
                o.put("workoutExerciseId", c.getString(1));
                o.put("setNumber", c.getInt(2));
                o.put("weightKg", c.getDouble(3));
                o.put("reps", c.getInt(4));
                o.put("rpe", c.isNull(5) ? JSONObject.NULL : c.getDouble(5));
                o.put("isCompleted", c.getInt(6) != 0);
                o.put("completedAt", c.isNull(7) ? JSONObject.NULL : c.getString(7));
                workoutSets.put(o);
            }
        }

        JSONObject data = new JSONObject();
        data.put("exercises", exercises);
        data.put("workouts", workouts);
        data.put("workoutExercises", workoutExercises);
        data.put("workoutSets", workoutSets);

        JSONObject backup = new JSONObject();
        backup.put("schemaVersion", BACKUP_SCHEMA_VERSION);
        backup.put("exportedAt", nowIso());
        backup.put("data", data);
        return backup;
    }

    public JSONObject importBackup(JSONObject payload) throws ApiException, JSONException {
        if (payload == null || payload.optInt("schemaVersion", -1) != BACKUP_SCHEMA_VERSION) {
            throw new ApiException(400, "Nieobsługiwana wersja kopii zapasowej (oczekiwano wersji " + BACKUP_SCHEMA_VERSION + ").");
        }
        JSONObject data = payload.optJSONObject("data");
        if (data == null) {
            throw new ApiException(400, "Brak sekcji \"data\" w pliku kopii zapasowej.");
        }
        JSONArray exercises = data.optJSONArray("exercises");
        JSONArray workouts = data.optJSONArray("workouts");
        JSONArray workoutExercises = data.optJSONArray("workoutExercises");
        JSONArray workoutSets = data.optJSONArray("workoutSets");
        if (exercises == null || workouts == null || workoutExercises == null || workoutSets == null) {
            throw new ApiException(400, "Kopia zapasowa musi zawierać tablice: exercises, workouts, workoutExercises, workoutSets.");
        }
        if (exercises.length() == 0) {
            throw new ApiException(400, "Kopia zapasowa musi zawierać co najmniej jedno ćwiczenie.");
        }

        Set<String> exIds = new HashSet<>();
        Set<String> wIds = new HashSet<>();
        Set<String> weIds = new HashSet<>();
        Set<String> setIds = new HashSet<>();

        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            db.delete("workout_sets", null, null);
            db.delete("workout_exercises", null, null);
            db.delete("workouts", null, null);
            db.delete("exercises", null, null);

            for (int i = 0; i < exercises.length(); i++) {
                JSONObject ex = exercises.getJSONObject(i);
                String id = optCleanString(ex, "id");
                String name = optCleanString(ex, "name");
                String group = optCleanString(ex, "muscleGroup");
                if (group == null) group = optCleanString(ex, "muscle_group");
                if (id == null || name == null || name.length() < 2 || group == null || !MUSCLE_GROUP_IDS.contains(group)) {
                    throw new ApiException(400, "Nieprawidłowe ćwiczenie na pozycji " + (i + 1) + ".");
                }
                if (!exIds.add(id)) {
                    throw new ApiException(400, "Zduplikowane ID ćwiczenia: " + id);
                }
                ContentValues cv = new ContentValues();
                cv.put("id", id);
                cv.put("name", name);
                cv.put("muscle_group", group);
                cv.put("is_custom", ex.optBoolean("isCustom", ex.optBoolean("is_custom", false)) ? 1 : 0);
                cv.put("is_archived", ex.optBoolean("isArchived", ex.optBoolean("is_archived", false)) ? 1 : 0);
                String notes = optNullableNote(ex, "notes", 500);
                if (notes == null) cv.putNull("notes");
                else cv.put("notes", notes);
                String createdAt = optCleanString(ex, "createdAt");
                if (createdAt == null) createdAt = optCleanString(ex, "created_at");
                cv.put("created_at", createdAt != null ? createdAt : nowIso());
                db.insertOrThrow("exercises", null, cv);
            }

            for (int i = 0; i < workouts.length(); i++) {
                JSONObject w = workouts.getJSONObject(i);
                String id = optCleanString(w, "id");
                String startedAt = optCleanString(w, "startedAt");
                if (startedAt == null) startedAt = optCleanString(w, "started_at");
                if (id == null || startedAt == null) {
                    throw new ApiException(400, "Nieprawidłowy trening na pozycji " + (i + 1) + ".");
                }
                if (!wIds.add(id)) {
                    throw new ApiException(400, "Zduplikowane ID treningu: " + id);
                }
                String name = optCleanString(w, "name");
                if (name == null) name = "Trening siłowy";
                String status = "in_progress".equals(w.optString("status")) ? "in_progress" : "completed";
                String finishedAt = w.isNull("finishedAt") ? optCleanString(w, "finished_at") : optCleanString(w, "finishedAt");
                String notes = optNullableNote(w, "notes", 1000);

                ContentValues cv = new ContentValues();
                cv.put("id", id);
                cv.put("name", name);
                cv.put("status", status);
                cv.put("started_at", startedAt);
                if (finishedAt == null) cv.putNull("finished_at");
                else cv.put("finished_at", finishedAt);
                if (notes == null) cv.putNull("notes");
                else cv.put("notes", notes);
                db.insertOrThrow("workouts", null, cv);
            }

            for (int i = 0; i < workoutExercises.length(); i++) {
                JSONObject we = workoutExercises.getJSONObject(i);
                String id = optCleanString(we, "id");
                String workoutId = optCleanString(we, "workoutId");
                if (workoutId == null) workoutId = optCleanString(we, "workout_id");
                String exerciseId = optCleanString(we, "exerciseId");
                if (exerciseId == null) exerciseId = optCleanString(we, "exercise_id");
                if (id == null || !wIds.contains(workoutId) || !exIds.contains(exerciseId)) {
                    throw new ApiException(400, "Nieprawidłowa referencja ćwiczenia w treningu na pozycji " + (i + 1) + ".");
                }
                if (!weIds.add(id)) {
                    throw new ApiException(400, "Zduplikowane ID workoutExercise: " + id);
                }
                ContentValues cv = new ContentValues();
                cv.put("id", id);
                cv.put("workout_id", workoutId);
                cv.put("exercise_id", exerciseId);
                cv.put("sort_order", we.optInt("sortOrder", we.optInt("sort_order", i)));
                String notes = optNullableNote(we, "notes", 500);
                if (notes == null) cv.putNull("notes");
                else cv.put("notes", notes);
                db.insertOrThrow("workout_exercises", null, cv);
            }

            for (int i = 0; i < workoutSets.length(); i++) {
                JSONObject s = workoutSets.getJSONObject(i);
                String id = optCleanString(s, "id");
                String weId = optCleanString(s, "workoutExerciseId");
                if (weId == null) weId = optCleanString(s, "workout_exercise_id");
                if (id == null || !weIds.contains(weId)) {
                    throw new ApiException(400, "Nieprawidłowa seria na pozycji " + (i + 1) + ".");
                }
                if (!setIds.add(id)) {
                    throw new ApiException(400, "Zduplikowane ID serii: " + id);
                }
                double weightKg = validateWeight(s.has("weightKg") ? s.optDouble("weightKg", 0) : s.optDouble("weight_kg", 0));
                int reps = validateReps(s.optDouble("reps", 0));
                Double rpe = validateRpe(s);
                boolean isCompleted = s.optBoolean("isCompleted", s.optBoolean("is_completed", false));
                String completedAt = s.isNull("completedAt") ? optCleanString(s, "completed_at") : optCleanString(s, "completedAt");

                ContentValues cv = new ContentValues();
                cv.put("id", id);
                cv.put("workout_exercise_id", weId);
                cv.put("set_number", s.optInt("setNumber", s.optInt("set_number", i + 1)));
                cv.put("weight_kg", weightKg);
                cv.put("reps", reps);
                if (rpe == null) cv.putNull("rpe");
                else cv.put("rpe", rpe);
                cv.put("is_completed", isCompleted ? 1 : 0);
                if (completedAt == null) cv.putNull("completed_at");
                else cv.put("completed_at", completedAt);
                db.insertOrThrow("workout_sets", null, cv);
            }

            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }

        JSONObject imported = new JSONObject();
        imported.put("exercises", exercises.length());
        imported.put("workouts", workouts.length());
        imported.put("workoutExercises", workoutExercises.length());
        imported.put("workoutSets", workoutSets.length());

        JSONObject out = new JSONObject();
        out.put("imported", imported);
        return out;
    }

    // ==================== POMOCNICZE ====================

    private static boolean exists(SQLiteDatabase db, String table, String id) {
        try (Cursor c = db.rawQuery("SELECT 1 FROM " + table + " WHERE id = ?", new String[]{id})) {
            return c.moveToFirst();
        }
    }

    private static double validateWeight(double value) throws ApiException {
        if (Double.isNaN(value) || Double.isInfinite(value) || value < 0 || value > 2000) {
            throw new ApiException(400, "Ciężar musi być liczbą z zakresu 0–2000 kg.");
        }
        return Math.round(value * 100.0) / 100.0;
    }

    private static int validateReps(double value) throws ApiException {
        if (Double.isNaN(value) || Double.isInfinite(value) || value < 0 || value > 500 || Math.floor(value) != value) {
            throw new ApiException(400, "Liczba powtórzeń musi być liczbą całkowitą z zakresu 0–500.");
        }
        return (int) value;
    }

    private static Double validateRpe(JSONObject obj) throws ApiException {
        if (!obj.has("rpe") || obj.isNull("rpe")) return null;
        Object raw = obj.opt("rpe");
        if (raw instanceof String && ((String) raw).trim().isEmpty()) return null;
        double rpe;
        try {
            rpe = Double.parseDouble(String.valueOf(raw));
        } catch (NumberFormatException e) {
            throw new ApiException(400, "RPE musi mieścić się w zakresie 1–10 (z krokiem 0.5).");
        }
        if (Double.isNaN(rpe) || rpe < 1 || rpe > 10 || Math.round(rpe * 2.0) != rpe * 2.0) {
            throw new ApiException(400, "RPE musi mieścić się w zakresie 1–10 (z krokiem 0.5).");
        }
        return rpe;
    }

    private static String optCleanString(JSONObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.isNull(key)) return null;
        String val = obj.optString(key, "").trim();
        return val.isEmpty() ? null : val;
    }

    private static String optNullableNote(JSONObject obj, String key, int maxLen) {
        String s = optCleanString(obj, key);
        if (s == null) return null;
        return s.length() > maxLen ? s.substring(0, maxLen) : s;
    }

    public static double calcE1RM(double weightKg, int reps) {
        if (weightKg <= 0 || reps <= 0) return 0;
        if (reps == 1) return round1(weightKg);
        return round1(weightKg * (1.0 + reps / 30.0));
    }

    public static double calcSetVolume(double weightKg, int reps) {
        if (weightKg <= 0 || reps <= 0) return 0;
        return round1(weightKg * reps);
    }

    public static double round1(double val) {
        return Math.round(val * 10.0) / 10.0;
    }

    public static String nowIso() {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
        return sdf.format(new Date());
    }

    private static long computeDurationSeconds(String startedAt, String finishedAt) {
        long start = parseIsoMillis(startedAt);
        long end = finishedAt != null ? parseIsoMillis(finishedAt) : System.currentTimeMillis();
        if (start <= 0 || end <= 0 || end < start) return 0;
        return (end - start) / 1000L;
    }

    private static long parseIsoMillis(String iso) {
        if (iso == null || iso.isEmpty()) return 0;
        String[] patterns = new String[]{
                "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
                "yyyy-MM-dd'T'HH:mm:ss'Z'",
                "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
                "yyyy-MM-dd'T'HH:mm:ssXXX"
        };
        for (String p : patterns) {
            try {
                SimpleDateFormat sdf = new SimpleDateFormat(p, Locale.US);
                sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                Date d = sdf.parse(iso);
                if (d != null) return d.getTime();
            } catch (Exception ignored) {
            }
        }
        return 0;
    }

    private static final class SessionData {
        final String workoutId;
        final String workoutName;
        final String date;
        final List<SetRow> sets = new ArrayList<>();

        SessionData(String workoutId, String workoutName, String date) {
            this.workoutId = workoutId;
            this.workoutName = workoutName;
            this.date = date;
        }
    }

    private static final class SetRow {
        final double weightKg;
        final int reps;
        final Double rpe;
        final boolean isCompleted;

        SetRow(double weightKg, int reps, Double rpe, boolean isCompleted) {
            this.weightKg = weightKg;
            this.reps = reps;
            this.rpe = rpe;
            this.isCompleted = isCompleted;
        }
    }
}
