/**
 * 轻量 Web Audio 音效合成器（零外部资源，默认静音，点击顶栏开启）
 * 包含：Akari 递进波前音阶、灯泡破损火花、Shikaku 方块、Sizeable 缩放与吸附、
 *      Linelight 开关/钥匙/隐藏紫轨、光点飞跃机关激活、纪念碑谷艾达脚步与埃舍尔契合和弦
 */
window.ChimeAudio = (function () {
  let ctx = null;
  let enabled = false;

  const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77];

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

  function playNote(freq, delay = 0, duration = 0.36, gainPeak = 0.075, wave = "sine") {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const gain = ac.createGain();
    const g2 = ac.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, now);
    g2.gain.setValueAtTime(0.16, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.018);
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
        playNote(SCALE[3], 0, 0.32, 0.07);
        playNote(SCALE[5], 0.08, 0.42, 0.07);
      }
      return enabled;
    },
    tap(step = 3) {
      playNote(SCALE[Math.abs(step) % SCALE.length], 0, 0.24, 0.055);
    },
    akariCascade(steps = 3) {
      const count = Math.min(5, Math.max(1, steps));
      for (let i = 0; i < count; i++) {
        playNote(SCALE[2 + i], i * 0.038, 0.24, 0.045);
      }
    },
    akariSmile() {
      playNote(SCALE[5], 0.05, 0.28, 0.055);
      playNote(SCALE[7], 0.12, 0.36, 0.06);
    },
    bulbSpark(step = 1) {
      playNote(SCALE[Math.min(9, 4 + step)], 0, 0.14, 0.05, "triangle");
      playNote(920 + step * 110, 0.03, 0.09, 0.03, "sawtooth");
    },
    bulbBreak() {
      if (!enabled) return;
      const ac = ensureCtx();
      if (!ac) return;
      const now = ac.currentTime;
      // Crisp electric pop + descending dead filament
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.22);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    },
    sizeablePop(grow = true) {
      if (!enabled) return;
      const ac = ensureCtx();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(grow ? 310 : 520, now);
      osc.frequency.exponentialRampToValueAtTime(grow ? 560 : 280, now + 0.13);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.075, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    },
    snapClunk() {
      playNote(392, 0, 0.14, 0.065, "triangle");
      playNote(587.33, 0.045, 0.26, 0.065, "sine");
    },
    linelightSwitch(stateOn = true) {
      const a = stateOn ? SCALE[4] : SCALE[5];
      const b = stateOn ? SCALE[7] : SCALE[3];
      playNote(a, 0, 0.25, 0.06);
      playNote(b, 0.06, 0.32, 0.06);
    },
    keyPickup() {
      playNote(SCALE[5], 0, 0.22, 0.06);
      playNote(SCALE[7], 0.06, 0.24, 0.065);
      playNote(SCALE[9], 0.12, 0.38, 0.07);
    },
    secretReveal() {
      [2, 4, 6, 7, 9].forEach((idx, i) => {
        playNote(SCALE[idx], i * 0.065, 0.44, 0.06);
      });
    },
    orbLaunch() {
      playNote(SCALE[3], 0, 0.36, 0.06);
      playNote(SCALE[5], 0.07, 0.42, 0.065);
    },
    orbLand(idx = 0) {
      const base = Math.min(5, idx * 2);
      playNote(SCALE[base + 2], 0, 0.35, 0.07, "triangle");
      playNote(SCALE[base + 4], 0.06, 0.52, 0.075, "sine");
    },
    mvStep(step = 0) {
      playNote(SCALE[3 + (step % 4)], 0, 0.13, 0.036, "triangle");
    },
    mvMechanism() {
      playNote(246.94, 0, 0.22, 0.055, "triangle");
      playNote(369.99, 0.07, 0.3, 0.06, "sine");
    },
    mvEscherSnap() {
      [3, 5, 7, 8].forEach((idx, i) => {
        playNote(SCALE[idx], i * 0.055, 0.45, 0.065);
      });
    },
    mvCrown() {
      [0, 2, 4, 5, 7, 9].forEach((idx, i) => {
        playNote(SCALE[idx], i * 0.09, 0.78, 0.078);
      });
    },
    softError() {
      playNote(220, 0, 0.16, 0.05, "triangle");
      playNote(185, 0.07, 0.2, 0.045, "triangle");
    },
    gem() {
      playNote(SCALE[4], 0, 0.32, 0.065);
      playNote(SCALE[6], 0.075, 0.38, 0.07);
      playNote(SCALE[8], 0.15, 0.5, 0.07);
    },
    turtle() {
      [3, 5, 6, 8, 9].forEach((idx, i) => {
        playNote(SCALE[idx], i * 0.07, 0.42, 0.065);
      });
    },
    unlock() {
      [0, 2, 3, 5, 7, 8].forEach((idx, i) => {
        playNote(SCALE[idx], i * 0.08, 0.62, 0.075);
      });
    },
  };
})();
