# Gym Tracker (Android APK + Web)

Prywatna, działająca w 100% offline aplikacja na telefon (**Android `.apk`**) oraz w przeglądarce do rejestrowania treningów siłowych z lokalną bazą danych **SQLite**.

## Funkcje

- **Baza ćwiczeń**: 36 predefiniowanych ćwiczeń podzielonych na 6 partii mięśniowych (`klatka`, `plecy`, `nogi`, `barki`, `ramiona`, `brzuch`) + dodawanie, edycja i bezpieczna archiwizacja własnych ćwiczeń.
- **Ekran aktywnego treningu**: zapisywanie serii (ciężar w kg, powtórzenia, RPE 1–10 z krokiem 0.5), oznaczanie ukończonej serii (`✓`), podgląd wyników z poprzedniego treningu z przepisaniem jednym kliknięciem oraz bieżący licznik czasu i objętości.
- **Stoper przerwy**: presety `60s`, `90s`, `120s`, `180s`, przyciski `-15s / +15s`, auto-start po ukończonej serii, natywny dźwięk i wibracja na telefonie oraz animowany alert wizualny.
- **Historia i progresja**: widok listy i miesięcznego kalendarza treningów, szczegóły każdej sesji oraz interaktywne wykresy SVG dla **szacowanego 1RM (wzór Epleya)** i **objętości treningowej**.
- **Trwały zapis SQLite + kopia JSON**: lokalna baza SQLite na telefonie (bez wysyłania danych do sieci, aplikacja nie wymaga nawet uprawnienia `INTERNET`) oraz natywny eksport/import pełnej kopii zapasowej w formacie JSON (Storage Access Framework).

---

## Instalacja pliku `.apk` na telefonie (Android 8.0+)

Gotowy, podpisany plik instalacyjny znajduje się w:

```text
dist/gym-tracker.apk
```

1. Prześlij plik `dist/gym-tracker.apk` na telefon (np. przez USB, Google Drive, Telegram/WhatsApp lub pobierając go z tego repozytorium).
2. Otwórz plik na telefonie — jeśli Android zapyta o zgodę, włącz opcję **„Zezwalaj z tego źródła”** (instalacja nieznanych aplikacji) dla przeglądarki lub menedżera plików.
3. Zatwierdź **Zainstaluj** i uruchom **Gym Tracker**.

> Aplikacja nie wymaga dostępu do internetu ani konta — wszystkie treningi zapisywane są wyłącznie w lokalnej bazie SQLite na Twoim urządzeniu. W zakładce **Kopia** możesz w każdej chwili zapisać lub wczytać plik `.json`.

---

## Ponowne budowanie pliku `.apk`

Wymagany jest Android SDK (platforma `android-35` + `build-tools/35.0.0`) oraz JDK 17/21:

```bash
npm run build:apk
```

Skrypt `android/build-apk.sh` automatycznie pakuje aktualny interfejs z `public/`, kompiluje natywny kod Java (`MainActivity`, `GymDatabaseHelper`, `GymJsBridge`), tworzy plik `classes.dex`, wyrównuje go (`zipalign`), podpisuje (`apksigner`) i zapisuje gotowy instalator w `dist/gym-tracker.apk`.

---

## Uruchomienie wersji webowej i testy (opcjonalnie)

Wymagany jest **Node.js 22+**:

```bash
npm start   # uruchamia podgląd na http://localhost:3000
npm test    # uruchamia testy jednostkowe i integracyjne
```
