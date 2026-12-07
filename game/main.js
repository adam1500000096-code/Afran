// Conquest Front - a small Battlefield-style team shooter for the browser.
// Three.js renders everything; no build step. Serve this folder over HTTP.
import * as THREE from './vendor/three.module.min.js';

/* ------------------------------------------------------------------ config */
const MAP = 100;             // playable half-size in metres (map is -MAP..MAP)
const TICKETS_START = 300;
const TEAM_SIZE = 10;        // soldiers per team (US has 1 human + 9 bots)
const CAP_R = 8;             // capture circle radius
const CAP_TIME = 6;          // seconds to flip a flag with no opposition
const BLEED = 0.5;           // tickets lost per second per flag of advantage
const RESPAWN_PLAYER = 5;
const RESPAWN_BOT = 6;
const US = 0, EN = 1;

const TEAMS = [
  { name: 'US FORCES', css: '#3b82f6', color: 0x3b82f6, spawn: { x: -88, z: 0 } },
  { name: 'OPFOR',     css: '#dc2626', color: 0xdc2626, spawn: { x: 88,  z: 0 } },
];

const WEAPONS = [
  { name: 'Assault Rifle', dmg: 22, rpm: 600, auto: true,  mag: 30, reload: 2.0, spread: 0.012, range: 300 },
  { name: 'Sidearm',       dmg: 18, rpm: 260, auto: false, mag: 12, reload: 1.4, spread: 0.010, range: 300 },
];
const BOT_W = { dmg: 7, rpm: 170, spread: 0.035, range: 90 };

const NAMES = ['Miller','Cole','Reyes','Kim','Novak','Hale','Ortiz','Brooks','Vance','Khoury',
               'Petrov','Stone','Adler','Silva','Mori','Nash','Dunn','Holt','Lang','Ruiz'];

const POINT_DEFS = [
  { name: 'ALPHA',   x: -45, z: -22, prog: 1 },   // starts US
  { name: 'BRAVO',   x: -22, z: 18,  prog: 1 },   // starts US
  { name: 'CHARLIE', x: 0,   z: 0,   prog: 0 },   // neutral
  { name: 'DELTA',   x: 22,  z: -18, prog: -1 },  // starts OPFOR
  { name: 'ECHO',    x: 45,  z: 20,  prog: -1 },  // starts OPFOR
];

/* ----------------------------------------------------------------- helpers */
let seed = 20240607;                                  // deterministic map layout
const rnd = () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rr = (a, b) => a + (b - a) * rnd();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = id => document.getElementById(id);
const fmtTime = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* ------------------------------------------------------------- renderer */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc7ea);
scene.fog = new THREE.Fog(0x9cc7ea, 90, 300);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
camera.rotation.order = 'YXZ';
scene.add(camera);

scene.add(new THREE.HemisphereLight(0xdfefff, 0x4a5a2a, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(60, 90, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, far: 320 });
sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(MAP * 2 + 60, MAP * 2 + 60),
  new THREE.MeshStandardMaterial({ color: 0x5b7d3c, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* ------------------------------------------------------- map and obstacles */
// Collidable boxes. min/max are [x, y, z] arrays so ray tests can loop over axes.
const obstacles = [];
const matBuilding = new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: .9 });
const matWall     = new THREE.MeshStandardMaterial({ color: 0x6b6f5a, roughness: .95 });
const matCrate    = new THREE.MeshStandardMaterial({ color: 0x7a5a32, roughness: .9 });

function addBox(cx, cz, w, d, h, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(cx, h / 2, cz);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  obstacles.push({ min: [cx - w / 2, 0, cz - d / 2], max: [cx + w / 2, h, cz + d / 2] });
}
const nearPoint = (x, z, pad) => POINT_DEFS.some(p => Math.hypot(p.x - x, p.z - z) < pad);

for (let i = 0; i < 12; i++) {                         // buildings
  const w = rr(8, 14), d = rr(8, 14), x = rr(-68, 68), z = rr(-85, 85);
  if (nearPoint(x, z, CAP_R + Math.max(w, d) / 2 + 2)) { i--; continue; }
  addBox(x, z, w, d, rr(6, 10), matBuilding);
}
for (let i = 0; i < 30; i++) {                         // low walls
  const horiz = rnd() < .5;
  const w = horiz ? rr(6, 12) : 1.2, d = horiz ? 1.2 : rr(6, 12);
  const x = rr(-68, 68), z = rr(-88, 88);
  if (nearPoint(x, z, CAP_R + 6)) { i--; continue; }
  addBox(x, z, w, d, rr(1.6, 2.4), matWall);
}
for (let i = 0; i < 45; i++) {                         // crates
  const x = rr(-68, 68), z = rr(-90, 90);
  if (nearPoint(x, z, CAP_R + 3)) { i--; continue; }
  addBox(x, z, 2, 2, rr(1, 1.6), matCrate);
}

// Trees are decoration only (no collision).
const matTrunk = new THREE.MeshStandardMaterial({ color: 0x5a3b1e });
const matLeaf  = new THREE.MeshStandardMaterial({ color: 0x2f5d2a, roughness: 1 });
for (let i = 0; i < 140; i++) {
  const x = rr(-96, 96), z = rr(-96, 96);
  if (nearPoint(x, z, CAP_R + 4) || Math.abs(Math.abs(x) - 88) < 12) continue;
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.25, .35, 2.4, 6), matTrunk);
  trunk.position.y = 1.2;
  const leaf = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5, 7), matLeaf);
  leaf.position.y = 4.5;
  g.add(trunk, leaf);
  g.position.set(x, 0, z);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(g);
}

