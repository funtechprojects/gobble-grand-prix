// ============================================================
// Synthesized sound effects (WebAudio, no files)
// ============================================================
const SFX = (() => {
  let ctx = null, master = null, noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem('gobble-muted') === '1'; } catch (e) { }

  function init() {
    if (!ctx) {
      // iPhone/iPad: Safari's default audio session is silenced by the ring/silent switch.
      // "playback" lets the game be heard; the in-game mute button still works.
      try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { }
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.55;
        const comp = ctx.createDynamicsCompressor();
        master.connect(comp); comp.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; }
    }
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    // Suspended (no gesture yet) or interrupted (phone call, app switch): try to start it again.
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
    // Older iOS only unlocks audio once a sound is started inside a tap, so play one silent sample.
    try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) { }
  }
  // A touch pointerdown alone doesn't count as a user gesture for audio in mobile browsers,
  // so retry on every kind of tap, click and key press until the audio is running.
  ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown'].forEach(ev =>
    window.addEventListener(ev, init, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx) init(); });
  const ok = () => ctx && !muted;

  function env(g, t0, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }
  function tone(freq, dur, type = 'sine', vol = 0.3, delay = 0, slideTo = null) {
    if (!ok()) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    env(g, t0, 0.01, vol, dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, f0, f1, vol = 0.3, delay = 0, q = 1.2, type = 'bandpass') {
    if (!ok()) return;
    const t0 = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain(); env(g, t0, 0.03, vol, dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(t0 + dur + 0.05);
  }

  // A warbly "gobble-obble-obble": sawtooth with fast pitch + amplitude wobble
  function gobble(pitch = 1, vol = 0.32, delay = 0) {
    if (!ok()) return;
    const t0 = ctx.currentTime + delay, dur = 0.62;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(520 * pitch, t0);
    o.frequency.exponentialRampToValueAtTime(330 * pitch, t0 + dur);
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 15;
    const lg = ctx.createGain(); lg.gain.value = 130 * pitch;
    lfo.connect(lg); lg.connect(o.frequency);
    const am = ctx.createGain(); am.gain.value = 0.5;
    const alfo = ctx.createOscillator(); alfo.type = 'sine'; alfo.frequency.value = 15;
    const ag = ctx.createGain(); ag.gain.value = 0.5; alfo.connect(ag); ag.connect(am.gain);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300 * pitch; f.Q.value = 1.6;
    const g = ctx.createGain(); env(g, t0, 0.02, vol, dur);
    o.connect(am); am.connect(f); f.connect(g); g.connect(master);
    [o, lfo, alfo].forEach(n => { n.start(t0); n.stop(t0 + dur + 0.05); });
  }

  return {
    init,
    get state() { return ctx ? ctx.state : 'none'; },
    get muted() { return muted; },
    setMuted(m) {
      muted = m;
      try { localStorage.setItem('gobble-muted', m ? '1' : '0'); } catch (e) { }
      if (master) master.gain.value = m ? 0 : 0.55;
    },
    gobble,
    click() { tone(880, 0.06, 'square', 0.08); },
    select() { tone(660, 0.07, 'triangle', 0.18); tone(990, 0.1, 'triangle', 0.18, 0.06); },
    back() { tone(500, 0.08, 'triangle', 0.15, 0, 300); },
    beep() { tone(587, 0.22, 'square', 0.16); },
    go() { tone(1175, 0.4, 'square', 0.16); gobble(1.15, 0.36, 0.05); },
    blip() { tone(1400, 0.03, 'sine', 0.06); },
    whoosh() { noise(0.7, 300, 4200, 0.45, 0, 0.8); tone(220, 0.5, 'sawtooth', 0.06, 0, 660); },
    pickup() { [784, 988, 1319, 1568].forEach((f, i) => tone(f, 0.12, 'triangle', 0.14, i * 0.05)); },
    hit() { tone(300, 0.35, 'sine', 0.35, 0, 70); noise(0.15, 1200, 300, 0.25); },
    splat() { noise(0.35, 900, 120, 0.4, 0, 0.7, 'lowpass'); tone(160, 0.25, 'sine', 0.2, 0, 60); },
    slip() { tone(900, 0.5, 'sine', 0.14, 0, 300); noise(0.4, 2000, 600, 0.12); },
    bonk() { tone(180, 0.25, 'square', 0.18, 0, 90); tone(720, 0.15, 'triangle', 0.1, 0.05, 1200); },
    pop() { noise(0.12, 3000, 800, 0.3); tone(1500, 0.08, 'triangle', 0.1); },
    shield() { tone(1320, 0.3, 'sine', 0.14); tone(1760, 0.35, 'sine', 0.1, 0.05); },
    block() { tone(2093, 0.25, 'triangle', 0.15); tone(1568, 0.3, 'triangle', 0.12, 0.04); noise(0.2, 5000, 2000, 0.1); },
    drop() { tone(260, 0.3, 'sine', 0.2, 0, 120); noise(0.25, 600, 200, 0.2, 0.05, 0.8, 'lowpass'); },
    wall() { noise(0.12, 500, 200, 0.18, 0, 0.8, 'lowpass'); },
    confetti() { noise(0.35, 1500, 6000, 0.25); for (let i = 0; i < 5; i++) tone(1200 + Math.random() * 1600, 0.06, 'triangle', 0.05, 0.05 + i * 0.05); },
    lap() { tone(784, 0.12, 'square', 0.12); tone(1047, 0.2, 'square', 0.12, 0.1); },
    finalLap() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'square', 0.12, i * 0.09)); },
    fanfare() {
      const n = [523, 523, 523, 659, 784, 659, 784, 1047];
      const d = [0, .12, .24, .36, .6, .84, .96, 1.2];
      n.forEach((f, i) => { tone(f, i === 7 ? 0.9 : 0.16, 'square', 0.12, d[i]); tone(f / 2, i === 7 ? 0.9 : 0.16, 'triangle', 0.1, d[i]); });
      gobble(1.1, 0.3, 1.25);
    }
  };
})();
