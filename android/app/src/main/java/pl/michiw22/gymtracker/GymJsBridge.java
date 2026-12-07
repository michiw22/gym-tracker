package pl.michiw22.gymtracker;

import android.content.Context;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.webkit.JavascriptInterface;

import org.json.JSONException;
import org.json.JSONObject;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class GymJsBridge {

    private static final Pattern EX_PREV = Pattern.compile("^/api/exercises/([^/]+)/previous$");
    private static final Pattern EX_PROG = Pattern.compile("^/api/exercises/([^/]+)/progress$");
    private static final Pattern EX_ID = Pattern.compile("^/api/exercises/([^/]+)$");
    private static final Pattern ADD_SET = Pattern.compile("^/api/workouts/([^/]+)/exercises/([^/]+)/sets$");
    private static final Pattern WE_ID = Pattern.compile("^/api/workouts/([^/]+)/exercises/([^/]+)$");
    private static final Pattern ADD_EX = Pattern.compile("^/api/workouts/([^/]+)/exercises$");
    private static final Pattern WORKOUT_ID = Pattern.compile("^/api/workouts/([^/]+)$");
    private static final Pattern SET_ID = Pattern.compile("^/api/sets/([^/]+)$");

    private final MainActivity activity;
    private final GymDatabaseHelper db;

    public GymJsBridge(MainActivity activity, GymDatabaseHelper db) {
        this.activity = activity;
        this.db = db;
    }

    @JavascriptInterface
    public String callApi(String method, String pathWithQuery, String bodyJson) {
        String verb = method == null ? "GET" : method.toUpperCase();
        try {
            Uri uri = Uri.parse("https://local.invalid" + (pathWithQuery == null ? "" : pathWithQuery));
            String path = uri.getPath() == null ? "" : uri.getPath();
            JSONObject body = (bodyJson != null && !bodyJson.trim().isEmpty())
                    ? new JSONObject(bodyJson)
                    : new JSONObject();

            if ("GET".equals(verb) && "/api/health".equals(path)) {
                JSONObject res = new JSONObject();
                res.put("status", "ok");
                res.put("timestamp", GymDatabaseHelper.nowIso());
                return wrap(200, res);
            }

            // /api/exercises
            if ("/api/exercises".equals(path)) {
                if ("GET".equals(verb)) {
                    String muscleGroup = uri.getQueryParameter("muscleGroup");
                    String q = uri.getQueryParameter("q");
                    boolean includeArchived = "true".equals(uri.getQueryParameter("includeArchived"));
                    JSONObject res = new JSONObject();
                    res.put("exercises", db.listExercises(muscleGroup, q, includeArchived));
                    return wrap(200, res);
                }
                if ("POST".equals(verb)) {
                    JSONObject res = new JSONObject();
                    res.put("exercise", db.createExercise(body));
                    return wrap(201, res);
                }
            }

            Matcher m = EX_PREV.matcher(path);
            if (m.matches() && "GET".equals(verb)) {
                String exId = decode(m.group(1));
                String excludeWorkoutId = uri.getQueryParameter("excludeWorkoutId");
                JSONObject prev = db.getPreviousExercisePerformance(exId, excludeWorkoutId);
                JSONObject res = new JSONObject();
                res.put("previous", prev == null ? JSONObject.NULL : prev);
                return wrap(200, res);
            }

            m = EX_PROG.matcher(path);
            if (m.matches() && "GET".equals(verb)) {
                String exId = decode(m.group(1));
                return wrap(200, db.getExerciseProgress(exId));
            }

            m = EX_ID.matcher(path);
            if (m.matches()) {
                String exId = decode(m.group(1));
                if ("PATCH".equals(verb)) {
                    JSONObject res = new JSONObject();
                    res.put("exercise", db.updateExercise(exId, body));
                    return wrap(200, res);
                }
                if ("DELETE".equals(verb)) {
                    return wrap(200, db.deleteExercise(exId));
                }
            }

            // /api/workouts/active
            if ("/api/workouts/active".equals(path) && "GET".equals(verb)) {
                JSONObject active = db.getActiveWorkout();
                JSONObject res = new JSONObject();
                res.put("workout", active == null ? JSONObject.NULL : active);
                return wrap(200, res);
            }

            // /api/workouts
            if ("/api/workouts".equals(path)) {
                if ("GET".equals(verb)) {
                    String status = uri.getQueryParameter("status");
                    String from = uri.getQueryParameter("from");
                    String to = uri.getQueryParameter("to");
                    JSONObject res = new JSONObject();
                    res.put("workouts", db.listWorkouts(status, from, to));
                    return wrap(200, res);
                }
                if ("POST".equals(verb)) {
                    JSONObject res = new JSONObject();
                    res.put("workout", db.createWorkout(body));
                    return wrap(201, res);
                }
            }

            m = ADD_SET.matcher(path);
            if (m.matches() && "POST".equals(verb)) {
                String wId = decode(m.group(1));
                String weId = decode(m.group(2));
                JSONObject res = new JSONObject();
                res.put("set", db.addSetToWorkoutExercise(wId, weId, body));
                return wrap(201, res);
            }

            m = WE_ID.matcher(path);
            if (m.matches() && "DELETE".equals(verb)) {
                String wId = decode(m.group(1));
                String weId = decode(m.group(2));
                JSONObject res = new JSONObject();
                res.put("workout", db.removeExerciseFromWorkout(wId, weId));
                return wrap(200, res);
            }

            m = ADD_EX.matcher(path);
            if (m.matches() && "POST".equals(verb)) {
                String wId = decode(m.group(1));
                String exId = body.optString("exerciseId", "").trim();
                if (exId.isEmpty()) {
                    throw new GymDatabaseHelper.ApiException(400, "Wymagane jest pole exerciseId.");
                }
                JSONObject res = new JSONObject();
                res.put("workout", db.addExerciseToWorkout(wId, exId));
                return wrap(201, res);
            }

            m = WORKOUT_ID.matcher(path);
            if (m.matches()) {
                String wId = decode(m.group(1));
                if ("GET".equals(verb)) {
                    JSONObject w = db.getWorkoutById(wId);
                    if (w == null) throw new GymDatabaseHelper.ApiException(404, "Nie znaleziono treningu.");
                    JSONObject res = new JSONObject();
                    res.put("workout", w);
                    return wrap(200, res);
                }
                if ("PATCH".equals(verb)) {
                    JSONObject res = new JSONObject();
                    res.put("workout", db.updateWorkout(wId, body));
                    return wrap(200, res);
                }
                if ("DELETE".equals(verb)) {
                    return wrap(200, db.deleteWorkout(wId));
                }
            }

            m = SET_ID.matcher(path);
            if (m.matches()) {
                String setId = decode(m.group(1));
                if ("PATCH".equals(verb)) {
                    JSONObject res = new JSONObject();
                    res.put("set", db.updateSet(setId, body));
                    return wrap(200, res);
                }
                if ("DELETE".equals(verb)) {
                    return wrap(200, db.deleteSet(setId));
                }
            }

            if ("/api/backup/export".equals(path) && "GET".equals(verb)) {
                return wrap(200, db.exportBackup());
            }

            if ("/api/backup/import".equals(path) && "POST".equals(verb)) {
                return wrap(200, db.importBackup(body));
            }

            return wrapError(404, "Nie znaleziono endpointu API.");
        } catch (GymDatabaseHelper.ApiException e) {
            return wrapError(e.status, e.getMessage());
        } catch (JSONException e) {
            return wrapError(400, "Nieprawidłowy format JSON.");
        } catch (Exception e) {
            return wrapError(500, "Błąd wewnętrzny: " + e.getMessage());
        }
    }

    @JavascriptInterface
    public void exportBackup() {
        activity.runOnUiThread(activity::launchBackupExport);
    }

    @JavascriptInterface
    public void setSystemBarsTheme(String theme) {
        final boolean isLight = "light".equals(theme);
        activity.runOnUiThread(() -> activity.applySystemBarsTheme(isLight));
    }

    @JavascriptInterface
    public void notifyRestFinished(boolean playSound) {
        // Natywna wibracja Androida
        try {
            Vibrator vibrator;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vibrator = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = new long[]{0, 180, 90, 180, 90, 280};
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
            }
        } catch (Exception ignored) {
        }

        // Natywny sygnał dźwiękowy (niezależny od wyciszenia WebView)
        if (playSound) {
            new Thread(() -> {
                ToneGenerator tg = null;
                try {
                    tg = new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 85);
                    tg.startTone(ToneGenerator.TONE_PROP_BEEP2, 320);
                    Thread.sleep(360);
                    tg.startTone(ToneGenerator.TONE_PROP_ACK, 260);
                    Thread.sleep(300);
                } catch (Exception ignored) {
                } finally {
                    if (tg != null) {
                        try {
                            tg.release();
                        } catch (Exception ignored) {
                        }
                    }
                }
            }).start();
        }
    }

    private static String decode(String segment) {
        try {
            return URLDecoder.decode(segment, StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return segment;
        }
    }

    private static String wrap(int status, JSONObject body) {
        try {
            JSONObject wrapper = new JSONObject();
            wrapper.put("status", status);
            wrapper.put("body", body);
            return wrapper.toString();
        } catch (JSONException e) {
            return "{\"status\":500,\"body\":{\"error\":\"Błąd serializacji odpowiedzi\"}}";
        }
    }

    private static String wrapError(int status, String message) {
        try {
            JSONObject err = new JSONObject();
            err.put("error", message == null ? "Nieznany błąd" : message);
            return wrap(status, err);
        } catch (JSONException e) {
            return "{\"status\":500,\"body\":{\"error\":\"Błąd serwera\"}}";
        }
    }
}