/* ---------------------------------------------------------- capture points */
const matPole = new THREE.MeshStandardMaterial({ color: 0x444444 });
const points = POINT_DEFS.map(def => {
  const g = new THREE.Group();
  g.position.set(def.x, 0, def.z);
  scene.add(g);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95, side: THREE.DoubleSide });
  const discMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .14, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(CAP_R - .5, CAP_R, 64), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = .05;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(CAP_R, 64), discMat);
  disc.rotation.x = -Math.PI / 2; disc.position.y = .03;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 4, 8), matPole);
  pole.position.y = 2;
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .9), flagMat);
  flag.position.set(.7, 3.5, 0);
  g.add(ring, disc, pole, flag);
  const label = document.createElement('div');
  label.className = 'plabel';
  $('labels').appendChild(label);
  return { ...def, owner: -1, cnt: [0, 0], ringMat, discMat, flagMat, label, color: -1 };
});

function setPointColor(p, owner) {
  if (p.color === owner) return;
  p.color = owner;
  const hex = owner === US ? TEAMS[US].color : owner === EN ? TEAMS[EN].color : 0xdddddd;
  p.ringMat.color.setHex(hex); p.discMat.color.setHex(hex); p.flagMat.color.setHex(hex);
}

// Team spawn pads
for (const t of TEAMS) {
  const pad = new THREE.Mesh(new THREE.BoxGeometry(8, .15, 8),
    new THREE.MeshStandardMaterial({ color: t.color, roughness: .7 }));
  pad.position.set(t.spawn.x, .075, t.spawn.z);
  pad.receiveShadow = true;
  scene.add(pad);
}

/* ------------------------------------------------------------- soldiers */
const matSkin = new THREE.MeshStandardMaterial({ color: 0xd9a77c, roughness: .8 });
const matDark = new THREE.MeshStandardMaterial({ color: 0x202225, roughness: .9 });

