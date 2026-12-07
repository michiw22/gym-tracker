let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Odtwarza wyraźny, przyjemny potrójny sygnał zakończenia przerwy (Web Audio API).
 * Nie wymaga zewnętrznych plików dźwiękowych.
 */
export function playRestFinishedSound() {
  if (typeof window !== 'undefined' && window.GymNative && typeof window.GymNative.notifyRestFinished === 'function') {
    try {
      window.GymNative.notifyRestFinished(true);
    } catch {
      // fallback to web audio below
    }
  }

  const ctx = getAudioContext();
  if (ctx) {
    const now = ctx.currentTime;
    const notes = [
      { freq: 784, start: 0, dur: 0.14 },
      { freq: 987.77, start: 0.18, dur: 0.14 },
      { freq: 1174.66, start: 0.36, dur: 0.28 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.24, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([160, 80, 160, 80, 260]);
    } catch {
      // ignore vibration errors
    }
  }
}

export function primeAudioContext() {
  getAudioContext();
}
