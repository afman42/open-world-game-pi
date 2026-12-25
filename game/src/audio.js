// Procedural WebAudio synthesizer for chimes, pickups, footsteps, hoofbeats,
// mount/dismount, stage fanfares, and victory chords. Unlocked on first user gesture.

export function createAudio() {
  let ctx = null;
  let muted = false;

  const ensureCtx = () => {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const tone = (freq, duration, type = 'sine', gainPeak = 0.08, delay = 0, freqEnd = null) => {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  };

  return {
    unlock() {
      ensureCtx();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    playPickup() {
      tone(587.33, 0.14, 'triangle', 0.09, 0);
      tone(880.0, 0.22, 'sine', 0.09, 0.07);
      tone(1174.66, 0.28, 'sine', 0.07, 0.14);
    },
    playChime() {
      tone(523.25, 0.14, 'sine', 0.06, 0);
      tone(659.25, 0.18, 'sine', 0.05, 0.06);
    },
    playMount(mounting) {
      if (mounting) {
        tone(190, 0.12, 'triangle', 0.08, 0, 290);
        tone(320, 0.14, 'triangle', 0.06, 0.08, 390);
      } else {
        tone(290, 0.12, 'triangle', 0.07, 0, 170);
      }
    },
    playHoof() {
      tone(135, 0.055, 'triangle', 0.04, 0, 75);
      tone(165, 0.045, 'triangle', 0.03, 0.065, 92);
    },
    playStep() {
      tone(120, 0.04, 'sine', 0.022, 0, 70);
    },
    playStageComplete() {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, i) => tone(n, 0.28, 'triangle', 0.085, i * 0.09));
    },
    playVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((n, i) => tone(n, 0.48, 'triangle', 0.09, i * 0.11));
    },
  };
}