function part(geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function makeSoldier(team) {
  const uni = new THREE.MeshStandardMaterial({ color: TEAMS[team].color, roughness: .8 });
  const g = new THREE.Group();
  const legL = new THREE.Group(); legL.position.set(-.13, .8, 0);
  legL.add(part(new THREE.BoxGeometry(.22, .8, .24), matDark, 0, -.4, 0));
  const legR = new THREE.Group(); legR.position.set(.13, .8, 0);
  legR.add(part(new THREE.BoxGeometry(.22, .8, .24), matDark, 0, -.4, 0));
  g.add(legL, legR);
  g.add(part(new THREE.BoxGeometry(.6, .7, .35), uni, 0, 1.15, 0));          // torso
  g.add(part(new THREE.SphereGeometry(.16, 12, 10), matSkin, 0, 1.62, 0));    // head
  g.add(part(new THREE.SphereGeometry(.19, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), matDark, 0, 1.66, 0)); // helmet
  g.add(part(new THREE.BoxGeometry(.1, .12, .7), matDark, .25, 1.2, .3));     // rifle
  return { group: g, legL, legR };
}

/* -------------------------------------------------------------- entities */
const player = {
  isPlayer: true, name: 'You', team: US, pos: new THREE.Vector3(),
  vy: 0, onGround: true, yaw: 0, pitch: 0, hp: 100, alive: true,
  kills: 0, deaths: 0, lastHit: -99, respawnT: 0,
};
const bots = [];
for (let team = 0; team < 2; team++) {
  const count = team === US ? TEAM_SIZE - 1 : TEAM_SIZE;
  for (let k = 0; k < count; k++) {
    const s = makeSoldier(team);
    scene.add(s.group);
    bots.push({
      isPlayer: false, name: NAMES[(bots.length * 7) % NAMES.length] + ' ' + (k + 1), team,
      pos: new THREE.Vector3(), yaw: 0, hp: 100, alive: true, kills: 0, deaths: 0, lastHit: -99,
      respawnT: 0, mesh: s.group, legL: s.legL, legR: s.legR,
      target: null, goal: null, goalP: null, goalT: 0, thinkT: 0, cooldown: 0,
      strafeDir: rnd() < .5 ? -1 : 1, strafeT: 0, stuckT: 0, lastPos: new THREE.Vector3(),
      walkT: 0, moving: false, vy: 0, onGround: true,
    });
  }
}
const entities = [player, ...bots];
const tickets = [TICKETS_START, TICKETS_START];

function spawnEntity(e) {
  const s = TEAMS[e.team].spawn;
  e.pos.set(s.x + rr(-5, 5), 0, s.z + rr(-6, 6));
  resolveXZ(e.pos, .4);
  e.hp = 100; e.alive = true; e.vy = 0; e.onGround = true;
  if (!e.isPlayer) {
    e.cooldown = rr(0, 1); e.target = null; e.goal = null; e.goalP = null; e.thinkT = 0; e.goalT = 0;
    e.stuckT = 0; e.strafeT = 0; e.walkT = 0; e.moving = false;
    e.lastPos.copy(e.pos);
    e.mesh.visible = true;
    syncMesh(e);
  }
}

// Push a circle (radius r) out of all obstacles and keep it inside the map.
function resolveXZ(p, r) {
  p.x = clamp(p.x, -MAP, MAP);
  p.z = clamp(p.z, -MAP, MAP);
  for (const b of obstacles) {
    const cx = clamp(p.x, b.min[0], b.max[0]);
    const cz = clamp(p.z, b.min[2], b.max[2]);
    const dx = p.x - cx, dz = p.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2), push = (r - d) / d;
      p.x += dx * push; p.z += dz * push;
    } else {
      const L = p.x - b.min[0], R = b.max[0] - p.x, D = p.z - b.min[2], U = b.max[2] - p.z;
      const m = Math.min(L, R, D, U);
      if (m === L) p.x = b.min[0] - r;
      else if (m === R) p.x = b.max[0] + r;
      else if (m === D) p.z = b.min[2] - r;
      else p.z = b.max[2] + r;
    }
  }
}

/* ------------------------------------------------------ ray / hit testing */
function rayBox(o, d, b) {                             // slab test, returns entry t or Infinity
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < b.min[i] || o[i] > b.max[i]) return Infinity;
      continue;
    }
    let a = (b.min[i] - o[i]) / d[i], c = (b.max[i] - o[i]) / d[i];
    if (a > c) { const tmp = a; a = c; c = tmp; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t0 > t1) return Infinity;
  }
  return t0;
}

function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {   // d must be normalised
  const lx = ox - cx, ly = oy - cy, lz = oz - cz;
  const b = lx * dx + ly * dy + lz * dz;
  const c = lx * lx + ly * ly + lz * lz - r * r;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const s = Math.sqrt(disc);
  let t = -b - s;
  if (t < 0) t = -b + s;
  return t < 0 ? Infinity : t;
}

function worldHitT(o, d) {                             // nearest obstacle or ground
  let best = d[1] < -1e-6 ? -o[1] / d[1] : Infinity;
  for (const b of obstacles) {
    const t = rayBox(o, d, b);
    if (t < best) best = t;
  }
  return best;
}

function clearLine(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return true;
  return worldHitT([ax, ay, az], [dx / len, dy / len, dz / len]) >= len;
}

function spreadDir(d, s) {                             // random direction inside a cone
  if (s <= 0) return d;
  let rx = -d[2], rz = d[0];
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl; rz /= rl;
  const ux = -rz * d[1], uy = rz * d[0] - rx * d[2], uz = rx * d[1];
  const a = rnd() * Math.PI * 2, m = Math.sqrt(rnd()) * s;
  const ox = Math.cos(a) * m, oy = Math.sin(a) * m;
  const x = d[0] + rx * ox + ux * oy;
  const y = d[1] + uy * oy;
  const z = d[2] + rz * ox + uz * oy;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

// Fire one hitscan shot from `src`. Returns the entity hit (or null).
function fireRay(src, o, d, w, spreadScale) {
  const dir = spreadDir(d, w.spread * spreadScale);
  const wallT = worldHitT(o, dir);
  let best = Infinity, hit = null, head = false;
  for (const e of entities) {
    if (e === src || !e.alive || e.team === src.team) continue;
    const tb = raySphere(o[0], o[1], o[2], dir[0], dir[1], dir[2], e.pos.x, 1.1, e.pos.z, .5);
    const th = raySphere(o[0], o[1], o[2], dir[0], dir[1], dir[2], e.pos.x, 1.62, e.pos.z, .24);
    const t = Math.min(tb, th);
    if (t < best) { best = t; hit = e; head = th < tb; }
  }
  const limit = Math.min(wallT, w.range);
  const landed = hit && best < limit;
  const len = landed ? best : limit;
  if (landed) damage(hit, w.dmg * (head ? 2.5 : 1), src, head);
  tracer(o, [o[0] + dir[0] * len, o[1] + dir[1] * len, o[2] + dir[2] * len], src.isPlayer ? 0xfff0a0 : 0xff9a6b);
  return landed ? { hit, head } : null;
}

/* --------------------------------------------------------- combat helpers */
const tracers = [];
function tracer(a, b, color) {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])]);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: .85 });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  tracers.push({ line, t: .07 });
}

