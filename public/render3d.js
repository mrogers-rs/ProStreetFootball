// 3D view for Pro Street Football (Three.js). The game simulation stays in yards on a flat plane:
// sim x -> three x, sim y -> three z, height -> three y. One unit = one yard.
import * as T from './vendor/three.min.js';
import { RoundedBoxGeometry } from './vendor/three.min.js';

const M = 1 / 0.9144; // metres -> yards (player models are built in metres)
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const SKIN = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#a8714a', '#3d2516'];

export function create3D({ canvas, W, LEN, GT, GB, teams, roster }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, 0.5, 600);
  const hemi = new T.HemisphereLight(0xcfe3ff, 0x403830, 1.0);
  const sun = new T.DirectionalLight(0xfff0d8, 2.6);
  sun.castShadow = true;
  const small = Math.min(screen.width, screen.height) < 600;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 140 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);
  const sunOff = new T.Vector3(-18, 34, 14);

  // ---------- small helpers ----------
  const geoCache = new Map();
  const cap = (r, len) => { const k = `c${r}_${len}`; if (!geoCache.has(k)) geoCache.set(k, new T.CapsuleGeometry(r, len, 6, 12)); return geoCache.get(k); };
  const sph = (r, ws = 18, hs = 14) => { const k = `s${r}_${ws}`; if (!geoCache.has(k)) geoCache.set(k, new T.SphereGeometry(r, ws, hs)); return geoCache.get(k); };
  const rbox = (w, h, d, r) => { const k = `b${w}_${h}_${d}_${r}`; if (!geoCache.has(k)) geoCache.set(k, new RoundedBoxGeometry(w, h, d, 3, r)); return geoCache.get(k); };
  const mesh = (g, m, parent, x = 0, y = 0, z = 0, shadow = true) => {
    const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = false; parent.add(o); return o;
  };
  const std = (color, rough = 0.7, metal = 0) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const canvasTex = (w, h, draw, repeat) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
    return t;
  };

  // ---------- players ----------
  const TEAM_LOOK = [
    { pants: '#1b1b1f', sock: teams[0].color, mask: teams[0].color, glove: '#111111', trim: '#111111', num: '#ffffff', numEdge: '#111111' },
    { pants: '#efefef', sock: teams[1].dark, mask: '#c9ced4', glove: '#f5f5f5', trim: '#ffffff', num: '#ffffff', numEdge: teams[1].dark },
  ];
  function teamMats(t) {
    const tm = teams[t], lk = TEAM_LOOK[t];
    return {
      jersey: new T.MeshStandardMaterial({ color: tm.color, roughness: 0.82, emissive: tm.color, emissiveIntensity: 0 }),
      trim: std(lk.trim, 0.8),
      pants: std(lk.pants, 0.75),
      sock: std(lk.sock, 0.85),
      helmet: new T.MeshPhysicalMaterial({ color: tm.helmet, roughness: 0.28, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.12 }),
      stripe: new T.MeshPhysicalMaterial({ color: tm.color, roughness: 0.3, clearcoat: 1 }),
      mask: std(lk.mask, 0.35, 0.6),
      glove: std(lk.glove, 0.6),
      cleat: std('#141414', 0.5),
      visor: new T.MeshPhysicalMaterial({ color: '#111', roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.85 }),
    };
  }
  const MATS = [teamMats(0), teamMats(1)];
  const skinMats = SKIN.map((c) => std(c, 0.62));
  const torusHalf = new T.TorusGeometry(0.125, 0.0085, 6, 18, Math.PI);
  const barGeo = new T.CylinderGeometry(0.0085, 0.0085, 0.16, 6);

  function numberTex(num, t) {
    const lk = TEAM_LOOK[t];
    return canvasTex(128, 128, (g) => {
      g.font = '900 92px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12; g.strokeStyle = lk.numEdge; g.strokeText(String(num), 64, 70);
      g.fillStyle = lk.num; g.fillText(String(num), 64, 70);
    });
  }

  function buildPlayer(t, slot) {
    const r = roster[t][slot], m = MATS[t];
    const skin = skinMats[(t * 5 + slot * 3 + 1) % SKIN.length];
    const root = new T.Group(), scale = new T.Group(); scale.scale.setScalar(M); root.add(scale);
    const body = new T.Group(); body.position.y = 1.0; scale.add(body);              // hips pivot
    mesh(new T.SphereGeometry(0.17, 16, 12), m.pants, body).scale.set(1.15, 0.85, 0.85);
    const torso = new T.Group(); body.add(torso);
    mesh(cap(0.15, 0.16), m.jersey, torso, 0, 0.2, 0).scale.set(1.25, 1, 0.9);       // abdomen
    mesh(cap(0.17, 0.2), m.jersey, torso, 0, 0.42, 0).scale.set(1.45, 1, 0.92);      // chest
    mesh(sph(0.2, 24, 16), m.jersey, torso, 0, 0.57, 0).scale.set(1.62, 0.62, 1.02);  // shoulder pads
    for (const s of [-1, 1]) mesh(sph(0.11, 16, 12), m.jersey, torso, s * 0.24, 0.585, 0).scale.set(1.15, 0.75, 1.25);
    mesh(new T.CylinderGeometry(0.065, 0.075, 0.12, 10), skin, torso, 0, 0.71, 0);   // neck
    const nt = numberTex(r.num, t), nm = new T.MeshBasicMaterial({ map: nt, transparent: true, toneMapped: true });
    const plane = new T.PlaneGeometry(0.3, 0.3);
    const nf = mesh(plane, nm, torso, 0, 0.42, 0.158, false); nf.material = new T.MeshStandardMaterial({ map: nt, transparent: true, roughness: 0.8 });
    const nb = mesh(plane, nf.material, torso, 0, 0.44, -0.158, false); nb.rotation.y = Math.PI;
    // head + helmet
    const head = new T.Group(); head.position.set(0, 0.9, 0.01); torso.add(head);
    mesh(sph(0.1), skin, head, 0, -0.02, 0.05);                                      // face
    const shell = mesh(sph(0.155, 24, 18), m.helmet, head, 0, 0.02, -0.01); shell.scale.set(0.95, 1.0, 1.12);
    const st = mesh(new T.TorusGeometry(0.157, 0.016, 6, 24, Math.PI), m.stripe, head, 0, 0.02, -0.01, false);
    st.rotation.y = Math.PI / 2; st.scale.set(1.12, 1.01, 1);
    for (const s of [-1, 1]) mesh(new T.CylinderGeometry(0.03, 0.03, 0.01, 10), m.trim, head, s * 0.15, -0.01, 0.0, false).rotation.z = Math.PI / 2;
    for (const [y, sx] of [[-0.02, 1], [-0.075, 0.92], [-0.125, 0.8]]) {
      const bar = mesh(torusHalf, m.mask, head, 0, y, 0.035, false); bar.rotation.x = Math.PI / 2; bar.scale.set(sx, 1.15, 1);
    }
    mesh(barGeo, m.mask, head, 0, -0.07, 0.17, false);
    if (slot === 2) { const v = mesh(new T.PlaneGeometry(0.17, 0.05), m.visor, head, 0, 0.005, 0.148, false); v.rotation.x = -0.15; }
    // arms
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = new T.Group(); sh.position.set(s * 0.3, 0.6, 0); torso.add(sh);
      mesh(sph(0.1), m.jersey, sh, 0, 0, 0).scale.set(1.1, 0.9, 1.1);                // shoulder cap
      mesh(cap(0.078, 0.1), m.jersey, sh, 0, -0.1, 0);                                 // sleeve
      mesh(cap(0.066, 0.14), skin, sh, 0, -0.2, 0);                                    // upper arm
      const el = new T.Group(); el.position.y = -0.3; sh.add(el);
      mesh(cap(0.056, 0.17), skin, el, 0, -0.13, 0);
      mesh(new T.CylinderGeometry(0.055, 0.055, 0.05, 10), m.trim, el, 0, -0.2, 0, false);
      const hand = mesh(sph(0.055, 12, 10), m.glove, el, 0, -0.27, 0); hand.scale.set(0.9, 1.15, 0.8);
      arms.push({ sh, el, hand });
    }
    // legs
    const legs = [];
    for (const s of [-1, 1]) {
      const hp = new T.Group(); hp.position.set(s * 0.11, -0.05, 0); body.add(hp);
      mesh(cap(0.1, 0.26), m.pants, hp, 0, -0.21, 0);
      const kn = new T.Group(); kn.position.y = -0.44; hp.add(kn);
      mesh(sph(0.08, 12, 10), m.pants, kn, 0, 0, 0.01);
      mesh(cap(0.072, 0.27), m.sock, kn, 0, -0.21, 0);
      const ft = new T.Group(); ft.position.y = -0.44; kn.add(ft);
      mesh(rbox(0.11, 0.075, 0.27, 0.03), m.cleat, ft, 0, -0.02, 0.06);
      legs.push({ hp, kn, ft });
    }
    scene.add(root);
    const S = { tx: 0, lean: 0, side: 0, hipY: 1, pitch: 0, sh: [0, 0], shz: [0, 0], el: [0, 0], hp: [0, 0], kn: [0, 0] };
    return { root, body, torso, head, arms, legs, mats: m, S, fall: 0, dive: 0, throwT: 0 };
  }

  const models = [[0, 1, 2, 3, 4].map((s) => buildPlayer(0, s)), [0, 1, 2, 3, 4].map((s) => buildPlayer(1, s))];

  // ---------- ball, markers ----------
  const ball = new T.Group();
  const leather = std('#7b3f17', 0.55);
  mesh(sph(0.11, 20, 14), leather, ball).scale.set(1, 1, 1.75);
  mesh(new T.BoxGeometry(0.02, 0.012, 0.12), std('#ffffff', 0.6), ball, 0, 0.11, 0, false);
  for (let i = -1; i <= 1; i++) mesh(new T.BoxGeometry(0.05, 0.01, 0.012), std('#ffffff', 0.6), ball, 0, 0.112, i * 0.035, false);
  ball.scale.setScalar(M * 1.25);
  scene.add(ball);

  const flat = (g, color, op = 1) => { const o = new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); o.rotation.x = -Math.PI / 2; o.renderOrder = 2; scene.add(o); return o; };
  const ring = flat(new T.RingGeometry(0.85, 1.08, 40), '#ffe066', 0.9);
  const landing = flat(new T.RingGeometry(0.5, 0.68, 32), '#ffe066', 0.9);
  const losLine = flat(new T.PlaneGeometry(W, 0.22), '#4b9bff', 0.85);
  const fdLine = flat(new T.PlaneGeometry(W, 0.22), '#ffe066', 0.9);
  losLine.position.x = fdLine.position.x = W / 2;

  // ---------- venue ----------
  let venue = null, crowdMesh = null, crowdHeads = null, crowdData = [];
  const dummy = new T.Object3D();

  function skyTexture(top, mid, bottom) {
    return canvasTex(8, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  }
  function windowsTex(lit, base) {
    return canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let y = 8; y < h - 8; y += 20) for (let x = 8; x < w - 8; x += 18) {
        const on = Math.random() < lit; g.fillStyle = on ? (Math.random() < 0.5 ? '#ffe7a8' : '#fff4d6') : 'rgba(20,25,35,.85)'; g.fillRect(x, y, 10, 12);
      }
    }, [1, 1]);
  }
  function brickTex(col, mortar) {
    return canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = mortar; g.fillRect(0, 0, w, h);
      for (let r = 0, y = 0; y < h; y += 16, r++) for (let x = (r % 2) * -16; x < w; x += 32) {
        g.fillStyle = col; g.globalAlpha = rnd(0.75, 1); g.fillRect(x + 1, y + 1, 30, 14);
      }
      g.globalAlpha = 1;
      const cols = ['#ff3d7f', '#00e5ff', '#ffea00', '#76ff03', '#ff9100', '#d500f9'];
      for (let i = 0; i < 4; i++) { g.globalAlpha = 0.7; g.fillStyle = cols[(Math.random() * 6) | 0]; g.beginPath(); g.ellipse(rnd(w), rnd(30, 100), rnd(30, 70), rnd(14, 30), 0, 0, 7); g.fill(); }
      g.globalAlpha = 1; g.font = 'italic 900 40px Arial Black, Arial'; g.lineWidth = 6; g.strokeStyle = '#111';
      const tag = ['PSF', 'NO REFS', 'SOUTHSIDE', 'DOCKS', 'HYPE'][(Math.random() * 5) | 0];
      const x = rnd(20, 300); g.strokeText(tag, x, 80); g.fillStyle = cols[(Math.random() * 6) | 0]; g.fillText(tag, x, 80);
    }, [1, 1]);
  }
  function chainTex() {
    const t = canvasTex(64, 64, (g) => { g.strokeStyle = 'rgba(200,205,210,.9)'; g.lineWidth = 3; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }, [24, 2]);
    return t;
  }

  function setVenue(v, fieldArt, crowd) {
    if (venue) { scene.remove(venue); venue.traverse((o) => { if (o.geometry && !geoCache.has(o.geometry)) o.geometry.dispose?.(); }); }
    venue = new T.Group(); scene.add(venue);
    const night = v.kind === 'roof';
    scene.background = night ? skyTexture('#060816', '#1a1f3c', '#3b2b4a') : v.kind === 'park' ? skyTexture('#4f8fd6', '#9cc8ef', '#e9f2f7') : skyTexture('#5b8fc9', '#a9c4de', '#e8d9c4');
    scene.fog = new T.Fog(night ? 0x1a1f3c : 0xc8d6e2, 70, 230);
    hemi.color.set(night ? 0x8796c8 : 0xcfe3ff); hemi.groundColor.set(night ? 0x202028 : 0x403830); hemi.intensity = night ? 0.75 : 1.0;
    sun.color.set(night ? 0xdfe8ff : v.kind === 'park' ? 0xfff6e6 : 0xffe7c8); sun.intensity = night ? 2.2 : 2.6;
    renderer.toneMappingExposure = night ? 1.15 : 1.0;

    // ground: the painted field, then a big apron around it
    const ft = new T.CanvasTexture(fieldArt.c); ft.colorSpace = T.SRGBColorSpace; ft.anisotropy = aniso;
    const g = new T.Mesh(new T.PlaneGeometry(fieldArt.WW, fieldArt.HH), new T.MeshStandardMaterial({ map: ft, roughness: 0.95 }));
    g.rotation.x = -Math.PI / 2; g.position.set(fieldArt.X0 + fieldArt.WW / 2, 0, fieldArt.Y0 + fieldArt.HH / 2); g.receiveShadow = true; venue.add(g);
    const apron = new T.Mesh(new T.PlaneGeometry(600, 600), std(v.out, 1)); apron.rotation.x = -Math.PI / 2; apron.position.set(W / 2, -0.02, LEN / 2); apron.receiveShadow = true; venue.add(apron);

    const add = (o) => { venue.add(o); return o; };
    if (v.kind === 'park') {
      // wooden fences and trees
      const wood = std('#8a6440', 0.9);
      for (const x of [-5, W + 5]) { const f = add(new T.Mesh(new T.BoxGeometry(0.2, 1.6, LEN + 10), wood)); f.position.set(x, 0.8, LEN / 2); f.castShadow = f.receiveShadow = true; }
      const trunk = std('#5b4030', 0.9), leaf = [std('#2f6b2a', 0.9), std('#3d7f33', 0.9), std('#25592a', 0.9)];
      for (let i = 0; i < 60; i++) {
        const side = i % 2 ? -1 : 1, x = side < 0 ? rnd(-30, -8) : rnd(W + 8, W + 30), z = rnd(-25, LEN + 25), h = rnd(4, 8);
        const tr = add(new T.Mesh(new T.CylinderGeometry(0.25, 0.35, h, 8), trunk)); tr.position.set(x, h / 2, z); tr.castShadow = true;
        const lf = add(new T.Mesh(new T.IcosahedronGeometry(rnd(2.2, 3.6), 1), leaf[i % 3])); lf.position.set(x, h + 1.2, z); lf.castShadow = true;
      }
      for (const z of [-22, LEN + 22]) for (let i = 0; i < 14; i++) { const lf = add(new T.Mesh(new T.IcosahedronGeometry(rnd(2.5, 4), 1), leaf[i % 3])); lf.position.set(rnd(-20, W + 20), rnd(4, 7), z + rnd(-5, 5)); }
      // bleachers
      const metal = std('#9aa3ab', 0.4, 0.6);
      for (const x of [-4.4, W + 4.4]) for (let r = 0; r < 3; r++) { const b = add(new T.Mesh(new T.BoxGeometry(0.9, 0.12, LEN - 10), metal)); b.position.set(x + (x < 0 ? -r : r) * 0.9, 0.5 + r * 0.5, LEN / 2); b.castShadow = b.receiveShadow = true; }
    } else {
      // walls along the sidelines
      const wallH = night ? 1.2 : 3.2;
      for (const side of [0, 1]) {
        const x = side ? W + 4.8 : -4.8;
        for (let z = -5; z < LEN + 5; z += 12) {
          const tex = night ? null : brickTex(v.wall, v.mortar);
          if (tex) tex.repeat.set(1, 1);
          const mat = night ? std('#6c7380', 0.9) : new T.MeshStandardMaterial({ map: tex, roughness: 0.92 });
          const w = add(new T.Mesh(new T.BoxGeometry(0.5, wallH, 12), mat)); w.position.set(x, wallH / 2, z + 6);
          w.castShadow = w.receiveShadow = true;
          if (tex) { w.material = [std(v.wall, 0.9), std(v.wall, 0.9), std(v.wall, 0.9), std(v.wall, 0.9), mat, mat]; w.rotation.y = Math.PI / 2; w.geometry = new T.BoxGeometry(12, wallH, 0.5); }
        }
      }
      // chain-link fences behind the end zones
      const ct = chainTex();
      for (const z of [-2.5, LEN + 2.5]) {
        const f = add(new T.Mesh(new T.PlaneGeometry(W + 10, 4), new T.MeshStandardMaterial({ map: ct, transparent: true, alphaTest: 0.3, side: T.DoubleSide, roughness: 0.5, metalness: 0.5 })));
        f.position.set(W / 2, 2, z);
        for (let x = -5; x <= W + 5; x += 5) { const p = add(new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 4.2, 6), std('#9aa3ab', 0.4, 0.7))); p.position.set(x, 2.1, z); p.castShadow = true; }
      }
      // city: buildings beyond the walls
      const pal = night ? ['#1d2333', '#232a3d', '#191d2a', '#2a2438'] : ['#8c6f5a', '#a38b74', '#6e6a6a', '#b59a7a', '#7d8a94', '#9b6b55'];
      const lit = night ? 0.45 : 0.08;
      const placeB = (x, z, w, d, h) => {
        const wt = windowsTex(lit, pal[(Math.random() * pal.length) | 0]); wt.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 10)));
        const mat = new T.MeshStandardMaterial({ map: wt, roughness: 0.85, emissive: night ? 0xffffff : 0x000000, emissiveMap: night ? wt : null, emissiveIntensity: night ? 0.55 : 0 });
        const b = add(new T.Mesh(new T.BoxGeometry(w, h, d), mat)); b.position.set(x, h / 2, z); b.receiveShadow = true;
      };
      const base = night ? -14 : 0;
      for (let z = -40; z < LEN + 40; z += rnd(9, 14)) { placeB(-14 - rnd(0, 6), z, rnd(8, 12), rnd(8, 12), rnd(10, 34) - base); placeB(W + 14 + rnd(0, 6), z, rnd(8, 12), rnd(8, 12), rnd(10, 34) - base); }
      for (let x = -30; x < W + 30; x += rnd(10, 15)) { placeB(x, -24 - rnd(0, 8), rnd(9, 13), rnd(8, 12), rnd(14, 40) - base); placeB(x, LEN + 24 + rnd(0, 8), rnd(9, 13), rnd(8, 12), rnd(14, 40) - base); }
      if (night) { // rooftop extras: AC units
        for (let i = 0; i < 8; i++) { const b = add(new T.Mesh(new T.BoxGeometry(1.6, 1.2, 1.6), std('#8f969e', 0.5, 0.4))); b.position.set(i % 2 ? -3.4 : W + 3.4, 0.6, rnd(4, LEN - 4)); b.castShadow = true; }
      }
    }
    // light towers at the four corners
    const pole = std('#5d636b', 0.5, 0.6);
    for (const [x, z] of [[-3.6, 6], [W + 3.6, 6], [-3.6, LEN - 6], [W + 3.6, LEN - 6], [-3.6, LEN / 2], [W + 3.6, LEN / 2]]) {
      const p = add(new T.Mesh(new T.CylinderGeometry(0.12, 0.18, 12, 8), pole)); p.position.set(x, 6, z); p.castShadow = true;
      const h = add(new T.Mesh(new T.BoxGeometry(1.8, 0.8, 0.4), new T.MeshStandardMaterial({ color: '#333', emissive: night ? '#fff8e0' : '#000', emissiveIntensity: night ? 2 : 0 })));
      h.position.set(x, 12.2, z); h.lookAt(W / 2, 0, z);
    }

    // crowd (instanced)
    crowdData = crowd;
    const n = crowd.length;
    const bodyM = new T.InstancedMesh(new T.CapsuleGeometry(0.28, 0.55, 4, 8), new T.MeshStandardMaterial({ roughness: 0.85 }), n);
    const headM = new T.InstancedMesh(new T.SphereGeometry(0.17, 10, 8), new T.MeshStandardMaterial({ roughness: 0.7 }), n);
    bodyM.castShadow = true;
    const col = new T.Color();
    crowd.forEach((c, i) => { bodyM.setColorAt(i, col.set(c.c)); headM.setColorAt(i, col.set(c.s)); });
    venue.add(bodyM, headM);
    crowdMesh = bodyM; crowdHeads = headM;
  }

  // ---------- per-frame pose ----------
  const v3 = new T.Vector3();
  function poseFor(p, G, md, dt) {
    const S = md.S, sp = Math.hypot(p.vx, p.vy), run = Math.min(1, sp / 7.2), ph = p.anim * 2.2;
    const holder = G.ball.holder === p, phase = G.phase;
    const stance = (phase === 'presnap' || phase === 'call') ? 1 : 0;
    const k = 1 - Math.exp(-dt * 16);
    md.fall = lerp(md.fall, p.down > 0 && p.diveT <= 0 ? 1 : 0, 1 - Math.exp(-dt * 9));
    md.dive = lerp(md.dive, p.diveT > 0 ? 1 : 0, 1 - Math.exp(-dt * 14));
    if (md.throwT > 0) md.throwT = Math.max(0, md.throwT - dt);
    const crouch = stance * (p.slot === 0 && p.team === G.poss ? 0.35 : p.slot === 1 ? 1.1 : 0.75);
    const block = (p.blockTgt && Math.hypot(p.blockTgt.x - p.x, p.blockTgt.y - p.y) < 2) || p.eng > 0 ? 1 : 0;

    const t = { sh: [0, 0], shz: [-0.12, 0.12], el: [0, 0], hp: [0, 0], kn: [0, 0] };
    for (let i = 0; i < 2; i++) {
      const o = i ? Math.PI : 0, s = Math.sin(ph + o), c = Math.cos(ph + o);
      t.hp[i] = -s * 0.85 * run - crouch * 0.85;
      t.kn[i] = run * (0.15 + 1.25 * Math.max(0, c)) + crouch * 1.25 + 0.08;
      t.sh[i] = s * 0.7 * run;
      t.el[i] = -(0.25 + 1.1 * run) - crouch * 0.4;
    }
    let lean = 0.08 + 0.28 * run + crouch * 0.5, side = 0, hipY = 1.0 - crouch * 0.24 + Math.abs(Math.sin(ph)) * 0.05 * run;
    if (block) { t.sh[0] = t.sh[1] = -1.35; t.el[0] = t.el[1] = -0.5; lean = 0.5; }
    if (holder) {
      if (phase === 'held' && p.slot === 0) { t.sh[1] = -2.6; t.el[1] = -1.7; t.shz[1] = 0.35; t.sh[0] = -0.9; t.el[0] = -1.2; }
      else { t.sh[1] = -0.45; t.el[1] = -2.0; t.shz[1] = -0.2; }
    }
    if (md.throwT > 0) { const a = 1 - md.throwT / 0.35; t.sh[1] = lerp(-2.8, -0.6, a); t.el[1] = lerp(-1.6, -0.2, a); }
    if (p.jukeT > 0) side = p.lastJuke * 0.45;
    if (p.spinT > 0 && phase === 'dead') { t.sh[0] = t.sh[1] = -3.0; t.el[0] = t.el[1] = -0.2; }
    if (md.dive > 0.05) { t.sh[0] = t.sh[1] = lerp(t.sh[0], -2.9, md.dive); t.el[0] = t.el[1] = lerp(t.el[0], -0.15, md.dive); t.hp[0] = t.hp[1] = lerp(t.hp[0], 0.25, md.dive); t.kn[0] = t.kn[1] = lerp(t.kn[0], 0.3, md.dive); }
    if (md.fall > 0.05) { for (let i = 0; i < 2; i++) { t.sh[i] = lerp(t.sh[i], -2.2 + i * 0.6, md.fall); t.el[i] = lerp(t.el[i], -0.4, md.fall); t.hp[i] = lerp(t.hp[i], 0.1 * (i ? 1 : -1), md.fall); t.kn[i] = lerp(t.kn[i], 0.35, md.fall); } }

    for (let i = 0; i < 2; i++) {
      S.sh[i] = lerp(S.sh[i], t.sh[i], k); S.shz[i] = lerp(S.shz[i], t.shz[i], k); S.el[i] = lerp(S.el[i], t.el[i], k);
      S.hp[i] = lerp(S.hp[i], t.hp[i], k); S.kn[i] = lerp(S.kn[i], t.kn[i], k);
      const a = md.arms[i], l = md.legs[i];
      a.sh.rotation.x = S.sh[i]; a.sh.rotation.z = S.shz[i]; a.el.rotation.x = S.el[i];
      l.hp.rotation.x = S.hp[i]; l.kn.rotation.x = S.kn[i]; l.ft.rotation.x = -S.kn[i] * 0.35 - S.hp[i] * 0.2;
    }
    S.lean = lerp(S.lean, lean, k); S.side = lerp(S.side, side, k);
    md.torso.rotation.x = S.lean; md.torso.rotation.z = S.side;
    const flatAmt = Math.max(md.dive, md.fall);
    md.body.rotation.x = md.dive * 1.35 + md.fall * 1.5;
    md.body.position.y = lerp(hipY, 0.24, flatAmt);
    // position & facing
    let yaw = Math.PI / 2 - p.face;
    if (p.spinT > 0) yaw += (0.5 - p.spinT) * Math.PI * 4;
    md.root.position.set(p.x, 0, p.y);
    md.root.rotation.y = yaw;
    md.mats.jersey.emissiveIntensity = G.hypeT[p.team] > 0 ? 0.25 + Math.sin(performance.now() / 90) * 0.1 : 0;
  }

  // ---------- camera ----------
  const camT = new T.Vector3();
  function placeCamera(cx, cy, vw, shakeX, shakeY, w, h, yaw = 0) {
    const aspect = w / h;
    const fovV = aspect < 1 ? (2 * Math.atan(Math.tan((38 * Math.PI) / 360) / aspect) * 180) / Math.PI : 46;
    camera.fov = Math.min(80, fovV); camera.aspect = aspect; camera.updateProjectionMatrix();
    const hf = 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * aspect);
    const d = vw / (2 * Math.tan(hf / 2)), el = (38 * Math.PI) / 180;
    camT.set(cx + shakeX * 0.05, 0, cy + shakeY * 0.05);
    camera.position.set(camT.x + Math.sin(yaw) * d * Math.cos(el), d * Math.sin(el), camT.z + Math.cos(yaw) * d * Math.cos(el));
    camera.lookAt(camT);
    sun.position.copy(camT).add(sunOff); sun.target.position.copy(camT); sun.target.updateMatrixWorld();
  }

  function resize(w, h, dpr) { renderer.setPixelRatio(Math.min(dpr, 2)); renderer.setSize(w, h, false); }

  const handPos = new T.Vector3();
  function sync(G, time, dt) {
    const show = !!G;
    for (const team of models) for (const md of team) md.root.visible = show;
    ball.visible = show; ring.visible = landing.visible = losLine.visible = fdLine.visible = false;
    // crowd
    if (crowdMesh) {
      const hype = G ? G.crowd : 0;
      crowdData.forEach((c, i) => {
        const bob = Math.max(0, Math.sin(time * (hype > 0 ? 14 : 2) + c.ph)) * (hype > 0 ? 0.45 : 0.06);
        dummy.position.set(c.x, 0.62 + bob, c.y); dummy.rotation.set(0, c.x < 0 ? Math.PI / 2 : -Math.PI / 2, 0); dummy.updateMatrix(); crowdMesh.setMatrixAt(i, dummy.matrix);
        dummy.position.y = 1.32 + bob; dummy.updateMatrix(); crowdHeads.setMatrixAt(i, dummy.matrix);
      });
      crowdMesh.instanceMatrix.needsUpdate = true; crowdHeads.instanceMatrix.needsUpdate = true;
    }
    if (!G) return;
    for (let t = 0; t < 2; t++) for (let i = 0; i < 5; i++) poseFor(G.P[t][i], G, models[t][i], dt);
    const ph = G.phase;
    const lines = ph === 'call' || ph === 'presnap' || ph === 'held' || ph === 'air' || ph === 'run';
    if (lines) {
      losLine.visible = true; losLine.position.set(W / 2, 0.025, G.los);
      if (!G.goal) { fdLine.visible = true; fdLine.position.set(W / 2, 0.026, G.fd); }
    }
    if (G.ctrl && ph !== 'dead') {
      ring.visible = true; ring.position.set(G.ctrl.x, 0.03, G.ctrl.y); ring.scale.setScalar(1 + Math.sin(time * 8) * 0.06);
    }
    const b = G.ball;
    if (b.state === 'air') {
      landing.visible = true; landing.position.set(b.tx, 0.03, b.ty); landing.material.color.set(b.team === 0 ? '#ffe066' : '#7cf8ff');
      ball.position.set(b.x, b.z * 0.9 + 0.6, b.y);
      ball.rotation.set(0, Math.atan2(b.tx - b.sx, b.ty - b.sy), 0); ball.rotateZ(time * 25); ball.rotateX(-0.25 + (b.t / b.T) * 0.5);
    } else if (b.state === 'held' && b.holder) {
      const md = models[b.holder.team][b.holder.slot];
      md.root.updateMatrixWorld(true); md.arms[1].hand.getWorldPosition(handPos);
      ball.position.copy(handPos); ball.rotation.set(0, md.root.rotation.y, 0); ball.rotateX(b.holder.slot === 0 && ph === 'held' ? -0.6 : 0.5);
    } else if (b.state === 'held') {
      ball.position.set(b.x, 0.15, b.y); ball.rotation.set(0, 0, 0);
    } else {
      ball.position.set(b.x, 0.12 + b.z, b.y); ball.rotation.set(0, time * 2, Math.PI / 2);
    }
  }
  function throwAnim(p) { models[p.team][p.slot].throwT = 0.35; }

  function render() { renderer.render(scene, camera); }
  const pv = new T.Vector3();
  function project(x, y, h = 0, w, hh) {
    pv.set(x, h, y).project(camera);
    return [(pv.x * 0.5 + 0.5) * w, (-pv.y * 0.5 + 0.5) * hh, pv.z < 1];
  }
  const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  function ground(sx, sy, w, h) {
    ndc.set((sx / w) * 2 - 1, -(sy / h) * 2 + 1); ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit) ? [hit.x, hit.z] : [0, 0];
  }
  return { setVenue, sync, render, resize, placeCamera, project, ground, throwAnim };
}
