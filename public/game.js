'use strict';
// Pro Street Football: arcade 5-on-5 street football for phones.
// World units are yards. x runs across the field (0..W), y runs down the screen (0..LEN).
// The Sliders (team 0, the player) always attack the top end zone; the Dogs (team 1, CPU) attack the bottom.
(() => {
  const $ = (id) => document.getElementById(id);
  const W = 30, LEN = 76, GT = 8, GB = 68, MID = 38;
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hyp = Math.hypot;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const dir = (t) => (t === 0 ? -1 : 1);
  const other = (t) => 1 - t;
  const LIVE = { held: 1, air: 1, run: 1 };
  const SPR = 1.35; // sprites are drawn larger than their footprint so they read on a phone

  const TEAMS = [
    { name: 'Sliders', abbr: 'SLD', color: '#ff7a1a', dark: '#8f3a00', helmet: '#202024', numc: '#1a1a1a', pop: '#ffb347' },
    { name: 'Dogs', abbr: 'DOG', color: '#16c0b0', dark: '#07665d', helmet: '#f2f2f2', numc: '#04302b', pop: '#7cf8ff' },
  ];
  // slot 0 = QB / safety, 1 = center / rusher, 2-4 = receivers / corners
  const ROSTER = [
    [{ n: 'Ace', num: 7, spd: 6.7 }, { n: 'Bricks', num: 55, spd: 6.3 }, { n: 'Jet', num: 1, spd: 7.7 }, { n: 'Smoke', num: 11, spd: 7.4 }, { n: 'Tiny', num: 84, spd: 7.1 }],
    [{ n: 'Hound', num: 9, spd: 6.7 }, { n: 'Tank', num: 72, spd: 6.4 }, { n: 'Flash', num: 3, spd: 7.7 }, { n: 'Rico', num: 21, spd: 7.4 }, { n: 'Boom', num: 44, spd: 7.2 }],
  ];
  const VENUES = [
    { name: 'The Lot', kind: 'lot', ground: '#3d3e44', paint: '#f3efe0', accent: '#ffd400', out: '#26262b', walk: '#6d6c68', wall: '#7a3b2e', mortar: '#4f241b' },
    { name: 'Rooftop', kind: 'roof', ground: '#5d6672', paint: '#ffffff', accent: '#ff4fa3', out: '#1b1e25', walk: '#7c848f', wall: '#2f3440', mortar: '#1d2028' },
    { name: 'Sandlot', kind: 'park', ground: '#5c8a37', paint: '#fffbe8', accent: '#ffef5a', out: '#3b5523', walk: '#a07b4f', wall: '#7d5a3c', mortar: '#4e3826', dirt: '#a8834f' },
  ];
  const DIFFS = {
    rookie: { label: 'Rookie', spd: 0.9, react: 0.5, open: 1.7, err: 1.7, intc: 0.1, brkup: 0.2, brk: 0.38, cbrk: 0.12, juke: 0.15, rush: 2.7 },
    pro: { label: 'Pro', spd: 0.97, react: 0.32, open: 2.6, err: 1.0, intc: 0.2, brkup: 0.3, brk: 0.24, cbrk: 0.2, juke: 0.3, rush: 2.3 },
    legend: { label: 'Legend', spd: 1.03, react: 0.2, open: 3.2, err: 0.5, intc: 0.3, brkup: 0.4, brk: 0.13, cbrk: 0.28, juke: 0.5, rush: 1.95 },
  };
  const TARGETS = [14, 21, 35];

  // Offensive plays. Receiver routes are waypoints [x, depth past the line]. end: what to do after the last one.
  const OPLAYS = [
    { id: 'slants', name: 'Slant City', desc: 'Quick inside cuts. Get it out fast.',
      r: { 2: { p: [[4, 3], [13, 9], [17, 12]], end: 'sit' }, 3: { p: [[26, 3], [17, 9], [13, 12]], end: 'sit' }, 4: { p: [[20, 2], [25, 7], [29, 9]], end: 'sit' } } },
    { id: 'verts', name: 'Four Verts', desc: 'Everybody goes deep. Air it out.',
      r: { 2: { p: [[4, 45]], end: 'go' }, 3: { p: [[26, 45]], end: 'go' }, 4: { p: [[20, 8], [14, 45]], end: 'go' } } },
    { id: 'curls', name: 'Curl & Drag', desc: 'Hooks outside, a drag underneath.',
      r: { 2: { p: [[4, 11], [6, 9]], end: 'sit' }, 3: { p: [[26, 11], [24, 9]], end: 'sit' }, 4: { p: [[20, 4], [14, 5], [3, 6]], end: 'drift' } } },
    { id: 'corner', name: 'Post Corner', desc: 'Sell the post, break for the pylon.',
      r: { 2: { p: [[4, 8], [11, 14], [15, 45]], end: 'go' }, 3: { p: [[26, 9], [22, 13], [29, 22]], end: 'go' }, 4: { p: [[20, 1], [27, 2], [29, 6]], end: 'sit' } } },
    { id: 'screen', name: 'Bubble Screen', desc: 'Toss it to Tiny, Bricks leads the way.', screen: 4,
      r: { 2: { p: [[4, 45]], end: 'go' }, 3: { p: [[26, 45]], end: 'go' }, 4: { p: [[24, -3]], end: 'sit' } } },
    { id: 'keeper', name: 'QB Keeper', desc: 'Receivers clear out. Tuck it and run.', keeper: true,
      r: { 2: { p: [[4, 6], [1, 10]], end: 'sit' }, 3: { p: [[26, 6], [29, 10]], end: 'sit' }, 4: { p: [[20, 45]], end: 'go' } } },
  ];
  const DPLAYS = [
    { id: 'man', name: 'Lock Down', desc: 'Man-to-man. Safety over the top.' },
    { id: 'zone', name: 'Deep Zone', desc: 'Sit in zones. Nothing gets behind you.' },
    { id: 'blitz', name: 'Send It', desc: 'Two rushers, no wait. Risky.' },
    { id: 'spy', name: 'QB Spy', desc: 'No rush. Shadow the quarterback.' },
  ];
  const PASS = { A: 2, B: 3, C: 4 };
  const PASSCOL = { 2: '#8e24aa', 3: '#f4511e', 4: '#1565c0' };

  // ---------- settings ----------
  const S = Object.assign({ venue: 0, diff: 'pro', target: 21, sound: true, w: 0, l: 0 }, (() => {
    try { return JSON.parse(localStorage.getItem('psf') || '{}'); } catch (e) { return {}; }
  })());
  if (!DIFFS[S.diff]) S.diff = 'pro';
  const save = () => { try { localStorage.setItem('psf', JSON.stringify(S)); } catch (e) {} };
  let D = DIFFS[S.diff];

  // ---------- audio ----------
  let actx = null, master = null, noiseBuf = null;
  function audioInit() {
    if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      master = actx.createGain(); master.gain.value = 0.5; master.connect(actx.destination);
      noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { actx = null; }
  }
  function tone(f1, f2, dur, type = 'sine', vol = 0.25, delay = 0) {
    const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, freq, vol, type = 'lowpass', delay = 0, attack = 0.005) {
    const t = actx.currentTime + delay, s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  function sfx(n) {
    if (!S.sound || !actx) return;
    try {
      switch (n) {
        case 'whistle': tone(2900, 2750, 0.14, 'square', 0.05); tone(2950, 2800, 0.32, 'square', 0.05, 0.17); break;
        case 'hike': tone(180, 120, 0.12, 'square', 0.15); break;
        case 'throw': noise(0.18, 2500, 0.2, 'highpass'); break;
        case 'catch': tone(900, 600, 0.06, 'square', 0.12); noise(0.08, 900, 0.2); break;
        case 'hit': noise(0.18, 700, 0.6); tone(120, 60, 0.15, 'sine', 0.4); break;
        case 'tackle': noise(0.3, 500, 0.8); tone(100, 45, 0.25, 'sine', 0.6); break;
        case 'juke': tone(260, 900, 0.14, 'triangle', 0.18); noise(0.12, 3000, 0.1, 'highpass'); break;
        case 'spin': tone(300, 1200, 0.3, 'triangle', 0.15); break;
        case 'dive': noise(0.25, 1500, 0.25, 'bandpass'); break;
        case 'hype': tone(150, 1400, 0.7, 'sawtooth', 0.12); tone(300, 2000, 0.7, 'square', 0.05, 0.1); break;
        case 'click': tone(600, 500, 0.04, 'square', 0.08); break;
        case 'crowd': noise(1.6, 1100, 0.35, 'bandpass', 0, 0.25); break;
        case 'td': noise(2.2, 1100, 0.45, 'bandpass', 0, 0.3); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0, 0.25, 'triangle', 0.18, i * 0.12)); break;
        case 'bad': tone(300, 150, 0.4, 'sawtooth', 0.12); break;
      }
    } catch (e) {}
  }
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  // ---------- canvas ----------
  const cv = $('field'), ctx = cv.getContext('2d');
  let cw = 0, ch = 0, dpr = 1;
  function resize() {
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cw = window.innerWidth; ch = window.innerHeight;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    resetStick();
  }
  window.addEventListener('resize', resize);

  // ---------- field art (pre-rendered) ----------
  let fieldArt = null, crowd = [];
  function sprayLine(g, x1, y1, x2, y2, w, color) {
    const n = Math.max(2, Math.round(hyp(x2 - x1, y2 - y1) / 1.5));
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.globalAlpha = 0.85;
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n, j = i === 0 || i === n ? 0 : 0.05;
      const x = x1 + (x2 - x1) * t + rnd(-j, j), y = y1 + (y2 - y1) * t + rnd(-j, j);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    g.fillStyle = color; g.globalAlpha = 0.35;
    for (let i = 0; i < n * 5; i++) {
      const t = Math.random(), s = rnd(0.02, 0.07);
      g.fillRect(x1 + (x2 - x1) * t + rnd(-w * 1.6, w * 1.6), y1 + (y2 - y1) * t + rnd(-w * 1.6, w * 1.6), s, s);
    }
    g.globalAlpha = 1;
  }
  function buildField() {
    const v = VENUES[S.venue], PPY = 22, X0 = -7, Y0 = -5, WW = W + 14, HH = LEN + 10;
    const c = document.createElement('canvas'); c.width = WW * PPY; c.height = HH * PPY;
    const g = c.getContext('2d'); g.scale(PPY, PPY); g.translate(-X0, -Y0);
    g.fillStyle = v.out; g.fillRect(X0, Y0, WW, HH);
    // walls with bricks and tags
    for (const side of [0, 1]) {
      const wx = side ? W + 4.6 : X0, ww = 2.4;
      g.fillStyle = v.wall; g.fillRect(wx, Y0, ww, HH);
      g.strokeStyle = v.mortar; g.lineWidth = 0.06;
      for (let y = Y0, r = 0; y < Y0 + HH; y += 0.45, r++) {
        g.beginPath(); g.moveTo(wx, y); g.lineTo(wx + ww, y); g.stroke();
        for (let x = wx + (r % 2) * 0.45; x < wx + ww; x += 0.9) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 0.45); g.stroke(); }
      }
      const cols = ['#ff3d7f', '#00e5ff', '#ffea00', '#76ff03', '#ff9100', '#d500f9'];
      for (let i = 0; i < 9; i++) {
        g.globalAlpha = 0.55; g.fillStyle = cols[i % cols.length];
        g.beginPath(); g.ellipse(wx + ww / 2, rnd(Y0 + 4, Y0 + HH - 4), rnd(0.6, 1.1), rnd(1.5, 4), 0, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 0.9;
      const tags = side ? ['DOCKS', 'PSF', 'HYPE', 'NO REFS'] : ['SOUTHSIDE', 'BALL OUT', 'PSF', 'GO DEEP'];
      tags.forEach((t, i) => {
        g.save(); g.translate(wx + ww / 2, Y0 + 10 + i * (HH - 16) / tags.length); g.rotate(side ? Math.PI / 2 : -Math.PI / 2);
        g.font = 'italic 900 1.5px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 0.25; g.strokeStyle = '#111'; g.strokeText(t, 0, 0); g.fillStyle = cols[(i * 2 + side) % cols.length]; g.fillText(t, 0, 0);
        g.restore();
      });
      g.globalAlpha = 1;
      // sidewalk
      g.fillStyle = v.walk; g.fillRect(side ? W + 0.6 : -1.6, Y0, 1.0, HH);
    }
    // end fences
    for (const y of [Y0, LEN + 1.5]) {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-1.6, y, W + 3.2, 3.5);
      g.strokeStyle = 'rgba(200,200,210,.5)'; g.lineWidth = 0.05;
      for (let x = -1.6; x < W + 1.6; x += 0.6) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3.5, y + 3.5); g.moveTo(x + 3.5, y); g.lineTo(x, y + 3.5); g.stroke(); }
    }
    // playing surface
    g.fillStyle = v.ground; g.fillRect(-0.6, -0.6, W + 1.2, LEN + 1.2);
    if (v.kind === 'park') {
      for (let y = 0; y < LEN; y += 5) { g.fillStyle = (y / 5) % 2 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.05)'; g.fillRect(-0.6, y, W + 1.2, 5); }
      g.fillStyle = v.dirt;
      for (let i = 0; i < 16; i++) { g.globalAlpha = rnd(0.25, 0.55); g.beginPath(); g.ellipse(rnd(3, W - 3), rnd(4, LEN - 4), rnd(1, 3), rnd(0.7, 2), rnd(3), 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
      for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(20,60,10,.35)' : 'rgba(150,200,90,.25)'; g.fillRect(rnd(-0.6, W + 0.6), rnd(-0.6, LEN + 0.6), 0.06, rnd(0.1, 0.25)); }
    } else {
      for (let i = 0; i < 11000; i++) { const l = Math.random() < 0.5; g.fillStyle = l ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.14)'; const s = rnd(0.04, 0.14); g.fillRect(rnd(-0.6, W + 0.6), rnd(-0.6, LEN + 0.6), s, s); }
      if (v.kind === 'roof') {
        g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 0.08;
        for (let x = 0; x <= W; x += 3) { g.beginPath(); g.moveTo(x, -0.6); g.lineTo(x, LEN + 0.6); g.stroke(); }
        for (let y = 0; y <= LEN; y += 3) { g.beginPath(); g.moveTo(-0.6, y); g.lineTo(W + 0.6, y); g.stroke(); }
      }
      g.fillStyle = 'rgba(0,0,0,.16)';
      for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(rnd(2, W - 2), rnd(3, LEN - 3), rnd(0.6, 2), rnd(0.4, 1.4), rnd(3), 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.07;
      for (let i = 0; i < 22; i++) {
        let x = rnd(0, W), y = rnd(0, LEN); g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += rnd(-1.5, 1.5); y += rnd(-1.5, 1.5); g.lineTo(x, y); }
        g.stroke();
      }
    }
    // end zones
    for (const t of [0, 1]) {
      const y0 = t === 1 ? 0 : GB, tm = TEAMS[t];
      g.fillStyle = tm.color; g.globalAlpha = 0.28; g.fillRect(0, y0, W, 8); g.globalAlpha = 1;
      g.save(); g.translate(W / 2, y0 + 4); g.font = 'italic 900 4.2px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.globalAlpha = 0.85; g.lineWidth = 0.35; g.strokeStyle = '#111'; g.strokeText(tm.name.toUpperCase(), 0, 0);
      g.fillStyle = tm.color; g.fillText(tm.name.toUpperCase(), 0, 0); g.restore(); g.globalAlpha = 1;
    }
    // lines
    sprayLine(g, 0, 0, 0, LEN, 0.22, v.paint); sprayLine(g, W, 0, W, LEN, 0.22, v.paint);
    sprayLine(g, 0, 0, W, 0, 0.22, v.paint); sprayLine(g, 0, LEN, W, LEN, 0.22, v.paint);
    sprayLine(g, 0, GT, W, GT, 0.3, v.paint); sprayLine(g, 0, GB, W, GB, 0.3, v.paint);
    for (let k = 1; k < 6; k++) {
      const y = GT + k * 10; sprayLine(g, 0.4, y, W - 0.4, y, 0.16, v.paint);
      const n = String(Math.min(k * 10, 60 - k * 10));
      for (const [x, r] of [[2.6, -Math.PI / 2], [W - 2.6, Math.PI / 2]]) {
        g.save(); g.translate(x, y); g.rotate(r); g.font = '900 2.3px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.globalAlpha = 0.8; g.fillStyle = v.paint; g.fillText(n, 0, 0); g.restore(); g.globalAlpha = 1;
      }
    }
    for (let y = GT + 5; y < GB; y += 10) { sprayLine(g, 0.3, y, 1.3, y, 0.12, v.paint); sprayLine(g, W - 1.3, y, W - 0.3, y, 0.12, v.paint); sprayLine(g, 11, y, 12, y, 0.12, v.paint); sprayLine(g, 18, y, 19, y, 0.12, v.paint); }
    // midfield logo
    g.globalAlpha = 0.8; g.strokeStyle = v.accent; g.lineWidth = 0.3; g.beginPath(); g.arc(W / 2, MID, 3.6, 0, Math.PI * 2); g.stroke();
    g.save(); g.translate(W / 2, MID); g.rotate(-0.15); g.font = 'italic 900 2.4px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = v.accent; g.fillText('PSF', 0, 0.1); g.restore(); g.globalAlpha = 1;
    // props by the sidelines
    const prop = (x, y, kind) => {
      if (kind === 0) { g.fillStyle = '#ff6d00'; g.beginPath(); g.moveTo(x, y - 0.45); g.lineTo(x + 0.35, y + 0.35); g.lineTo(x - 0.35, y + 0.35); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 0.18, y - 0.05, 0.36, 0.12); }
      else if (kind === 1) { g.fillStyle = '#111'; g.beginPath(); g.arc(x, y, 0.55, 0, 7); g.fill(); g.fillStyle = v.out; g.beginPath(); g.arc(x, y, 0.25, 0, 7); g.fill(); }
      else { g.fillStyle = '#5f6b73'; g.beginPath(); g.arc(x, y, 0.5, 0, 7); g.fill(); g.strokeStyle = '#3c454b'; g.lineWidth = 0.08; g.beginPath(); g.arc(x, y, 0.36, 0, 7); g.stroke(); }
    };
    for (let i = 0; i < 10; i++) prop(Math.random() < 0.5 ? -1.1 : W + 1.1, rnd(2, LEN - 2), i % 3);
    fieldArt = { c, X0, Y0, PPY, WW, HH };
    // crowd along the walls
    crowd = [];
    const shirt = ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#fafafa', '#212121', '#8e24aa', TEAMS[0].color, TEAMS[1].color, TEAMS[0].color];
    const skin = ['#f1c27d', '#c68642', '#8d5524', '#e0ac69', '#5a3825', '#ffdbac'];
    for (const side of [0, 1]) for (let y = -2; y < LEN + 2; y += rnd(0.9, 1.7)) {
      crowd.push({ x: side ? rnd(W + 2.2, W + 4.1) : rnd(-4.1, -2.2), y, c: shirt[(Math.random() * shirt.length) | 0], s: skin[(Math.random() * skin.length) | 0], ph: rnd(7) });
    }
  }

  // ---------- game state ----------
  let G = null;
  const cam = { x: W / 2, y: MID, vw: 30, sc: 12, ox: 0, oy: 0, shake: 0 };
  let parts = [], pops = [];
  const input = { jx: 0, jy: 0, turbo: false, keys: {} };

  function mkPlayer(team, slot) {
    const r = ROSTER[team][slot];
    return { team, slot, name: r.n, num: r.num, spd: r.spd, x: 15, y: MID, vx: 0, vy: 0, dvx: 0, dvy: 0, face: dir(team) < 0 ? -Math.PI / 2 : Math.PI / 2,
      down: 0, inv: 0, jukeT: 0, jukeCd: 0, spinT: 0, spinCd: 0, diveT: 0, eng: 0, engT: 0, tcd: 0, anim: rnd(6), tx: 0, ty: 0,
      route: null, ri: 0, end: 'sit', ldx: 0, ldy: 0, rushing: false, blockTgt: null, lastJuke: 1, slow: 0 };
  }
  const allP = () => G.P[0].concat(G.P[1]);
  const startLos = (t) => (t === 0 ? GB - 15 : GT + 15);
  const goalOf = (t) => (t === 0 ? GT : GB);

  function newGame() {
    D = DIFFS[S.diff];
    G = { score: [0, 0], poss: 0, down: 1, los: startLos(0), fd: 0, goal: false, hype: [0, 0], hypeT: [0, 0], turbo: 1,
      P: [[0, 1, 2, 3, 4].map((s) => mkPlayer(0, s)), [0, 1, 2, 3, 4].map((s) => mkPlayer(1, s))],
      ball: { state: 'held', holder: null, x: 15, y: MID, z: 0 }, phase: 'call', t: 0, ctrl: null, paused: false, deadT: 0,
      offPlay: OPLAYS[0], defPlay: 'man', mir: false, slowmo: 0, over: false, defCtrlSlot: 0, plays: 0, crowd: 0,
      stats: { pass: 0, rush: 0, style: 0, comp: 0, att: 0, ints: 0, sacks: 0, tds: 0 } };
    setFD();
    parts = []; pops = [];
    showOnly('hud');
    toPlayCall();
  }

  function setFD() {
    const d = dir(G.poss), g = goalOf(G.poss);
    G.fd = G.los + d * 15; G.goal = false;
    if ((G.fd - g) * d >= 0) { G.fd = g; G.goal = true; }
  }
  const ord = (n) => ['1st', '2nd', '3rd', '4th'][n - 1] || n + 'th';
  function downText() { return `${ord(G.down)} & ${G.goal ? 'Goal' : Math.max(1, Math.round(Math.abs(G.fd - G.los)))}`; }
  function spotText() {
    const own = Math.round(Math.abs(G.los - (G.poss === 0 ? GB : GT)));
    const where = own === 30 ? 'midfield' : own < 30 ? 'own ' + own : 'their ' + (60 - own);
    return `${TEAMS[G.poss].abbr} ball · ${where}`;
  }

  // ---------- play calling ----------
  function toPlayCall() {
    G.phase = 'call';
    if (G.poss === 0) { G.offPlay = G.offPlay || OPLAYS[0]; }
    placeFormation();
    const off = G.poss === 0;
    $('pctitle').textContent = off ? 'Call your play' : 'Call your defense';
    $('pcsit').textContent = downText() + ' · ' + spotText();
    const box = $('cards'); box.innerHTML = '';
    (off ? OPLAYS : DPLAYS).forEach((pl) => {
      const b = document.createElement('button'); b.className = 'card' + (off ? '' : ' def');
      const c = document.createElement('canvas'); c.width = 600; c.height = 172;
      b.appendChild(c);
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = pl.name; b.appendChild(nm);
      const ds = document.createElement('div'); ds.className = 'ds'; ds.textContent = pl.desc; b.appendChild(ds);
      b.addEventListener('click', () => { audioInit(); sfx('click'); choosePlay(pl); });
      box.appendChild(b);
      drawCard(c, pl, off);
    });
    $('playcall').hidden = false;
  }

  function drawCard(c, pl, off) {
    const g = c.getContext('2d'); g.scale(2, 2);
    const mx = (x) => 12 + (x / W) * 276, my = (f) => 70 - Math.min(24, f) * 2.4;
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(4, 70); g.lineTo(296, 70); g.stroke();
    const O = [[15, -4.5], [15, -0.9], [4, -1], [26, -1], [20, -1.6]];
    const arrow = (pts, col, dash) => {
      g.strokeStyle = col; g.lineWidth = 2.2; g.setLineDash(dash ? [4, 4] : []); g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]);
      const [x2, y2] = pts[pts.length - 1], [x1, y1] = pts[pts.length - 2], a = Math.atan2(y2 - y1, x2 - x1);
      g.fillStyle = col; g.beginPath(); g.moveTo(x2 + Math.cos(a) * 5, y2 + Math.sin(a) * 5);
      g.lineTo(x2 + Math.cos(a + 2.4) * 6, y2 + Math.sin(a + 2.4) * 6); g.lineTo(x2 + Math.cos(a - 2.4) * 6, y2 + Math.sin(a - 2.4) * 6); g.fill();
    };
    const dot = (x, f, col) => { g.fillStyle = col; g.beginPath(); g.arc(mx(x), my(f), 5, 0, 7); g.fill(); };
    const X = (x, f, col) => { g.strokeStyle = col; g.lineWidth = 2.5; const a = mx(x), b = my(f); g.beginPath(); g.moveTo(a - 4, b - 4); g.lineTo(a + 4, b + 4); g.moveTo(a + 4, b - 4); g.lineTo(a - 4, b + 4); g.stroke(); };
    if (off) {
      for (const k of [2, 3, 4]) {
        const r = pl.r[k]; arrow([[mx(O[k][0]), my(O[k][1])], ...r.p.map(([x, f]) => [mx(x), my(f)])], PASSCOL[k]);
      }
      if (pl.keeper) arrow([[mx(15), my(-4.5)], [mx(13), my(8)]], '#ffe066', true);
      if (pl.screen) arrow([[mx(15), my(-0.9)], [mx(23), my(1)]], '#ccc', true);
      O.forEach(([x, f], i) => dot(x, f, i >= 2 ? PASSCOL[i] : TEAMS[0].color));
      ['A', 'B', 'C'].forEach((l, i) => { g.fillStyle = '#fff'; g.font = '900 8px Arial'; g.textAlign = 'center'; g.fillText(l, mx(O[i + 2][0]), my(O[i + 2][1]) + 3); });
    } else {
      O.forEach(([x, f]) => dot(x, f, 'rgba(255,255,255,.35)'));
      const col = TEAMS[0].color;
      if (pl.id === 'man' || pl.id === 'spy') {
        for (const k of [2, 3, 4]) { X(O[k][0], 5.5, col); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(mx(O[k][0]), my(5)); g.lineTo(mx(O[k][0]), my(-0.5)); g.stroke(); }
        X(15, 15, col);
        if (pl.id === 'man') { X(15, 1.7, col); arrow([[mx(15), my(1.7)], [mx(17), my(-0.5)], [mx(15.5), my(-3.5)]], '#ff5252', true); }
        else { X(15, 4.5, col); arrow([[mx(15), my(4.5)], [mx(8), my(4.5)]], '#ffe066'); arrow([[mx(15), my(4.5)], [mx(22), my(4.5)]], '#ffe066'); }
      } else if (pl.id === 'zone') {
        for (const [x, f, r] of [[6, 8, 24], [24, 8, 24], [15, 5, 20], [15, 16, 30]]) { g.fillStyle = 'rgba(22,192,176,.25)'; g.beginPath(); g.ellipse(mx(x), my(f), r * 1.4, r * 0.55, 0, 0, 7); g.fill(); X(x, f, col); }
        X(15, 1.7, col); arrow([[mx(15), my(1.7)], [mx(17), my(-0.5)], [mx(15.5), my(-3.5)]], '#ff5252', true);
      } else {
        X(4, 5.5, col); X(26, 5.5, col); X(15, 13, col);
        X(15, 1.7, col); X(20, 3, col);
        arrow([[mx(15), my(1.7)], [mx(13.5), my(-3.5)]], '#ff5252'); arrow([[mx(20), my(3)], [mx(16.5), my(-3.8)]], '#ff5252');
      }
    }
  }

  function choosePlay(pl) {
    if (G.phase !== 'call') return;
    if (G.poss === 0) {
      G.offPlay = pl;
      const r = Math.random(); G.defPlay = r < 0.42 ? 'man' : r < 0.72 ? 'zone' : r < 0.9 ? 'blitz' : 'spy';
    } else {
      G.defPlay = pl.id;
      const w = [3, 2, 2, 2, 1, 1], tot = w.reduce((a, b) => a + b); let r = rnd(tot), i = 0;
      while (r > w[i]) { r -= w[i]; i++; }
      G.offPlay = OPLAYS[i];
    }
    placeFormation();
    G.phase = 'presnap'; G.t = 0;
    $('playcall').hidden = true;
  }

  function placeFormation() {
    const o = G.poss, d = dir(o), df = other(o);
    G.mir = o === 1 ? Math.random() < 0.5 : false;
    const X = (x) => (G.mir ? W - x : x);
    const wp = (x, f) => ({ x: X(x), y: G.los + d * f });
    const offPos = [[15, -4.5], [15, -0.9], [4, -1], [26, -1], [20, -1.6]];
    const reset = (p) => {
      p.vx = p.vy = p.dvx = p.dvy = 0; p.down = p.inv = p.jukeT = p.jukeCd = p.spinT = p.spinCd = p.diveT = p.eng = p.engT = p.tcd = p.slow = 0;
      p.route = null; p.ri = 0; p.rushing = false; p.blockTgt = null;
    };
    G.P[o].forEach((p, s) => {
      reset(p); const w = wp(...offPos[s]); p.x = w.x; p.y = w.y; p.face = d < 0 ? -Math.PI / 2 : Math.PI / 2;
      const r = G.offPlay.r[s];
      if (r) { p.route = r.p.map(([x, f]) => wp(x, f)); p.end = r.end; p.ldx = 0; p.ldy = d; }
    });
    const dp = G.defPlay;
    let defPos;
    if (dp === 'zone') defPos = [[15, 16], [15, 1.7], [6, 8], [24, 8], [15, 5]];
    else if (dp === 'blitz') defPos = [[15, 13], [15, 1.7], [4.5, 5.5], [25.5, 5.5], [20, 3]];
    else if (dp === 'spy') defPos = [[15, 15], [15, 4.5], [4.5, 5.5], [25.5, 5.5], [19.5, 5]];
    else defPos = [[15, 14], [15, 1.7], [4.5, 5.5], [25.5, 5.5], [19.5, 5]];
    G.zoneA = { 0: wp(15, 16), 2: wp(6, 8), 3: wp(24, 8), 4: wp(15, 5) };
    G.P[df].forEach((p, s) => { reset(p); const w = wp(...defPos[s]); p.x = w.x; p.y = w.y; p.tx = p.x; p.ty = p.y; p.face = d < 0 ? Math.PI / 2 : -Math.PI / 2; });
    G.ball = { state: 'held', holder: null, x: G.P[o][1].x, y: G.P[o][1].y, z: 0 };
    G.ctrl = o === 0 ? G.P[0][0] : G.P[0][G.defCtrlSlot];
  }

  function snap() {
    const o = G.poss;
    G.phase = 'held'; G.t = 0; G.snapPoss = o; G.intercepted = false; G.passThrown = false; G.qbRun = false; G.sackable = true;
    G.qbEval = 0; G.lastSeen = 0; G.plays++;
    G.ball.holder = G.P[o][0]; G.ball.state = 'held';
    G.rushDelay = G.defPlay === 'blitz' ? 0.2 : G.defPlay === 'spy' ? 99 : (o === 1 ? 2.3 : D.rush);
    for (const p of allP()) { p.ri = 0; p.tx = p.x; p.ty = p.y; }
    sfx('hike');
    if (o === 0 && G.hype[1] >= 1000 && Math.random() < 0.7) activateHype(1);
    $('hikebtn').hidden = true;
  }

  // ---------- movement ----------
  function maxSpd(p, turbo) {
    let s = p.spd;
    if (p.team === 1) s *= D.spd;
    if (G.hypeT[p.team] > 0) s *= 1.15;
    if (turbo) s *= p.team === 0 && p === G.ctrl ? 1.3 : 1.08;
    if (p.eng > 0) s *= 0.3 + Math.min(0.55, p.engT * 0.22);
    if (p.spinT > 0) s *= 0.85;
    if (p.slow > 0) s *= 0.55;
    return s;
  }
  function steerTo(p, x, y, mul = 1, arrive = true, turbo = false) {
    const dx = x - p.x, dy = y - p.y, d = hyp(dx, dy);
    if (d < 0.12) { p.dvx = p.dvy = 0; return; }
    let sp = maxSpd(p, turbo) * mul;
    if (arrive && d < 1.4) sp *= d / 1.4;
    p.dvx = (dx / d) * sp; p.dvy = (dy / d) * sp;
  }
  function steerDir(p, dx, dy, mul = 1, turbo = false) {
    const d = hyp(dx, dy);
    if (d < 0.001) { p.dvx = p.dvy = 0; return; }
    const sp = maxSpd(p, turbo) * mul;
    p.dvx = (dx / d) * sp; p.dvy = (dy / d) * sp;
  }
  function lagTarget(p, x, y, react, dt) {
    const k = Math.min(1, dt / Math.max(0.05, react));
    p.tx += (x - p.tx) * k; p.ty += (y - p.ty) * k;
  }
  const reactOf = (p) => (G.hypeT[p.team] > 0 ? 0.12 : p.team === 1 ? D.react : 0.3);

  // ---------- AI ----------
  function aiAll(dt) {
    const ph = G.phase;
    if (ph === 'run') assignBlocks();
    for (const p of allP()) {
      if (p.down > 0 || p.diveT > 0 || p.jukeT > 0) continue;
      if (p === G.ctrl && (p === G.ball.holder || stickActive())) continue;
      if (ph === 'held') aiHeld(p, dt);
      else if (ph === 'air') aiAir(p, dt);
      else if (ph === 'run') aiRun(p, dt);
    }
  }
  function aiHeld(p, dt) {
    const o = G.poss;
    if (p.team === o) {
      if (p.slot === 0) { if (p === G.ball.holder) cpuQB(p, dt); }
      else if (p.slot === 1) cBlockHeld(p);
      else runRoute(p);
      return;
    }
    const dp = G.defPlay;
    if ((p.slot === 1 && dp !== 'spy') || (dp === 'blitz' && p.slot === 4)) return rusher(p);
    if (p.slot === 1 && dp === 'spy') { const qb = G.ball.holder; return steerTo(p, qb.x, G.los + dir(o) * 4.5, 1); }
    if (dp === 'zone') return zoneDef(p, dt);
    if (p.slot === 0) { if (dp === 'blitz') return manCover(p, G.P[o][4], dt, 2.4); return safety(p, dt); }
    return manCover(p, G.P[o][p.slot], dt, 1.2);
  }
  function rusher(p) {
    const qb = G.ball.holder, d = dir(G.poss);
    if (!qb) return;
    if (G.t < G.rushDelay && G.hypeT[p.team] <= 0) { steerTo(p, qb.x, G.los + d * 1.7, 0.6); return; }
    p.rushing = true;
    let vx = qb.x - p.x, vy = qb.y - p.y; const L = hyp(vx, vy) || 1; vx /= L; vy /= L;
    const c = G.P[G.poss][1];
    if (c.down <= 0) {
      const cx = c.x - p.x, cy = c.y - p.y, cd = hyp(cx, cy);
      if (cd < 2.8 && cx * vx + cy * vy > 0) {
        const cross = vx * cy - vy * cx;
        const ox = vx, oy = vy;
        if (cross > 0) { vx = ox + oy * 1.3; vy = oy - ox * 1.3; } else { vx = ox - oy * 1.3; vy = oy + ox * 1.3; }
      }
    }
    steerDir(p, vx, vy, 1, true);
  }
  function cBlockHeld(c) {
    const o = G.poss, d = dir(o), qb = G.P[o][0];
    if (G.offPlay.screen && G.t > 0.4) { const r = G.P[o][G.offPlay.screen]; steerTo(c, r.x - (r.x - 15) * 0.15, G.los + d * 1.5, 0.85); return; }
    let best = null, bd = 1e9;
    for (const e of G.P[other(o)]) if (e.rushing && e.down <= 0) { const k = dist(e, qb); if (k < bd) { bd = k; best = e; } }
    if (!best) { steerTo(c, (qb.x + 15) / 2, G.los - d * 1.2, 0.5); return; }
    block(c, best, qb);
  }
  function block(b, t, c) {
    let nx = c.x - t.x, ny = c.y - t.y; const L = hyp(nx, ny) || 1; nx /= L; ny /= L;
    steerTo(b, t.x + nx * 0.8, t.y + ny * 0.8, 1, false);
    if (dist(b, t) < 1.35 && b.down <= 0) { t.eng = 0.12; b.eng = 0; }
  }
  function runRoute(p) {
    if (!p.route) { p.dvx = p.dvy = 0; return; }
    if (p.ri < p.route.length) {
      const w = p.route[p.ri];
      if (hyp(w.x - p.x, w.y - p.y) < 0.8) p.ri++;
    }
    if (p.ri < p.route.length) {
      const w = p.route[p.ri], dx = w.x - p.x, dy = w.y - p.y, L = hyp(dx, dy) || 1;
      p.ldx = dx / L; p.ldy = dy / L;
      steerTo(p, w.x, w.y, 0.95, false);
    } else if (p.end === 'go') steerDir(p, p.ldx, p.ldy, 0.95);
    else if (p.end === 'drift') steerDir(p, p.ldx, p.ldy, 0.5);
    else {
      let nd = null, k = 1e9;
      for (const e of G.P[other(p.team)]) { const q = dist(e, p); if (q < k) { k = q; nd = e; } }
      if (nd && k < 4) steerDir(p, Math.sign(p.x - nd.x) || 1, 0, 0.45); else p.dvx = p.dvy = 0;
    }
  }
  function manCover(p, r, dt, cushion) {
    const d = dir(G.poss);
    lagTarget(p, r.x + r.vx * 0.3, r.y + r.vy * 0.3 + d * cushion, reactOf(p), dt);
    steerTo(p, p.tx, p.ty, 1, true);
  }
  function safety(p, dt) {
    const o = G.poss, d = dir(o);
    let deep = 0; for (const r of G.P[o].slice(2)) deep = Math.max(deep, (r.y - G.los) * d);
    const bx = G.ball.holder ? G.ball.holder.x : W / 2;
    lagTarget(p, 15 + (bx - 15) * 0.4, G.los + d * Math.max(11, deep + 5), reactOf(p), dt);
    steerTo(p, p.tx, p.ty, 1, true);
  }
  function zoneDef(p, dt) {
    const a = G.zoneA[p.slot], d = dir(G.poss);
    let best = null, bd = 8;
    for (const r of G.P[G.poss].slice(2)) { const k = hyp(r.x - a.x, r.y - a.y); if (k < bd) { bd = k; best = r; } }
    let tx = a.x, ty = a.y;
    if (best) { tx = a.x + (best.x - a.x) * 0.8; ty = a.y + (best.y - a.y) * 0.8 + d * 0.8; }
    lagTarget(p, tx, ty, reactOf(p), dt);
    steerTo(p, p.tx, p.ty, 1, true);
  }
  function nearestOpp(p) {
    let best = null, bd = 1e9;
    for (const e of G.P[other(p.team)]) if (e.down <= 0) { const k = dist(e, p); if (k < bd) { bd = k; best = e; } }
    return [best, bd];
  }
  function sepOf(r, lead = 0.5) {
    const x = r.x + r.vx * lead, y = r.y + r.vy * lead; let m = 1e9;
    for (const e of G.P[other(r.team)]) if (e.down <= 0) m = Math.min(m, hyp(e.x - x, e.y - y));
    return m;
  }
  function cpuQB(p, dt) {
    const o = G.poss, d = dir(o), t = G.t;
    if (G.qbRun) return carrierAI(p, dt);
    const [thr, td] = nearestOpp(p);
    if (t < 0.7) steerTo(p, p.x, G.los - d * 5.5, 0.8);
    else if (thr && td < 4.5) {
      const back = (p.y - G.los) * d < -9 ? 0 : 0.3;
      steerDir(p, p.x - thr.x, (p.y - thr.y) * back, 0.9);
    } else p.dvx = p.dvy = 0;
    if (G.offPlay.keeper && t > 0.9) { G.qbRun = true; return; }
    G.qbEval -= dt; if (G.qbEval > 0 || t < 0.55) return; G.qbEval = 0.15;
    if (G.offPlay.screen && t < 1.6) { const r = G.P[o][G.offPlay.screen]; if (t > 0.6 && sepOf(r) > 1.5) cpuThrow(p, r, td); return; }
    let best = null, bs = -1e9, bsep = 0;
    for (const r of G.P[o].slice(2)) {
      if (r.down > 0 || dist(p, r) > 40) continue;
      const sep = sepOf(r), f = (r.y - G.los) * d;
      const sc = sep + clamp(f, 0, 20) * 0.06 - (f < -1 ? 1 : 0);
      if (sc > bs) { bs = sc; best = r; bsep = sep; }
    }
    const thresh = D.open - (t - 1) * 0.5;
    if (best && (bsep > thresh || (td < 2.2 && bsep > 1.0) || t > 4.8)) return cpuThrow(p, best, td);
    if (td < 2.2 && t > 2 && Math.random() < 0.3) G.qbRun = true;
  }
  function cpuThrow(p, r, td) { throwTo(p, r, D.err * (td < 2.5 ? 1.6 : 1)); }

  function carrierAI(p, dt) {
    const d = dir(p.team);
    let ax = 0, ay = d * 1.4, close = 99;
    for (const e of G.P[other(p.team)]) {
      if (e.down > 0) continue;
      const dx = p.x - e.x, dy = p.y - e.y, k = hyp(dx, dy) || 0.01;
      close = Math.min(close, k);
      if (k < 8 && (e.y - p.y) * d > -2.5) { const w = (8 - k) / 8; ax += (dx / k) * w * 2; ay += (dy / k) * w * 0.6; }
    }
    if (p.x < 3) ax += (3 - p.x) * 0.6;
    if (p.x > W - 3) ax -= (p.x - (W - 3)) * 0.6;
    steerDir(p, ax, ay, 1, close < 5);
    if (p.team === 1) {
      // one roll per tackler encounter, not every frame
      if (close < 1.9 && p.jukeCd <= 0 && p.spinCd <= 0 && p.moveRoll <= 0) {
        p.moveRoll = 0.9;
        if (Math.random() < D.juke) Math.random() < 0.6 ? doJuke(p, Math.random() < 0.5 ? 1 : -1) : doSpin(p);
      }
      p.moveRoll = Math.max(0, (p.moveRoll || 0) - dt);
      if (G.hype[1] >= 1000 && close < 7 && p.slot !== 0) activateHype(1);
    }
  }
  function aiAir(p, dt) {
    const b = G.ball, rem = b.T - b.t;
    if (p === b.target) { steerTo(p, b.tx, b.ty, 1, false); if (hyp(b.tx - p.x, b.ty - p.y) < 0.3) p.dvx = p.dvy = 0; return; }
    if (p.team === b.team) { if (p.slot < 2) p.dvx = p.dvy = 0; else runRoute(p); return; }
    const k = hyp(b.tx - p.x, b.ty - p.y), reach = (rem + 0.35) * maxSpd(p);
    if (k < reach * 1.1 || k < 6) { lagTarget(p, b.tx, b.ty, reactOf(p) * 0.7, dt); steerTo(p, p.tx, p.ty, 1, false); }
    else steerTo(p, b.target.x, b.target.y, 0.9, false);
  }
  function aiRun(p, dt) {
    const h = G.ball.holder;
    if (!h) return;
    if (p === h) return carrierAI(p, dt);
    if (p.team === h.team) {
      if (p.blockTgt) block(p, p.blockTgt, h);
      else steerTo(p, h.x + (p.x > h.x ? 2 : -2), h.y + dir(h.team) * 3, 0.9);
      return;
    }
    const k = dist(p, h), t = Math.min(1.1, (k / p.spd) * 0.8);
    steerTo(p, h.x + h.vx * t, h.y + h.vy * t, k < 8 ? 1.1 : 1, false);
  }
  function assignBlocks() {
    const h = G.ball.holder, mates = G.P[h.team].filter((p) => p !== h && p.down <= 0), defs = G.P[other(h.team)].filter((p) => p.down <= 0);
    mates.sort((a, b) => dist(a, h) - dist(b, h));
    const taken = new Set();
    for (const m of mates) {
      m.blockTgt = null; let best = null, bs = 1e9;
      for (const e of defs) {
        if (taken.has(e) || dist(e, h) > 14) continue;
        const s = dist(e, h) + dist(m, e) * 0.7;
        if (s < bs) { bs = s; best = e; }
      }
      if (best) { m.blockTgt = best; taken.add(best); }
    }
  }

  // ---------- actions ----------
  function leadPoint(qb, r) {
    let px = r.x, py = r.y;
    for (let i = 0; i < 3; i++) {
      const dd = hyp(px - qb.x, py - qb.y), T = dd / ballSpd(dd);
      px = r.x + r.vx * T; py = r.y + r.vy * T;
    }
    return [clamp(px, 0.8, W - 0.8), clamp(py, 0.5, LEN - 0.5)];
  }
  const ballSpd = (dd) => 17 + dd * 0.25;
  function throwTo(qb, r, err) {
    if (G.phase !== 'held' || G.ball.holder !== qb) return;
    let [tx, ty] = leadPoint(qb, r);
    if (err > 0) { const a = rnd(Math.PI * 2), m = rnd(err); tx = clamp(tx + Math.cos(a) * m, 0.8, W - 0.8); ty = clamp(ty + Math.sin(a) * m, 0.5, LEN - 0.5); }
    let dd = hyp(tx - qb.x, ty - qb.y);
    if (dd > 45) { tx = qb.x + ((tx - qb.x) * 45) / dd; ty = qb.y + ((ty - qb.y) * 45) / dd; dd = 45; }
    G.ball = { state: 'air', holder: null, sx: qb.x, sy: qb.y, tx, ty, t: 0, T: Math.max(0.25, dd / ballSpd(dd)), h: 0.8 + dd * 0.12, target: r, team: qb.team, x: qb.x, y: qb.y, z: 1 };
    G.phase = 'air'; G.passThrown = true;
    if (qb.team === 0) { G.stats.att++; G.ctrl = r; }
    sfx('throw');
  }
  function doJuke(p, side) {
    if (!p || p.jukeCd > 0 || p.down > 0 || p.spinT > 0 || p.diveT > 0) return;
    let fx = p.vx, fy = p.vy, sp = hyp(fx, fy);
    if (sp < 1) { fx = 0; fy = dir(p.team); sp = 1; }
    fx /= sp; fy /= sp;
    const px = -fy, py = fx;
    if (!side) {
      const dot = input.jx * px + input.jy * py;
      side = Math.abs(dot) > 0.2 ? Math.sign(dot) : -p.lastJuke;
    }
    p.lastJuke = side;
    const s = maxSpd(p) / 7;
    p.vx = (px * side * 10.5 + fx * 3.5) * s; p.vy = (py * side * 10.5 + fy * 3.5) * s;
    p.jukeT = 0.22; p.inv = 0.3; p.jukeCd = p.spinCd = 1.1;
    sfx('juke'); burst(p.x, p.y, 6, 'rgba(220,220,220,.8)');
    const [, k] = nearestOpp(p); if (k < 3) style(p.team, 20, null, p);
  }
  function doSpin(p) {
    if (!p || p.spinCd > 0 || p.down > 0 || p.jukeT > 0 || p.diveT > 0) return;
    p.spinT = 0.5; p.inv = 0.45; p.spinCd = p.jukeCd = 1.3;
    sfx('spin');
    const [, k] = nearestOpp(p); if (k < 3) style(p.team, 25, null, p);
  }
  function doDive(p) {
    if (!p || p.diveT > 0 || p.down > 0) return;
    let dx = input.jx, dy = input.jy;
    if (hyp(dx, dy) < 0.2) {
      const tgt = G.ball.holder || (G.ball.state === 'air' ? { x: G.ball.tx, y: G.ball.ty } : null);
      if (tgt) { dx = tgt.x - p.x; dy = tgt.y - p.y; } else { dx = Math.cos(p.face); dy = Math.sin(p.face); }
    }
    const L = hyp(dx, dy) || 1, s = p.spd * 1.75;
    p.vx = (dx / L) * s; p.vy = (dy / L) * s; p.diveT = 0.38; p.face = Math.atan2(dy, dx);
    sfx('dive');
  }
  function switchCtrl() {
    const team = G.P[0];
    if (G.phase === 'call' || G.phase === 'presnap') {
      const i = (team.indexOf(G.ctrl) + 1) % 5; G.ctrl = team[i]; G.defCtrlSlot = i; sfx('click'); return;
    }
    const b = G.ball.holder || (G.ball.state === 'air' ? { x: G.ball.tx, y: G.ball.ty } : G.ball);
    let best = null, bd = 1e9;
    for (const p of team) { if (p === G.ctrl) continue; const k = hyp(p.x - b.x, p.y - b.y); if (k < bd) { bd = k; best = p; } }
    if (best) { G.ctrl = best; sfx('click'); }
  }
  function nearestTo(team, q) {
    let best = null, bd = 1e9;
    for (const p of G.P[team]) { const k = dist(p, q); if (k < bd) { bd = k; best = p; } }
    return best;
  }
  function activateHype(t) {
    if (!G || G.hype[t] < 1000 || G.hypeT[t] > 0) return;
    if (!(LIVE[G.phase] || G.phase === 'presnap')) return;
    G.hype[t] = 0; G.hypeT[t] = 6;
    banner(t === 0 ? 'HYPE MODE!' : 'DOGS GOT HYPE', t === 0 ? 'Nobody can stop you' : 'Look out', t === 0 ? '#ffe066' : TEAMS[1].pop);
    sfx('hype'); cam.shake = 10; buzz(60);
  }
  function style(team, pts, label, at) {
    if (G.hypeT[team] <= 0) G.hype[team] = Math.min(1000, G.hype[team] + pts);
    if (team === 0) G.stats.style += pts;
    if (label && at) popup(at.x, at.y - 1.5, `${label} +${pts}`, TEAMS[team].pop);
  }

  // ---------- pass resolution & tackles ----------
  function resolvePass() {
    const b = G.ball, o = b.team, land = { x: b.tx, y: b.ty };
    let rec = b.target, dr = dist(rec, land);
    for (const p of G.P[o]) if (p.slot >= 2 && p.down <= 0 && dist(p, land) < dr) { rec = p; dr = dist(p, land); }
    let def = null, dd = 1e9;
    for (const p of G.P[other(o)]) {
      if (p.down > 0) continue;
      const k = dist(p, land) - (p.diveT > 0 ? 0.5 : 0);
      if (k < dd) { dd = k; def = p; }
    }
    const human = def && def === G.ctrl;
    let pick = def ? (def.team === 0 ? (human ? 0.55 : 0.28) : D.intc) : 0;
    if (G.hypeT[def ? def.team : 0] > 0) pick += 0.25;
    if (G.hypeT[o] > 0) pick = 0;
    if (def && dd < 1.15 && dd < dr + 0.4) {
      if (dd < dr) pick *= 1.6;
      if (Math.random() < pick) return intercept(def);
    }
    if (dr < 1.5) {
      let bu = def ? (def.team === 0 ? (human ? 0.45 : 0.3) : D.brkup) : 0;
      if (G.hypeT[o] > 0) bu = 0;
      if (def && dd < 1.4 && Math.random() < bu) {
        style(def.team, 80, 'SWATTED', def); sfx('hit');
        return incomplete('BROKEN UP');
      }
      return complete(rec, dd < 2.2);
    }
    incomplete('INCOMPLETE');
  }
  function complete(r, traffic) {
    G.ball = { state: 'held', holder: r, x: r.x, y: r.y, z: 0 };
    G.phase = 'run';
    if (r.team === 0) { G.ctrl = r; G.stats.comp++; } else G.ctrl = nearestTo(0, r);
    sfx('catch');
    if (traffic) style(r.team, 100, 'IN TRAFFIC', r);
  }
  function intercept(p) {
    G.ball = { state: 'held', holder: p, x: p.x, y: p.y, z: 0 };
    G.phase = 'run'; G.intercepted = true;
    G.ctrl = p.team === 0 ? p : nearestTo(0, p);
    if (p.team === 0) G.stats.ints++;
    style(p.team, 300, null, p);
    banner('PICKED OFF!', p.name + ' takes it', TEAMS[p.team].pop);
    sfx('crowd'); cam.shake = 8; buzz(80);
  }
  function incomplete(msg) {
    const b = G.ball;
    G.ball = { state: 'ground', holder: null, x: b.tx, y: b.ty, z: 0, vx: rnd(-3, 3), vy: rnd(-3, 3) };
    whistle('inc', msg);
  }
  function tackleAttempt(t, h) {
    t.tcd = 0.7;
    const human = t === G.ctrl;
    if (h.inv > 0) {
      t.down = 1.0; t.diveT = 0;
      const spin = h.spinT > 0;
      style(h.team, spin ? 160 : 120, spin ? 'SPUN HIM' : 'JUKED', h); sfx('juke');
      return;
    }
    if (G.hypeT[h.team] > 0 && G.hypeT[t.team] <= 0) {
      t.down = 1.1; t.diveT = 0; style(h.team, 40, 'BOUNCED', h); cam.shake = 6; sfx('hit'); burst(t.x, t.y, 10, '#ffcc33');
      return;
    }
    let brk;
    if (G.hypeT[t.team] > 0) brk = 0;
    else if (h.team === 0) brk = D.brk;
    else brk = human ? (t.diveT > 0 ? 0.03 : 0.12) : D.cbrk;
    if (G.phase === 'held') brk *= 0.5;
    if (Math.random() < brk) {
      t.down = 0.9; t.diveT = 0; h.vx *= 0.4; h.vy *= 0.4; h.slow = 0.3;
      style(h.team, 150, 'BROKE IT', h); cam.shake = 5; sfx('hit'); burst(h.x, h.y, 8, 'rgba(230,230,230,.8)');
      return;
    }
    const sp = hyp(t.vx, t.vy);
    cam.shake = 10; sfx('tackle'); buzz(40); burst(h.x, h.y, 14, 'rgba(220,210,190,.9)');
    t.down = 0.7; h.down = 1.6; t.diveT = 0;
    if (G.phase === 'held' && h.slot === 0 && (h.y - G.los) * dir(h.team) < 0) {
      G.sacked = true; style(t.team, 200, 'SACK', h); if (t.team === 0) G.stats.sacks++;
    } else if (sp > 7 || human) style(t.team, 90, 'BIG HIT', h);
    whistle('tackle');
  }

  function whistle(kind, msg) {
    if (!LIVE[G.phase]) return;
    const h = G.ball.holder, snapTeam = G.snapPoss;
    G.phase = 'dead'; G.deadT = 2.0;
    sfx('whistle');
    let title = '', sub = '', color = '#fff', newSeries = false, nextPoss = G.poss, nextLos = G.los;
    if (kind === 'td') {
      const t = h.team;
      G.score[t] += 7; title = 'TOUCHDOWN!'; sub = G.intercepted ? 'Pick six!' : `${h.name} takes it to the house`; color = TEAMS[t].pop;
      style(t, 250, null, h); if (t === 0) G.stats.tds++;
      trackYards(h, G.intercepted ? null : (h.y - G.los) * dir(t));
      G.slowmo = 0.9; sfx('td'); G.crowd = 3; buzz(150); h.spinT = 1.6;
      nextPoss = other(t); nextLos = startLos(nextPoss); newSeries = true; G.deadT = 2.8;
    } else if (kind === 'inc') {
      title = msg || 'INCOMPLETE'; color = '#ddd'; G.down++;
    } else {
      const y = h.y, t = h.team, ownEZ = t === 0 ? y > GB : y < GT;
      if (ownEZ) {
        if (t !== snapTeam) { title = 'TOUCHBACK'; nextPoss = t; nextLos = startLos(t); newSeries = true; }
        else { title = 'SAFETY!'; sub = `+2 ${TEAMS[other(t)].name}`; color = TEAMS[other(t)].pop; G.score[other(t)] += 2; nextPoss = other(t); nextLos = startLos(nextPoss); newSeries = true; }
      } else if (t !== snapTeam) {
        title = 'TURNOVER'; sub = `${TEAMS[t].name} ball`; color = TEAMS[t].pop; nextPoss = t; nextLos = y; newSeries = true;
      } else {
        const gain = (y - G.los) * dir(t);
        trackYards(h, gain);
        nextLos = y;
        const yds = Math.round(gain);
        if ((y - G.fd) * dir(t) >= -0.05) { title = 'FIRST DOWN!'; color = '#ffe066'; newSeries = true; sub = yds > 0 ? `+${yds} yards` : ''; }
        else {
          G.down++;
          title = G.sacked ? 'SACKED!' : yds > 0 ? `+${yds} YARDS` : yds < 0 ? `${yds} YARDS` : 'NO GAIN';
          if (kind === 'out') sub = 'Out of bounds';
          color = yds > 0 ? '#fff' : '#ff8a80';
        }
        if (gain >= 15) style(t, Math.round(gain * 5), null, h);
      }
    }
    if (!newSeries && G.down > 4) { title = 'TURNOVER ON DOWNS'; sub = `${TEAMS[other(G.poss)].name} ball`; color = '#ff8a80'; nextPoss = other(G.poss); newSeries = true; }
    G.poss = nextPoss; G.los = clamp(nextLos, GT + 1, GB - 1);
    if (newSeries) { G.down = 1; setFD(); }
    G.sacked = false;
    if (G.score[0] >= S.target || G.score[1] >= S.target) G.over = true;
    banner(title, sub, color);
  }
  function trackYards(h, gain) {
    if (h.team !== 0 || G.snapPoss !== 0 || gain === null) return;
    if (G.passThrown) G.stats.pass += Math.round(gain); else G.stats.rush += Math.round(gain);
  }
  function afterDead() {
    if (G.over) return gameOver();
    toPlayCall();
  }

  // ---------- main update ----------
  function stickActive() { return hyp(input.jx, input.jy) > 0.12; }
  function update(dt) {
    if (G.slowmo > 0) { G.slowmo -= dt; dt *= 0.35; }
    G.t += dt;
    for (const t of [0, 1]) if (G.hypeT[t] > 0) G.hypeT[t] = Math.max(0, G.hypeT[t] - dt);
    G.crowd = Math.max(0, G.crowd - dt);
    const ph = G.phase;
    if (ph === 'presnap' && G.poss === 1 && G.t > 1.4) snap();
    if (ph === 'dead') { G.deadT -= dt; if (G.deadT <= 0) { afterDead(); return; } }

    const live = !!LIVE[G.phase];
    for (const p of allP()) {
      p.down = Math.max(0, p.down - dt); p.inv = Math.max(0, p.inv - dt); p.jukeCd = Math.max(0, p.jukeCd - dt);
      p.spinCd = Math.max(0, p.spinCd - dt); p.spinT = Math.max(0, p.spinT - dt); p.tcd = Math.max(0, p.tcd - dt);
      p.jukeT = Math.max(0, p.jukeT - dt); p.slow = Math.max(0, p.slow - dt);
      if (p.eng > 0) { p.eng -= dt; p.engT += dt; }
      if (p.diveT > 0) { p.diveT -= dt; if (p.diveT <= 0) { p.diveT = 0; if (live) p.down = 0.5; } }
      if (!live) { p.dvx = p.dvy = 0; }
    }
    if (live) aiAll(dt);

    // human control
    const c = G.ctrl, mag = Math.min(1, hyp(input.jx, input.jy));
    const wantTurbo = input.turbo && G.turbo > 0.03 && mag > 0.1;
    if (live && c && c.down <= 0 && c.diveT <= 0 && c.jukeT <= 0 && (c === G.ball.holder || mag > 0.12)) {
      if (mag > 0.12) steerDir(c, input.jx, input.jy, mag, wantTurbo); else c.dvx = c.dvy = 0;
    }
    if (live && wantTurbo) G.turbo = Math.max(0, G.turbo - dt / 2.6); else G.turbo = Math.min(1, G.turbo + dt * 0.22);

    // integrate
    const ps = allP();
    for (const p of ps) {
      if (p.down > 0) { p.vx *= 0.85; p.vy *= 0.85; }
      else if (p.diveT <= 0 && p.jukeT <= 0) { const k = Math.min(1, dt * 9); p.vx += (p.dvx - p.vx) * k; p.vy += (p.dvy - p.vy) * k; }
      p.x = clamp(p.x + p.vx * dt, -1.4, W + 1.4); p.y = clamp(p.y + p.vy * dt, -1, LEN + 1);
      const sp = hyp(p.vx, p.vy);
      if (sp > 0.6 && p.down <= 0) { const a = Math.atan2(p.vy, p.vx); let da = a - p.face; da = Math.atan2(Math.sin(da), Math.cos(da)); p.face += da * Math.min(1, dt * 12); }
      p.anim += sp * dt * 2.3;
      if (G.hypeT[p.team] > 0 && sp > 3 && Math.random() < 0.6) parts.push({ x: p.x + rnd(-0.3, 0.3), y: p.y + rnd(-0.3, 0.3), vx: -p.vx * 0.2, vy: -p.vy * 0.2, life: 0.4, max: 0.4, c: Math.random() < 0.5 ? '#ffcc00' : '#ff5a00', s: rnd(0.15, 0.35) });
    }
    // separation
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j]; if (a.down > 0 || b.down > 0) continue;
      // tacklers must be able to reach the ball carrier
      if ((a === G.ball.holder || b === G.ball.holder) && a.team !== b.team) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy);
      if (d > 0.001 && d < 1.15) { const o = (1.15 - d) / 2, nx = dx / d, ny = dy / d; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; }
    }

    // ball
    const b = G.ball;
    if (b.state === 'held' && b.holder) { b.x = b.holder.x; b.y = b.holder.y; b.z = 0.6; }
    else if (b.state === 'held' && !b.holder) { const ce = G.P[G.poss][1]; b.x = ce.x; b.y = ce.y + dir(G.poss) * -0.3; b.z = 0.2; }
    else if (b.state === 'air') {
      b.t += dt; const s = Math.min(1, b.t / b.T);
      b.x = b.sx + (b.tx - b.sx) * s; b.y = b.sy + (b.ty - b.sy) * s; b.z = 0.8 + 4 * b.h * s * (1 - s);
      if (s >= 1 && G.phase === 'air') resolvePass();
    } else if (b.state === 'ground') {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.96; b.vy *= 0.96; b.z = Math.abs(Math.sin(G.t * 8)) * 0.3 * Math.max(0, 1 - G.t * 0.2);
    }

    // rules
    if (LIVE[G.phase] && b.holder) {
      const h = b.holder;
      if (G.phase === 'held' && (h.y - G.los) * dir(h.team) > 0.3) G.phase = 'run';
      if ((h.team === 0 && h.y < GT) || (h.team === 1 && h.y > GB)) whistle('td');
      else if (h.x < 0 || h.x > W || h.y < 0 || h.y > LEN) whistle('out');
      else if (h.down <= 0) {
        for (const t of G.P[other(h.team)]) {
          if (t.down > 0 || t.tcd > 0) continue;
          if (dist(t, h) < (t.diveT > 0 ? 1.4 : 1.05)) { tackleAttempt(t, h); if (!LIVE[G.phase]) break; }
        }
      }
    }
  }

  function updateFx(dt) {
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    parts = parts.filter((p) => p.life > 0);
    for (const p of pops) { p.y -= dt * 1.6; p.life -= dt; }
    pops = pops.filter((p) => p.life > 0);
  }
  function burst(x, y, n, c) {
    for (let i = 0; i < n; i++) { const a = rnd(7), s = rnd(1, 5); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.3, 0.6), max: 0.6, c, s: rnd(0.1, 0.3) }); }
  }
  function popup(x, y, text, c) {
    for (const q of pops) if (Math.abs(q.x - x) < 6 && Math.abs(q.y - y) < 1.3) y = q.y - 1.4; // stack, don't overlap
    pops.push({ x, y, text, c, life: 1.3 });
  }

  // ---------- camera ----------
  function ballPos() { return G.ball; }
  function updCam(dt, time) {
    let tx = W / 2, ty = MID, vw = 30;
    if (!G) { ty = MID + Math.sin(time / 5) * 22; vw = 26; }
    else {
      const ph = G.phase, d = dir(G.poss);
      if (ph === 'call' || ph === 'presnap' || ph === 'held') { ty = G.los + d * 7; vw = 28.5; }
      else {
        const bp = ballPos(), bt = G.ball.holder ? G.ball.holder.team : G.ball.team !== undefined ? G.ball.team : G.poss;
        tx = bp.x; ty = bp.y + (ph === 'dead' ? 0 : dir(bt) * 4); vw = 21;
        if (ph === 'air') { tx = (G.ball.tx + bp.x) / 2; ty = (G.ball.ty + bp.y) / 2; vw = 25; }
      }
    }
    cam.vw += (vw - cam.vw) * Math.min(1, dt * 2.5);
    cam.sc = Math.min(cw / cam.vw, ch / (cam.vw * 1.45));
    const vwE = cw / cam.sc, vh = ch / cam.sc;
    const minX = -3.5 + vwE / 2, maxX = W + 3.5 - vwE / 2;
    tx = minX > maxX ? W / 2 : clamp(tx, minX, maxX);
    const minY = -3 + vh / 2, maxY = LEN + 3 - vh / 2;
    ty = minY > maxY ? LEN / 2 : clamp(ty, minY, maxY);
    const k = Math.min(1, dt * 4.5);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    cam.ox = (Math.random() - 0.5) * cam.shake; cam.oy = (Math.random() - 0.5) * cam.shake;
    cam.shake *= Math.pow(0.002, dt);
    if (cam.shake < 0.3) cam.shake = 0;
  }
  const w2s = (x, y) => [(x - cam.x) * cam.sc + cw / 2 + cam.ox, (y - cam.y) * cam.sc + ch / 2 + cam.oy];
  const s2w = (sx, sy) => [(sx - cw / 2 - cam.ox) / cam.sc + cam.x, (sy - ch / 2 - cam.oy) / cam.sc + cam.y];

  // ---------- rendering ----------
  function render(time) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const v = VENUES[S.venue];
    ctx.fillStyle = v.out; ctx.fillRect(0, 0, cw, ch);
    if (!fieldArt) buildField();
    const fa = fieldArt, sc = cam.sc;
    const [fx, fy] = w2s(fa.X0, fa.Y0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fa.c, fx, fy, fa.WW * sc, fa.HH * sc);
    // crowd
    const hype = G ? G.crowd : 0;
    for (const c of crowd) {
      const bob = Math.max(0, Math.sin(time * (hype > 0 ? 14 : 2) + c.ph)) * (hype > 0 ? 0.35 : 0.06);
      const [sx, sy] = w2s(c.x, c.y - bob);
      if (sy < -20 || sy > ch + 20) continue;
      ctx.fillStyle = c.c; ctx.beginPath(); ctx.ellipse(sx, sy, 0.48 * sc, 0.36 * sc, 0, 0, 7); ctx.fill();
      ctx.fillStyle = c.s; ctx.beginPath(); ctx.arc(sx, sy, 0.24 * sc, 0, 7); ctx.fill();
      if (hype > 0 && Math.sin(c.ph * 3) > 0) { ctx.strokeStyle = c.s; ctx.lineWidth = 0.12 * sc; ctx.beginPath(); ctx.moveTo(sx - 0.35 * sc, sy); ctx.lineTo(sx - 0.45 * sc, sy - 0.7 * sc); ctx.moveTo(sx + 0.35 * sc, sy); ctx.lineTo(sx + 0.45 * sc, sy - 0.7 * sc); ctx.stroke(); }
    }
    if (!G) return;
    // line of scrimmage & first down marker
    if (G.phase !== 'dead' || true) {
      const showLines = G.phase === 'call' || G.phase === 'presnap' || LIVE[G.phase];
      if (showLines) {
        const [ax, ay] = w2s(0, G.los), [bx] = w2s(W, G.los);
        ctx.fillStyle = 'rgba(70,150,255,.75)'; ctx.fillRect(ax, ay - 0.1 * sc, bx - ax, 0.2 * sc);
        if (!G.goal) { const [, fy2] = w2s(0, G.fd); ctx.fillStyle = 'rgba(255,224,102,.85)'; ctx.fillRect(ax, fy2 - 0.1 * sc, bx - ax, 0.2 * sc); }
      }
    }
    // routes preview
    const humanQB = G.poss === 0 && (G.phase === 'presnap' || G.phase === 'held');
    if (humanQB) {
      ctx.setLineDash([0.4 * sc, 0.4 * sc]); ctx.lineWidth = Math.max(1.5, 0.13 * sc);
      for (const p of G.P[0].slice(2)) {
        if (!p.route || p.ri >= p.route.length) continue;
        ctx.strokeStyle = PASSCOL[p.slot] + 'aa'; ctx.beginPath(); ctx.moveTo(...w2s(p.x, p.y));
        for (let i = p.ri; i < p.route.length; i++) ctx.lineTo(...w2s(p.route[i].x, clamp(p.route[i].y, -1, LEN + 1)));
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    // landing marker
    if (G.ball.state === 'air') {
      const [lx, ly] = w2s(G.ball.tx, G.ball.ty), pulse = 0.6 + Math.sin(time * 12) * 0.15;
      ctx.strokeStyle = G.ball.team === 0 ? 'rgba(255,224,102,.9)' : 'rgba(124,248,255,.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(lx, ly, pulse * sc, pulse * 0.6 * sc, 0, 0, 7); ctx.stroke();
    }
    // control ring
    if (G.ctrl && G.phase !== 'dead') {
      const [rx, ry] = w2s(G.ctrl.x, G.ctrl.y), r = (0.95 + Math.sin(time * 8) * 0.06) * sc * SPR;
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = Math.max(2, 0.12 * sc);
      ctx.beginPath(); ctx.ellipse(rx, ry + 0.1 * sc, r, r * 0.75, 0, 0, 7); ctx.stroke();
    }
    // players
    const ps = allP().slice().sort((a, b) => a.y - b.y);
    for (const p of ps) drawShadow(p);
    for (const p of ps) drawPlayer(p, time);
    drawBall(time);
    // particles
    for (const p of parts) { const [sx, sy] = w2s(p.x, p.y); ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(sx, sy, p.s * sc, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    // receiver bubbles
    if (humanQB) for (const p of G.P[0].slice(2)) drawBubble(p);
    // popups
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of pops) {
      const [sx, sy] = w2s(p.x, p.y); ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.font = `italic 900 ${Math.round(clamp(sc * 1.05, 13, 22))}px Arial Black, Arial`;
      ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(p.text, sx, sy); ctx.fillStyle = p.c; ctx.fillText(p.text, sx, sy);
    }
    ctx.globalAlpha = 1;
    // hype vignette
    for (const t of [0, 1]) if (G.hypeT[t] > 0) {
      const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, t === 0 ? 'rgba(255,120,0,.35)' : 'rgba(0,220,200,.3)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
    }
  }
  function bubblePos(p) {
    let [sx, sy] = w2s(p.x, p.y - 1.7);
    const top = 100, cl = { x: clamp(sx, 22, cw - 22), y: clamp(sy, top, ch - 22) };
    return [cl.x, cl.y, cl.x !== sx || cl.y !== sy];
  }
  function drawBubble(p) {
    const [bx, by, off] = bubblePos(p), r = clamp(cam.sc * 0.7, 12, 17);
    const sep = sepOf(p, 0.4), ring = sep > 3 ? '#00e676' : sep > 1.8 ? '#ffd600' : '#ff1744';
    ctx.fillStyle = PASSCOL[p.slot]; ctx.strokeStyle = ring; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(r * 1.1)}px Arial Black, Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(['', '', 'A', 'B', 'C'][p.slot], bx, by + 1);
    if (off) {
      const [px, py] = w2s(p.x, p.y), a = Math.atan2(py - by, px - bx);
      ctx.fillStyle = ring; ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * (r + 9), by + Math.sin(a) * (r + 9));
      ctx.lineTo(bx + Math.cos(a + 0.5) * (r + 2), by + Math.sin(a + 0.5) * (r + 2));
      ctx.lineTo(bx + Math.cos(a - 0.5) * (r + 2), by + Math.sin(a - 0.5) * (r + 2)); ctx.fill();
    }
  }
  function drawShadow(p) {
    const [sx, sy] = w2s(p.x, p.y), sc = cam.sc * SPR;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(sx + 0.18 * sc, sy + 0.3 * sc, 0.8 * sc, 0.55 * sc, 0, 0, 7); ctx.fill();
  }
  function drawPlayer(p, time) {
    const [sx, sy] = w2s(p.x, p.y), sc = cam.sc * SPR, tm = TEAMS[p.team];
    if (sx < -60 || sx > cw + 60 || sy < -60 || sy > ch + 60) return;
    ctx.save(); ctx.translate(sx, sy);
    const lying = p.down > 0 && p.down < 1.7;
    let a = p.face;
    if (p.spinT > 0) a += (0.5 - p.spinT) * Math.PI * 4;
    if (p.diveT > 0 || lying) {
      ctx.rotate(a); ctx.scale(sc, sc);
      ctx.fillStyle = tm.color; ctx.strokeStyle = tm.dark; ctx.lineWidth = 0.08;
      ctx.beginPath(); ctx.ellipse(0, 0, 0.85, 0.5, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#222'; ctx.fillRect(-1.05, -0.32, 0.4, 0.22); ctx.fillRect(-1.05, 0.1, 0.4, 0.22);
      ctx.fillStyle = tm.helmet; ctx.beginPath(); ctx.arc(0.8, 0, 0.32, 0, 7); ctx.fill();
      ctx.restore(); return;
    }
    ctx.rotate(a); ctx.scale(sc, sc);
    const moving = hyp(p.vx, p.vy) > 0.6, step = moving ? Math.sin(p.anim * 2.2) * 0.38 : 0;
    // legs
    ctx.fillStyle = '#1d1d22';
    ctx.beginPath(); ctx.ellipse(step, -0.27, 0.25, 0.14, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-step, 0.27, 0.25, 0.14, 0, 0, 7); ctx.fill();
    // arms
    ctx.fillStyle = tm.color;
    ctx.beginPath(); ctx.ellipse(-step * 0.6 + 0.05, -0.68, 0.24, 0.15, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(step * 0.6 + 0.05, 0.68, 0.24, 0.15, 0, 0, 7); ctx.fill();
    // shoulders
    ctx.strokeStyle = tm.dark; ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.42, 0.7, 0, 0, 7); ctx.fill(); ctx.stroke();
    // ball tucked
    if (G.ball.holder === p) { ctx.fillStyle = '#7a4318'; ctx.beginPath(); ctx.ellipse(0.25, 0.55, 0.28, 0.17, 0.3, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.moveTo(0.15, 0.53); ctx.lineTo(0.35, 0.58); ctx.stroke(); }
    // helmet
    ctx.fillStyle = tm.helmet; ctx.beginPath(); ctx.arc(0.06, 0, 0.34, 0, 7); ctx.fill();
    ctx.fillStyle = tm.color; ctx.fillRect(-0.28, -0.06, 0.62, 0.12);
    ctx.strokeStyle = '#999'; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.arc(0.06, 0, 0.36, -0.9, 0.9); ctx.stroke();
    ctx.restore();
  }
  function drawBall(time) {
    const b = G.ball;
    if (b.state === 'held' && b.holder) return;
    const sc = cam.sc, [gx, gy] = w2s(b.x, b.y), [bx, by] = w2s(b.x, b.y - b.z * 0.7);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(gx, gy, 0.3 * sc * SPR, 0.18 * sc * SPR, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(bx, by);
    const a = b.state === 'air' ? Math.atan2(b.ty - b.sy, b.tx - b.sx) : time * 3;
    ctx.rotate(a); ctx.scale(sc * SPR, sc * SPR);
    const big = b.state === 'air' ? 1 + b.z * 0.05 : 1;
    ctx.fillStyle = '#8a4b1c'; ctx.strokeStyle = '#3d1f08'; ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.36 * big, 0.22 * big, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(-0.12, 0); ctx.lineTo(0.12, 0);
    for (let i = -1; i <= 1; i++) { ctx.moveTo(i * 0.08, -0.05); ctx.lineTo(i * 0.08, 0.05); }
    ctx.stroke(); ctx.restore();
  }

  // ---------- HUD ----------
  const hud = { mode: '', last: 0 };
  const BTNSETS = {
    qb: [['A', 'pass pa'], ['B', 'pass pb'], ['C', 'pass pc'], ['HYPE', 'hype']],
    run: [['JUKE', 'juke'], ['TURBO', 'turbo'], ['SPIN', 'spin'], ['HYPE', 'hype']],
    def: [['DIVE', 'dive'], ['TURBO', 'turbo'], ['SWITCH', 'switch'], ['HYPE', 'hype']],
  };
  function btnMode() {
    const c = G.ctrl, h = G.ball.holder, ph = G.phase;
    if (G.poss === 0 && (ph === 'presnap' || ph === 'call')) return 'qb';
    if (ph === 'held' && h && h === c && h.team === 0) return 'qb';
    if (ph === 'dead') return G.poss === 0 ? 'qb' : 'def';
    if (c && (h === c || (ph === 'air' && G.ball.team === 0))) return 'run';
    return 'def';
  }
  function buildButtons(mode) {
    const box = $('buttons'); box.innerHTML = '';
    BTNSETS[mode].forEach(([name, cls], i) => {
      const b = document.createElement('div'); b.className = `btn b${i} ${cls}`; b.dataset.name = name;
      if (cls.startsWith('pass')) { const slot = PASS[name]; b.innerHTML = `${name}<small>${ROSTER[0][slot].n}</small>`; }
      else b.textContent = name;
      const up = () => { b.classList.remove('down'); if (name === 'TURBO') input.turbo = false; };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); audioInit(); b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch (er) {} act(name); });
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
      box.appendChild(b);
    });
  }
  function act(name) {
    if (!G || G.paused) return;
    const c = G.ctrl;
    if (PASS[name]) {
      if (G.phase === 'held' && c && G.ball.holder === c && c.team === 0) throwTo(c, G.P[0][PASS[name]], 0);
      return;
    }
    if (name === 'TURBO') { input.turbo = true; return; }
    if (name === 'HYPE') return activateHype(0);
    if (name === 'SWITCH') return switchCtrl();
    if (!LIVE[G.phase]) return;
    if (name === 'JUKE') doJuke(c, 0);
    else if (name === 'SPIN') doSpin(c);
    else if (name === 'DIVE') { if (c && c !== G.ball.holder) doDive(c); }
  }
  function hudUpdate() {
    if (!G) return;
    const mode = btnMode();
    if (mode !== hud.mode) { hud.mode = mode; buildButtons(mode); }
    $('s0').textContent = G.score[0]; $('s1').textContent = G.score[1];
    document.querySelector('#scorebar .t0').classList.toggle('poss', G.poss === 0);
    document.querySelector('#scorebar .t1').classList.toggle('poss', G.poss === 1);
    $('downtxt').textContent = downText(); $('spot').textContent = spotText();
    for (const t of [0, 1]) {
      const f = $('h' + t), m = f.parentElement, act2 = G.hypeT[t] > 0;
      f.style.width = (act2 ? (G.hypeT[t] / 6) * 100 : G.hype[t] / 10) + '%';
      m.classList.toggle('active', act2); m.classList.toggle('full', !act2 && G.hype[t] >= 1000);
    }
    const hb = document.querySelector('.btn.hype'); if (hb) hb.classList.toggle('ready', G.hype[0] >= 1000 && G.hypeT[0] <= 0);
    document.querySelectorAll('.btn.pass').forEach((b) => b.classList.toggle('off', G.phase !== 'held'));
    $('turbofill').style.width = G.turbo * 100 + '%';
    $('hikebtn').hidden = !(G.phase === 'presnap' && G.poss === 0);
    let hint = '';
    if (G.phase === 'presnap') hint = G.poss === 0 ? 'Press HIKE. Tap a receiver or A / B / C to throw.' : 'Tap a defender to control him. Get set...';
    else if (G.phase === 'held' && G.poss === 0 && G.plays <= 3) hint = 'Green ring = open. Tap to throw, or run it yourself.';
    else if (G.phase === 'run' && G.ball.holder === G.ctrl && G.plays <= 4) hint = 'JUKE or SPIN right as a tackler gets close.';
    else if (LIVE[G.phase] && G.ctrl !== G.ball.holder && !(G.ball.holder && G.ball.holder.team === 0) && G.ball.team !== 0 && G.plays <= 6) hint = 'Run into the carrier or DIVE at him. SWITCH = player nearest the ball.';
    $('hint').textContent = hint;
  }
  let bannerTimer = 0;
  function banner(t, sub, color) {
    const b = $('banner');
    b.innerHTML = ''; const m = document.createElement('div'); m.textContent = t; m.style.color = color || '#fff'; b.appendChild(m);
    if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.remove('show'), 1700);
  }

  // ---------- input ----------
  const stick = $('stick'), base = $('stickbase'), knob = $('knob');
  let stickId = null, sc0 = { x: 0, y: 0 };
  function resetStick() {
    const r = stick.getBoundingClientRect();
    base.style.left = '18px'; base.style.top = Math.max(0, r.height - 128 - 26) + 'px';
    knob.style.transform = ''; input.jx = 0; input.jy = 0; stickId = null;
  }
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault(); audioInit();
    if (stickId !== null) return;
    stickId = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch (er) {}
    const r = stick.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 64, r.width - 40), y = clamp(e.clientY - r.top, 40, r.height - 40);
    base.style.left = x - 64 + 'px'; base.style.top = y - 64 + 'px';
    sc0 = { x: r.left + x, y: r.top + y };
    moveStick(e);
  });
  function moveStick(e) {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - sc0.x, dy = e.clientY - sc0.y; const L = hyp(dx, dy), R = 50;
    if (L > R) { dx = (dx / L) * R; dy = (dy / L) * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.jx = dx / R; input.jy = dy / R;
  }
  stick.addEventListener('pointermove', moveStick);
  const endStick = (e) => { if (e.pointerId === stickId) resetStick(); };
  stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);

  cv.addEventListener('pointerdown', (e) => {
    audioInit();
    if (!G || G.paused) return;
    const tx = e.clientX, ty = e.clientY;
    if (G.poss === 0 && G.phase === 'held' && G.ball.holder === G.ctrl) {
      let best = null, bd = 56;
      for (const p of G.P[0].slice(2)) {
        const [bx, by] = bubblePos(p), [px, py] = w2s(p.x, p.y);
        const k = Math.min(hyp(bx - tx, by - ty), hyp(px - tx, py - ty));
        if (k < bd) { bd = k; best = p; }
      }
      if (best) throwTo(G.ctrl, best, 0);
      return;
    }
    if (G.ball.holder && G.ball.holder.team === 0) return;
    if (G.poss === 1 || (G.ball.holder && G.ball.holder.team === 1)) {
      const [wx, wy] = s2w(tx, ty);
      let best = null, bd = 2.6;
      for (const p of G.P[0]) { const k = hyp(p.x - wx, p.y - wy); if (k < bd) { bd = k; best = p; } }
      if (best) { G.ctrl = best; if (G.phase === 'presnap' || G.phase === 'call') G.defCtrlSlot = best.slot; sfx('click'); }
    }
  });
  $('hikebtn').addEventListener('click', () => { audioInit(); if (G && G.phase === 'presnap' && G.poss === 0) snap(); });

  const KEYMOVE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] };
  function keyStick() {
    if (stickId !== null) return;
    let x = 0, y = 0; for (const k in KEYMOVE) if (input.keys[k]) { x += KEYMOVE[k][0]; y += KEYMOVE[k][1]; }
    const L = hyp(x, y) || 1; input.jx = x / L; input.jy = y / L;
  }
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    audioInit();
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYMOVE[k]) { input.keys[k] = true; keyStick(); e.preventDefault(); return; }
    if (!G) return;
    if (k === 'Shift') input.turbo = true;
    else if (k === 'Enter' && G.phase === 'presnap' && G.poss === 0) snap();
    else if (k === 'Escape' || k === 'p') togglePause();
    else if (k === '1' || k === '2' || k === '3') act(['A', 'B', 'C'][+k - 1]);
    else if (k === ' ' || k === 'j') { e.preventDefault(); const m = btnMode(); act(m === 'def' ? 'DIVE' : m === 'run' ? 'JUKE' : 'A'); }
    else if (k === 'k') act(btnMode() === 'def' ? 'SWITCH' : 'SPIN');
    else if (k === 'h') act('HYPE');
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYMOVE[k]) { input.keys[k] = false; keyStick(); }
    if (k === 'Shift') input.turbo = false;
  });

  // ---------- screens ----------
  const OVERLAYS = ['title', 'how', 'playcall', 'pause', 'over'];
  function showOnly(id) {
    for (const o of OVERLAYS) $(o).hidden = o !== id;
    $('hud').hidden = !(id === 'hud' || id === 'pause' || id === 'playcall');
  }
  function chips(boxId, items, cur, onPick) {
    const box = $(boxId); box.innerHTML = '';
    items.forEach(([val, label]) => {
      const b = document.createElement('button'); b.className = 'chip' + (val === cur ? ' on' : ''); b.textContent = label;
      b.addEventListener('click', () => { audioInit(); sfx('click'); onPick(val); });
      box.appendChild(b);
    });
  }
  function title() {
    G = null; hud.mode = '';
    showOnly('title');
    chips('venues', VENUES.map((v, i) => [i, v.name]), S.venue, (v) => { S.venue = v; save(); fieldArt = null; title(); });
    chips('diffs', Object.keys(DIFFS).map((k) => [k, DIFFS[k].label]), S.diff, (v) => { S.diff = v; save(); title(); });
    chips('targets', TARGETS.map((t) => [t, String(t)]), S.target, (v) => { S.target = v; save(); title(); });
    $('record').textContent = S.w + S.l ? `Record: ${S.w} W – ${S.l} L` : '';
    soundLabels();
  }
  function soundLabels() { $('soundbtn').textContent = $('psoundbtn').textContent = `Sound: ${S.sound ? 'on' : 'off'}`; }
  function togglePause() {
    if (!G || G.over && G.phase === 'dead') return;
    if (!$('over').hidden) return;
    G.paused = !G.paused;
    $('pause').hidden = !G.paused;
    resetStick(); input.turbo = false;
  }
  function gameOver() {
    const win = G.score[0] > G.score[1];
    if (win) S.w++; else S.l++;
    save();
    G.phase = 'over';
    showOnly('over');
    const h = $('overtitle'); h.textContent = win ? 'Street legend!' : 'Dogs win this one'; h.className = win ? 'win' : 'lose';
    $('finalscore').innerHTML = `<span style="color:var(--c0)">${G.score[0]}</span> – <span style="color:var(--c1)">${G.score[1]}</span>`;
    const s = G.stats;
    $('stats').innerHTML = `Passing: ${s.comp}/${s.att}, ${s.pass} yds<br>Rushing: ${s.rush} yds<br>Touchdowns: ${s.tds} · Picks: ${s.ints} · Sacks: ${s.sacks}<br>Style points: ${s.style}`;
    if (win) sfx('td'); else sfx('bad');
  }
  $('playbtn').addEventListener('click', () => { audioInit(); sfx('click'); newGame(); });
  $('howbtn').addEventListener('click', () => { sfx('click'); showOnly('how'); });
  $('howclose').addEventListener('click', () => { sfx('click'); title(); });
  $('soundbtn').addEventListener('click', () => { S.sound = !S.sound; save(); audioInit(); soundLabels(); sfx('click'); });
  $('psoundbtn').addEventListener('click', () => { S.sound = !S.sound; save(); audioInit(); soundLabels(); sfx('click'); });
  $('pausebtn').addEventListener('click', () => { sfx('click'); togglePause(); });
  $('resumebtn').addEventListener('click', () => { sfx('click'); togglePause(); });
  $('quitbtn').addEventListener('click', () => { sfx('click'); title(); });
  $('againbtn').addEventListener('click', () => { sfx('click'); newGame(); });
  $('totitle').addEventListener('click', () => { sfx('click'); title(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G && !G.paused && G.phase !== 'over') togglePause(); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (G && !G.paused && G.phase !== 'over') update(dt);
    if (!G || !G.paused) updateFx(dt);
    updCam(dt, now / 1000);
    render(now / 1000);
    if (G && G.phase !== 'over') hudUpdate();
    requestAnimationFrame(frame);
  }
  resize();
  title();
  requestAnimationFrame(frame);
  window.__psf = { get G() { return G; }, snap: () => snap(), act, choose: (i) => choosePlay((G.poss === 0 ? OPLAYS : DPLAYS)[i]) };
})();