function updateTracers(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    const tr = tracers[i];
    tr.t -= dt;
    if (tr.t <= 0) {
      scene.remove(tr.line);
      tr.line.geometry.dispose();
      tr.line.material.dispose();
      tracers.splice(i, 1);
    }
  }
}

let hitMark = 0, hitHead = false, hurt = 0, lastAttacker = '';
function damage(e, amt, src, head) {
  if (!e.alive) return;
  e.hp -= amt;
  e.lastHit = time;
  if (e.isPlayer) { hurt = 1; lastAttacker = src.name; }
  if (src.isPlayer) { hitMark = .25; hitHead = head; }
  if (e.hp <= 0) kill(e, src, head);
}

function kill(e, src, head) {
  e.alive = false; e.hp = 0;
  e.deaths++; src.kills++;
  tickets[e.team] = Math.max(0, tickets[e.team] - 1);
  addFeed(src, e, head);
  if (e.isPlayer) {
    e.respawnT = RESPAWN_PLAYER;
    hurt = 1;
  } else {
    e.respawnT = RESPAWN_BOT + rr(0, 3);
    e.mesh.visible = false;
  }
}

function addFeed(src, e, head) {
  const feed = $('killfeed');
  const div = document.createElement('div');
  div.className = 'kf';
  div.innerHTML = `<span style="color:${TEAMS[src.team].css}">${src.name}</span> ${head ? '[HS]' : '✖'} `
    + `<span style="color:${TEAMS[e.team].css}">${e.name}</span>`;
  feed.prepend(div);
  setTimeout(() => div.remove(), 5000);
  while (feed.children.length > 5) feed.lastChild.remove();
}

/* ------------------------------------------------------------------ audio */
let audioCtx = null, noiseBuf = null;
function initAudio() {
  if (audioCtx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * .2, audioCtx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (rnd() * 2 - 1) * (1 - i / data.length);
}
function sfx(vol, freq) {
  if (!audioCtx || vol <= 0.001) return;
  const now = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = freq;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + .12);
  src.connect(filter).connect(gain).connect(audioCtx.destination);
  src.start(now);
}

/* ------------------------------------------------------------ bot AI */
function nearGoal(x, z, r) {
  return { x: clamp(x + rr(-r, r), -MAP + 3, MAP - 3), z: clamp(z + rr(-r, r), -MAP + 3, MAP - 3) };
}

// Choose which flag a bot should work on: an enemy/neutral flag if any exists
// (usually the nearest), otherwise defend one of our own flags.
function pickPoint(b) {
  const notOwn = points.filter(p => p.owner !== b.team);
  if (notOwn.length === 0) return points.filter(p => p.owner === b.team)[(rnd() * 5) | 0];
  if (rnd() < .7) {
    let best = notOwn[0], bd = Infinity;
    for (const q of notOwn) {
      const d = Math.hypot(q.x - b.pos.x, q.z - b.pos.z);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }
  return notOwn[(rnd() * notOwn.length) | 0];
}

function botThink(b) {
  let best = null, bd = 60;
  for (const e of entities) {
    if (e === b || !e.alive || e.team === b.team) continue;
    const d = Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z);
    if (d < bd && clearLine(b.pos.x, 1.5, b.pos.z, e.pos.x, 1.2, e.pos.z)) { best = e; bd = d; }
  }
  b.target = best;
}

function moveTo(e, tx, tz, sp, dt) {
  const dx = tx - e.pos.x, dz = tz - e.pos.z;
  const d = Math.hypot(dx, dz);
  e.moving = d > .1;
  if (!e.moving) return;
  const s = Math.min(d, sp * dt);
  e.pos.x += dx / d * s;
  e.pos.z += dz / d * s;
  e.yaw = Math.atan2(dx, dz);
  e.walkT += dt * 9;
  resolveXZ(e.pos, .4);
}

