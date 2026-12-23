/**
 * 轻量 Web Audio 纪念碑谷风五声音阶风铃合成器（零外部音频依赖，默认静音，点击顶栏开启）
 */
window.ChimeAudio = (function () {
  let ctx = null;
  let enabled = false;

  // D major pentatonic frequencies (Monument Valley warm crystalline mood)
  const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];

  function ensureCtx() {
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playNote(freq, delay = 0, duration = 0.42, gainPeak = 0.08) {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g2 = ac.createGain();
    g2.gain.setValueAtTime(0.18, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(ac.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration + 0.02);
    osc2.stop(now + duration + 0.02);
  }

  return {
    isEnabled: () => enabled,
    toggle() {
      enabled = !enabled;
      if (enabled) {
        ensureCtx();
        playNote(SCALE[3], 0, 0.35, 0.07);
        playNote(SCALE[5], 0.09, 0.45, 0.07);
      }
      return enabled;
    },
    tap(step = 3) {
      playNote(SCALE[Math.abs(step) % SCALE.length], 0, 0.28, 0.06);
    },
    softError() {
      playNote(220, 0, 0.18, 0.05);
      playNote(196, 0.08, 0.22, 0.045);
    },
    gem() {
      playNote(SCALE[4], 0, 0.35, 0.07);
      playNote(SCALE[6], 0.08, 0.42, 0.075);
      playNote(SCALE[8], 0.16, 0.55, 0.07);
    },
    unlock() {
      [0, 2, 3, 5, 7, 8].forEach((idx, i) => {
        playNote(SCALE[idx], i * 0.085, 0.65, 0.075);
      });
    },
  };
})();
