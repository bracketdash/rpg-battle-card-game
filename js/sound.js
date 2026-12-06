/* Tiny synthesized sound effects (Web Audio, no asset files). */
(function (root) {
  "use strict";
  let ctx = null;
  let muted = false;
  try {
    muted = localStorage.getItem("rbc_muted") === "1";
  } catch (e) {}

  function ac() {
    if (!ctx) {
      const C = root.AudioContext || root.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, dur, opts) {
    const a = ac();
    if (!a) return;
    const o = opts || {};
    const t0 = a.currentTime + (o.delay || 0);
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.18, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(a.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, opts) {
    const a = ac();
    if (!a) return;
    const o = opts || {};
    const t0 = a.currentTime + (o.delay || 0);
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = o.filter || "lowpass";
    f.frequency.setValueAtTime(o.freq || 1200, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(o.vol || 0.25, t0);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t0);
  }

  const SOUNDS = {
    card: () => noise(0.08, { filter: "highpass", freq: 2500, vol: 0.12 }),
    hit: () => {
      noise(0.18, { freq: 900, to: 200, vol: 0.35 });
      tone(140, 0.18, { type: "square", to: 60, vol: 0.1 });
    },
    bigHit: () => {
      noise(0.35, { freq: 1400, to: 120, vol: 0.45 });
      tone(110, 0.35, { type: "sawtooth", to: 40, vol: 0.14 });
    },
    heal: () => {
      tone(523, 0.25, { vol: 0.12 });
      tone(784, 0.3, { delay: 0.08, vol: 0.1 });
      tone(1047, 0.35, { delay: 0.16, vol: 0.08 });
    },
    revive: () => {
      [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { delay: i * 0.07, vol: 0.1, type: "triangle" }));
    },
    ko: () => {
      tone(220, 0.6, { type: "sawtooth", to: 40, vol: 0.16 });
      noise(0.5, { freq: 500, to: 60, vol: 0.3, delay: 0.05 });
    },
    dodge: () => noise(0.25, { filter: "bandpass", freq: 600, to: 3000, vol: 0.3 }),
    counter: () => {
      tone(880, 0.25, { type: "square", vol: 0.08 });
      tone(1320, 0.3, { type: "square", vol: 0.06, delay: 0.04 });
      noise(0.15, { filter: "highpass", freq: 3000, vol: 0.2 });
    },
    trick: () => {
      tone(660, 0.12, { type: "triangle", vol: 0.1 });
      tone(440, 0.18, { type: "triangle", vol: 0.1, delay: 0.1 });
    },
    draw: () => noise(0.06, { filter: "highpass", freq: 4000, vol: 0.08 }),
    turn: () => {
      tone(392, 0.16, { type: "triangle", vol: 0.12 });
      tone(523, 0.25, { type: "triangle", vol: 0.12, delay: 0.13 });
    },
    pick: () => tone(660, 0.15, { type: "triangle", vol: 0.12, to: 990 }),
    alert: () => {
      tone(988, 0.12, { type: "square", vol: 0.07 });
      tone(988, 0.12, { type: "square", vol: 0.07, delay: 0.16 });
    },
    win: () => {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
        tone(f, 0.4, { delay: i * 0.13, vol: 0.12, type: "triangle" }),
      );
    },
    lose: () => {
      [392, 330, 262].forEach((f, i) => tone(f, 0.5, { delay: i * 0.2, vol: 0.12, type: "triangle" }));
    },
  };

  root.RBC = root.RBC || {};
  root.RBC.sound = {
    play(name) {
      if (muted || !SOUNDS[name]) return;
      try {
        SOUNDS[name]();
      } catch (e) {}
    },
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      try {
        localStorage.setItem("rbc_muted", muted ? "1" : "0");
      } catch (e) {}
      return muted;
    },
  };
})(typeof self !== "undefined" ? self : this);