function updateBot(b, dt) {
  if (!b.alive) {
    b.respawnT -= dt;
    if (b.respawnT <= 0) spawnEntity(b);
    return;
  }
  b.thinkT -= dt; b.cooldown -= dt; b.goalT -= dt; b.strafeT -= dt; b.stuckT += dt;
  if (b.strafeT <= 0) { b.strafeDir = -b.strafeDir; b.strafeT = 1.2 + rnd() * 1.5; }
  if (b.thinkT <= 0) { b.thinkT = .35 + rnd() * .25; botThink(b); }
  if (b.target && !b.target.alive) b.target = null;

  if (b.target) {
    const t = b.target;
    const dx = t.pos.x - b.pos.x, dz = t.pos.z - b.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    b.yaw = Math.atan2(dx, dz);
    const px = -dz / d * b.strafeDir, pz = dx / d * b.strafeDir;   // perpendicular
    if (d > 24) moveTo(b, t.pos.x, t.pos.z, 4.2, dt);
    else if (d > 10) moveTo(b, b.pos.x + px * 4, b.pos.z + pz * 4, 3, dt);
    else moveTo(b, b.pos.x - dx / d * 3 + px * 3, b.pos.z - dz / d * 3 + pz * 3, 3, dt);
    if (b.cooldown <= 0 && d < 60) {
      const ox = b.pos.x, oy = 1.45, oz = b.pos.z;
      const tx = t.pos.x - ox, ty = 1.1 - oy, tz = t.pos.z - oz;
      const l = Math.hypot(tx, ty, tz);
      b.cooldown = (60 / BOT_W.rpm) * (.8 + rnd() * .5);
      fireRay(b, [ox, oy, oz], [tx / l, ty / l, tz / l], BOT_W, 1 + d / 30);
      sfx(.12 * clamp(1 - d / 80, 0, 1), 1200);
    }
  } else {
    // Hold a flag until it changes hands; re-pick only when it becomes ours or after a while.
    const anyNotOwn = points.some(p => p.owner !== b.team);
    if (!b.goalP || b.goalT <= 0 || (b.goalP.owner === b.team && anyNotOwn)) {
      b.goalP = pickPoint(b);
      b.goalT = 25 + rnd() * 15;
      b.goal = null;
    }
    if (!b.goal || Math.hypot(b.goal.x - b.pos.x, b.goal.z - b.pos.z) < 2.5) {
      b.goal = nearGoal(b.goalP.x, b.goalP.z, CAP_R * .6);
    }
    moveTo(b, b.goal.x, b.goal.z, 4.2, dt);
  }

  // unstuck: if we've barely moved while trying to go somewhere, reroute
  if (b.stuckT > 1.2) {
    if (b.moving && b.pos.distanceTo(b.lastPos) < .5) {
      b.goal = nearGoal(b.pos.x, b.pos.z, 8);
      b.goalT = 5;
      b.strafeDir = -b.strafeDir;
    }
    b.lastPos.copy(b.pos);
    b.stuckT = 0;
  }
  syncMesh(b);
}

function syncMesh(b) {
  b.mesh.position.set(b.pos.x, 0, b.pos.z);
  b.mesh.rotation.y = b.yaw;
  const sw = b.moving ? Math.sin(b.walkT) * .6 : 0;
  b.legL.rotation.x = sw;
  b.legR.rotation.x = -sw;
}

/* -------------------------------------------------------- player controls */
const keys = {};
let mouseL = false, mouseR = false, firePressed = false;
let locked = false, fallback = false, started = false, over = false;
let curW = 0, ammo = [WEAPONS[0].mag, WEAPONS[1].mag], reloading = false, reloadT = 0, fireCd = 0;
let viewKick = 0, aimT = 0, matchTime = 0, time = 0;
let sprintingNow = false, movingNow = false;

const gunVM = new THREE.Group();
camera.add(gunVM);
gunVM.position.set(.22, -.2, -.45);
const vmBody = new THREE.Mesh(new THREE.BoxGeometry(.1, .14, .55),
  new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: .6 }));
const vmGrip = new THREE.Mesh(new THREE.BoxGeometry(.08, .18, .08),
  new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
vmGrip.position.set(0, -.13, .12);
const vmMag = new THREE.Mesh(new THREE.BoxGeometry(.08, .2, .1),
  new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
vmMag.position.set(0, -.15, -.02);
gunVM.add(vmBody, vmGrip, vmMag);

function switchWeapon(i) {
  if (i === curW || reloading) return;
  curW = i;
  reloading = false;
  vmBody.scale.z = curW === 0 ? 1 : .55;
  vmMag.visible = curW === 0;
}

function startReload() {
  const w = WEAPONS[curW];
  if (reloading || ammo[curW] === w.mag || !player.alive) return;
  reloading = true;
  reloadT = w.reload;
}

window.addEventListener('keydown', e => {
  if (e.code === 'Tab') { e.preventDefault(); showScore(true); return; }
  if (e.code === 'Space') e.preventDefault();
  if (e.repeat) { keys[e.code] = true; return; }
  keys[e.code] = true;
  if (e.code === 'KeyR') startReload();
  if (e.code === 'Digit1') switchWeapon(0);
  if (e.code === 'Digit2') switchWeapon(1);
});
window.addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'Tab') showScore(false);
});
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseL = mouseR = false; });
window.addEventListener('mousedown', e => {
  if (!started || over) return;
  if (e.button === 0) { mouseL = true; firePressed = true; }
  if (e.button === 2) mouseR = true;
});
window.addEventListener('mouseup', e => {
  if (e.button === 0) mouseL = false;
  if (e.button === 2) mouseR = false;
});
window.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('mousemove', e => {
  if (!(locked || (fallback && (mouseL || mouseR)))) return;
  const s = .0022 * (mouseR ? .6 : 1);
  player.yaw -= e.movementX * s;
  player.pitch = clamp(player.pitch - e.movementY * s, -1.45, 1.45);
});

const canvas = renderer.domElement;
function begin() {
  started = true;
  initAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  player.respawnT = 0;
  requestLock();
}
function requestLock() {
  const p = canvas.requestPointerLock?.();
  if (p && p.catch) p.catch(() => { fallback = true; });
  // some browsers fail silently: if no lock after a moment, use drag-to-look
  setTimeout(() => { if (!locked) fallback = true; }, 1200);
}
function resume() {
  initAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  $('pause').classList.add('hidden');
  requestLock();
}
$('startBtn').onclick = begin;
$('resumeBtn').onclick = resume;
$('againBtn').onclick = () => location.reload();

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (locked) { fallback = false; $('pause').classList.add('hidden'); }
  else {
    for (const k in keys) keys[k] = false;
    mouseL = mouseR = false;
    if (started && !over && !fallback) $('pause').classList.remove('hidden');
  }
});
document.addEventListener('pointerlockerror', () => {
  // Pointer lock refused (e.g. embedded preview): fall back to drag-to-look.
  fallback = true;
  $('pause').classList.add('hidden');
});

function updatePlayer(dt) {
  const w = WEAPONS[curW];
  if (!player.alive) {
    player.respawnT -= dt;
    $('deathMsg').classList.remove('hidden');
    $('deathMsg').textContent = `Killed by ${lastAttacker}\nRespawning in ${Math.max(1, Math.ceil(player.respawnT))}...`;
    $('deathMsg').style.whiteSpace = 'pre-line';
    if (player.respawnT <= 0) {
      spawnEntity(player);
      ammo[0] = WEAPONS[0].mag; ammo[1] = WEAPONS[1].mag;
      reloading = false;
      $('deathMsg').classList.add('hidden');
    }
    gunVM.visible = false;
    syncCamera();
    return;
  }
  gunVM.visible = true;

  // movement
  let f = 0, r = 0;
  if (keys.KeyW) f += 1;
  if (keys.KeyS) f -= 1;
  if (keys.KeyD) r += 1;
  if (keys.KeyA) r -= 1;
  aimT = clamp(aimT + (mouseR && !reloading ? dt : -dt) * 6, 0, 1);
  const aiming = aimT > .5;
  const sprint = (keys.ShiftLeft || keys.ShiftRight) && f > 0 && !aiming;
  const sp = sprint ? 8.5 : aiming ? 2.8 : 5.5;
  movingNow = f !== 0 || r !== 0;
  sprintingNow = sprint;
  if (movingNow) {
    const len = Math.hypot(f, r);
    f /= len; r /= len;
    const y = player.yaw;
    const fx = -Math.sin(y), fz = -Math.cos(y);          // forward
    const rx = Math.cos(y), rz = -Math.sin(y);           // right
    player.pos.x += (fx * f + rx * r) * sp * dt;
    player.pos.z += (fz * f + rz * r) * sp * dt;
  }
  if (player.onGround && keys.Space) { player.vy = 6.5; player.onGround = false; }
  player.vy -= 18 * dt;
  player.pos.y += player.vy * dt;
  if (player.pos.y <= 0) { player.pos.y = 0; player.vy = 0; player.onGround = true; }
  resolveXZ(player.pos, .4);

  // reload / fire
  if (fireCd > 0) fireCd -= dt;
  if (reloading) {
    reloadT -= dt;
    if (reloadT <= 0) { reloading = false; ammo[curW] = w.mag; }
  }
  const wantFire = w.auto ? mouseL : firePressed;
  firePressed = false;
  if (wantFire && fireCd <= 0 && !reloading) {
    if (ammo[curW] > 0) shoot(w, aiming);
    else startReload();
  }
  if (ammo[curW] <= 0 && !reloading && mouseL) startReload();

  viewKick = Math.max(0, viewKick - dt * 8);
  const ax = aiming ? 0 : .22, ay = aiming ? -.16 : -.2, az = aiming ? -.4 : -.45;
  gunVM.position.set(ax, ay, az + viewKick * .06);
  gunVM.rotation.x = viewKick * .12;
  syncCamera();
}

function shoot(w, aiming) {
  fireCd = 60 / w.rpm;
  ammo[curW]--;
  viewKick = 1;
  const moveMul = movingNow ? (sprintingNow ? 3 : 1.6) : 1;
  const sc = (aiming ? .4 : 1) * moveMul;
  const p = player.pitch, y = player.yaw;
  const dir = [-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
  const o = [player.pos.x, player.pos.y + 1.6, player.pos.z];
  fireRay(player, o, dir, w, sc);
  player.pitch = clamp(player.pitch + .006 + rnd() * .004, -1.45, 1.45);
  player.yaw += (rnd() - .5) * .004;
  sfx(.3, 1800);
}

function syncCamera() {
  camera.position.set(player.pos.x, player.pos.y + 1.6, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
}

/* -------------------------------------------------------- capture points */
function updatePoints(dt) {
  for (const p of points) p.cnt[0] = p.cnt[1] = 0;
  for (const e of entities) {
    if (!e.alive) continue;
    for (const p of points) {
      if ((e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2 < CAP_R * CAP_R) p.cnt[e.team]++;
    }
  }
  for (const p of points) {
    const [a, b] = p.cnt;
    if (a > 0 && b === 0) p.prog = Math.min(1, p.prog + dt / CAP_TIME);
    else if (b > 0 && a === 0) p.prog = Math.max(-1, p.prog - dt / CAP_TIME);
    p.owner = p.prog >= 1 ? US : p.prog <= -1 ? EN : -1;
    setPointColor(p, p.owner);
  }
  const own = [0, 0];
  for (const p of points) if (p.owner >= 0) own[p.owner]++;
  const adv = own[US] - own[EN];
  if (adv > 0) tickets[EN] = Math.max(0, tickets[EN] - adv * BLEED * dt);
  else if (adv < 0) tickets[US] = Math.max(0, tickets[US] + adv * BLEED * dt);
}

/* ------------------------------------------------------------- HUD / UI */
const tmpV = new THREE.Vector3();
function updateLabels() {
  for (const p of points) {
    tmpV.set(p.x, 4.8, p.z).project(camera);
    const visible = tmpV.z < 1 && Math.abs(tmpV.x) < 1.05 && Math.abs(tmpV.y) < 1.05;
    p.label.style.display = visible ? 'block' : 'none';
    if (!visible) continue;
    const dist = Math.round(Math.hypot(p.x - player.pos.x, p.z - player.pos.z));
    const owner = p.owner === US ? 'US' : p.owner === EN ? 'OPFOR' : 'CONTESTED';
    const col = p.owner === US ? TEAMS[US].css : p.owner === EN ? TEAMS[EN].css : '#e5e7eb';
    p.label.style.borderLeftColor = col;
    p.label.textContent = `${p.name} · ${owner} · ${dist}m`;
    p.label.style.left = `${(tmpV.x * .5 + .5) * window.innerWidth}px`;
    p.label.style.top = `${(-tmpV.y * .5 + .5) * window.innerHeight}px`;
  }
}

const mini = $('mini').getContext('2d');
function drawMinimap() {
  const W = 180, ctx = mini;
  const toC = (x, z) => [(x + MAP) / (2 * MAP) * W, (z + MAP) / (2 * MAP) * W];
  ctx.clearRect(0, 0, W, W);
  ctx.fillStyle = 'rgba(30,50,30,.75)';
  ctx.fillRect(0, 0, W, W);
  for (const t of TEAMS) {                             // spawn areas
    const [u, v] = toC(t.spawn.x, t.spawn.z);
    ctx.fillStyle = t.css + '66';
    ctx.fillRect(u - 10, v - 10, 20, 20);
  }
  for (const p of points) {
    const [u, v] = toC(p.x, p.z);
    ctx.beginPath(); ctx.arc(u, v, 7, 0, Math.PI * 2);
    ctx.fillStyle = p.owner === US ? TEAMS[US].css : p.owner === EN ? TEAMS[EN].css : '#9ca3af';
    ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(p.name[0], u, v + .5);
  }
  for (const b of bots) {                              // allies only, like a real radar
    if (!b.alive || b.team !== player.team) continue;
    const [u, v] = toC(b.pos.x, b.pos.z);
    ctx.fillStyle = TEAMS[US].css;
    ctx.beginPath(); ctx.arc(u, v, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  const [u, v] = toC(player.pos.x, player.pos.z);
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  ctx.save();
  ctx.translate(u, v);
  ctx.rotate(Math.atan2(fz, fx));
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, 4.5); ctx.lineTo(-5, -4.5); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function showScore(on) {
  const el = $('score');
  if (!on) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const rows = team => entities.filter(e => e.team === team)
    .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
    .map(e => `<tr class="${e.isPlayer ? 'me' : ''}"><td>${e.name}</td>`
      + `<td class="n">${e.kills}</td><td class="n">${e.deaths}</td></tr>`).join('');
  const table = team => `<h3 style="color:${TEAMS[team].css}">${TEAMS[team].name} · ${Math.ceil(tickets[team])} tickets</h3>`
    + `<table><tr><th>Soldier</th><th class="n">K</th><th class="n">D</th></tr>${rows(team)}</table>`;
  el.innerHTML = `<div class="cols"><div>${table(US)}</div><div>${table(EN)}</div></div>`;
}

function updateHUD(dt) {
  $('tkUS').textContent = Math.ceil(tickets[US]);
  $('tkEN').textContent = Math.ceil(tickets[EN]);
  $('barUS').style.width = (tickets[US] / TICKETS_START * 100) + '%';
  $('barEN').style.width = (tickets[EN] / TICKETS_START * 100) + '%';
  $('clock').innerHTML = `${fmtTime(matchTime)}<small>MATCH TIME</small>`;

  const hp = Math.max(0, Math.ceil(player.hp));
  $('hpv').textContent = player.alive ? hp : 0;
  $('hpfill').style.width = (player.alive ? player.hp : 0) + '%';
  $('hpfill').style.background = player.hp > 50 ? 'linear-gradient(90deg,#22c55e,#86efac)'
    : player.hp > 25 ? 'linear-gradient(90deg,#f59e0b,#fde68a)' : 'linear-gradient(90deg,#dc2626,#f87171)';

  const w = WEAPONS[curW];
  $('weapon').textContent = w.name;
  $('ammo').textContent = `${ammo[curW]} / ${w.mag}`;
  $('reloadTxt').textContent = reloading ? 'RELOADING...' : '';

  $('hurt').style.opacity = hurt;
  const hm = $('hit');
  hm.style.opacity = hitMark > 0 ? 1 : 0;
  hm.classList.toggle('head', hitHead);
  hurt = Math.max(0, hurt - dt * 1.5);
  hitMark = Math.max(0, hitMark - dt);

  if (!player.alive) $('crosshair').style.opacity = .3;
  else $('crosshair').style.opacity = 1;
}

function checkEnd() {
  if (over || (tickets[US] > 0 && tickets[EN] > 0)) return;
  over = true;
  if (document.pointerLockElement) document.exitPointerLock();
  const won = tickets[US] > 0;
  $('hud').classList.add('hidden');
  $('pause').classList.add('hidden');
  const t = $('endTitle');
  t.textContent = won ? 'VICTORY' : 'DEFEAT';
  t.className = won ? 'win' : 'lose';
  $('endStats').textContent = `Match time ${fmtTime(matchTime)} · Your K/D: ${player.kills} / ${player.deaths}`;
  $('end').classList.remove('hidden');
}

/* ----------------------------------------------------------- main loop */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// place everyone before the first frame
for (const b of bots) spawnEntity(b);
player.yaw = -Math.PI / 2;                             // face the enemy side
spawnEntity(player);
syncCamera();
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  const running = started && !over && (locked || fallback);
  if (running) {
    time += dt;
    matchTime += dt;
    updatePlayer(dt);
    for (const b of bots) updateBot(b, dt);
    updateTracers(dt);
    updatePoints(dt);
    // health regen after 5 seconds without taking damage
    if (player.alive && time - player.lastHit > 5) player.hp = Math.min(100, player.hp + 15 * dt);
    if (showingScore()) {
      scoreT -= dt;
      if (scoreT <= 0) { scoreT = .25; showScore(true); }
    }
    checkEnd();
  }
  if (started) {
    updateHUD(dt);
    updateLabels();
    drawMinimap();
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
const showingScore = () => !$('score').classList.contains('hidden');
let scoreT = 0;
requestAnimationFrame(frame);
