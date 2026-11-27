// world.js — SNOWPEAK RUN alpine world.
// A broad snow valley running north–south, ringed by high peaks, with two
// passes, a frozen lake, and the FROZEN LAKE STRIP on the ice. Everything is
// procedural and deterministic; heightAt(x, z) is the single source of truth
// for terrain height (terrain mesh, physics and placement all sample it).

import * as THREE from 'three';

export const RUNWAY = { cx: 0, cz: 620, y: 303, len: 640, wid: 38 };
const LAKE = { cx: 0, cz: 620, rx: 350, rz: 130 };
const PASSES = [
  { x: -1050, z: -500 }, // west pass
  { x: 1150, z: 350 },   // east pass
];
const PEAKS = [
  { x: -1950, z: -1500, h: 1240, r: 780 },
  { x: -2150, z: 500, h: 1120, r: 700 },
  { x: -1750, z: 1650, h: 1210, r: 760 },
  { x: 1950, z: -1300, h: 1300, r: 820 },
  { x: 2150, z: 800, h: 1160, r: 720 },
  { x: 1750, z: 1950, h: 1060, r: 680 },
  { x: -100, z: -2500, h: 1230, r: 860 },
  { x: -800, z: 2550, h: 1120, r: 760 },
  { x: 1000, z: 2500, h: 1020, r: 700 },
];
const VILLAGE = { x: -260, z: 430 };

// ------------------------------------------------------------ small utils

function sstep(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
function fbm(x, z) {
  return vnoise(x, z) * 0.65 + vnoise(x * 2.13 + 7.3, z * 2.13 + 3.1) * 0.35;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ height field

export function heightAt(x, z) {
  // Valley floor: broad, gently rolling snowfields around 300 m.
  let h = 300
    + (fbm(x * 0.004 + 3.7, z * 0.004 + 9.2) - 0.5) * 22
    + (vnoise(x * 0.03, z * 0.03) - 0.5) * 3;

  // Side rise toward the ridges, carved down at the two passes so each pass
  // stays a flyable saddle instead of a wall.
  const ax = Math.abs(x);
  let rise = 460 * sstep(500, 1600, ax);
  for (const p of PASSES) {
    const dx = x - p.x, dz = z - p.z;
    rise *= 1 - 0.74 * Math.exp(-(dx * dx + dz * dz) / (2 * 300 * 300));
  }
  h += rise;

  // Peaks: absolute-height gaussian cones; the max() keeps their silhouettes
  // crisp against the ridge rise.
  for (const pk of PEAKS) {
    const dx = x - pk.x, dz = z - pk.z;
    const rr = pk.r * 0.55;
    const cand = pk.h * Math.exp(-(dx * dx + dz * dz) / (2 * rr * rr));
    if (cand > h) h = cand;
  }

  // Frozen lake: flatten an ellipse of the valley floor to ice level.
  const lx = (x - LAKE.cx) / (LAKE.rx + 60), lz = (z - LAKE.cz) / (LAKE.rz + 44);
  const e = lx * lx + lz * lz;
  if (e < 1) {
    const t = 1 - sstep(0.72, 1, e);
    h = h * (1 - t) + 302 * t;
  }

  // Runway pad: exactly RUNWAY.y inside, blended skirt outside.
  const px = Math.abs(x - RUNWAY.cx), pz = Math.abs(z - RUNWAY.cz);
  if (px <= RUNWAY.len / 2 && pz <= RUNWAY.wid / 2) return RUNWAY.y;
  if (px <= RUNWAY.len / 2 + 26 && pz <= RUNWAY.wid / 2 + 20) {
    const t = Math.min(
      1 - sstep(RUNWAY.len / 2, RUNWAY.len / 2 + 26, px),
      1 - sstep(RUNWAY.wid / 2, RUNWAY.wid / 2 + 20, pz),
    );
    h = h * (1 - t) + RUNWAY.y * t;
  }
  return h;
}

function lakeEllipse(x, z, grow = 0) {
  const lx = (x - LAKE.cx) / (LAKE.rx + grow), lz = (z - LAKE.cz) / (LAKE.rz + grow);
  return lx * lx + lz * lz;
}
function inPad(x, z, m = 0) {
  return Math.abs(x - RUNWAY.cx) <= RUNWAY.len / 2 + m
    && Math.abs(z - RUNWAY.cz) <= RUNWAY.wid / 2 + m;
}

// ------------------------------------------------------------ terrain mesh

function buildTerrain(group) {
  const SIZE = 5600, SEG = 256;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const cSnowLow = new THREE.Color(0xdfe9f4);
  const cSnowHigh = new THREE.Color(0xffffff);
  const cFloor = new THREE.Color(0xe9eff5);
  const cPatch = new THREE.Color(0xa3ab7c);
  const cRock = new THREE.Color(0x6f6157);
  const cRockDark = new THREE.Color(0x584a41);
  const cIce = new THREE.Color(0xd7f0f4);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);

    // Slope from finite differences.
    const gx = (heightAt(x + 7, z) - heightAt(x - 7, z)) / 14;
    const gz = (heightAt(x, z + 7) - heightAt(x, z - 7)) / 14;
    const grad = Math.hypot(gx, gz);

    const n = fbm(x * 0.01 + 40, z * 0.01 + 2);
    tmp.copy(cSnowLow).lerp(cSnowHigh, clamp((h - 300) / 700, 0, 1) * 0.7 + n * 0.3);

    // Valley floor: pale snow with faint green-brown patches near the village.
    if (h < 520) {
      tmp.copy(cFloor).lerp(cSnowHigh, n * 0.35);
      const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
      if (dv < 420) {
        const patch = sstep(0.55, 0.75, fbm(x * 0.02 + 11, z * 0.02 + 5));
        tmp.lerp(cPatch, patch * 0.5 * (1 - dv / 420));
      }
    }
    // Rock on steep slopes; high cliffs stay rock even above the snow line.
    const rockAmt = clamp((grad - 0.55) / 0.85, 0, 1) * (h > 520 ? 0.85 : 1);
    if (rockAmt > 0) tmp.lerp(h > 800 ? cRockDark : cRock, rockAmt);
    // Lake ice overrides everything inside the ellipse.
    if (lakeEllipse(x, z) < 1) tmp.copy(cIce).lerp(cSnowHigh, n * 0.15);

    colours[i * 3] = tmp.r; colours[i * 3 + 1] = tmp.g; colours[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  group.add(mesh);
}

// ------------------------------------------------------------ the strip

function stripTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 96;
  const c = cv.getContext('2d');
  c.fillStyle = '#dcedf2'; c.fillRect(0, 0, 1024, 96);
  // Ice streaks.
  c.strokeStyle = 'rgba(160,195,210,0.5)'; c.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = 6 + (i * 37) % 84;
    c.beginPath(); c.moveTo((i * 61) % 1024, y); c.lineTo((i * 61 + 180) % 1024, y); c.stroke();
  }
  // Dark ploughed centre band.
  c.fillStyle = '#333d47'; c.fillRect(0, 22, 1024, 52);
  c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(0, 44, 1024, 7);
  // White edge lines.
  c.fillStyle = '#f4fafe'; c.fillRect(0, 8, 1024, 4); c.fillRect(0, 84, 1024, 4);
  // Orange threshold bars.
  c.fillStyle = '#ff8c3a';
  for (let i = 0; i < 4; i++) {
    c.fillRect(26, 16 + i * 18, 64, 9);
    c.fillRect(934, 16 + i * 18, 64, 9);
  }
  // Numbers.
  c.fillStyle = '#ffffff';
  c.font = '800 44px "Segoe UI", sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('09', 150, 50);
  c.save(); c.translate(874, 48); c.rotate(Math.PI); c.fillText('27', 0, 0); c.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

function buildStrip(group, world) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.len + 36, RUNWAY.wid + 18),
    new THREE.MeshLambertMaterial({ map: stripTexture() }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(RUNWAY.cx, RUNWAY.y + 0.18, RUNWAY.cz);
  group.add(mesh);

  // Edge lights.
  const lightGeo = new THREE.SphereGeometry(0.55, 6, 5);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xbfe3ff });
  for (let x = -RUNWAY.len / 2; x <= RUNWAY.len / 2; x += 80) {
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(lightGeo, lightMat);
      m.position.set(RUNWAY.cx + x, RUNWAY.y + 1.1, RUNWAY.cz + s * (RUNWAY.wid / 2 + 3.5));
      group.add(m);
    }
  }

  // PAPI units at both ends: 4 lens boxes in a row beside each threshold.
  world.papi = { a: [], b: [] };
  const boxGeo = new THREE.BoxGeometry(1.1, 0.8, 1.1);
  const boxMat = new THREE.MeshLambertMaterial({ color: 0x232a33 });
  const lensGeo = new THREE.CircleGeometry(0.34, 10);
  const mkEnd = (key, thrX, dirX) => {
    for (let i = 0; i < 4; i++) {
      const bx = thrX + dirX * 14;
      const bz = RUNWAY.cz + RUNWAY.wid / 2 + 9 + (i - 1.5) * 3.4;
      const box = new THREE.Mesh(boxGeo, boxMat);
      box.position.set(bx, RUNWAY.y + 0.9, bz);
      group.add(box);
      const lensMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.set(bx - dirX * 0.58, RUNWAY.y + 0.95, bz);
      lens.rotation.y = dirX > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(lens);
      world.papi[key].push(lensMat);
    }
  };
  mkEnd('a', RUNWAY.cx - RUNWAY.len / 2, 1);  // west threshold, approach heading +X
  mkEnd('b', RUNWAY.cx + RUNWAY.len / 2, -1); // east threshold, approach heading −X
}

// dev: glide deviation, ~0 on glide. Positive = above glide (more white).
export function updatePAPI(world, key, dev) {
  if (!world || !world.papi || !world.papi[key]) return;
  const whites = dev <= -0.6 ? 0 : dev <= -0.2 ? 1 : dev < 0.2 ? 2 : dev < 0.6 ? 3 : 4;
  world.papi[key].forEach((mat, i) => {
    mat.color.setHex(i < whites ? 0xffffff : 0xff2418);
  });
}

// ------------------------------------------------------------ village & life

function prismRoof(w, d, h, mat) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2);
  const m = new THREE.Mesh(g, mat);
  m.rotation.y = Math.PI / 2;
  return m;
}

const MAT = {
  chaletWall: new THREE.MeshLambertMaterial({ color: 0x6e5138 }),
  chaletWall2: new THREE.MeshLambertMaterial({ color: 0x7d5c40 }),
  roofDark: new THREE.MeshLambertMaterial({ color: 0x4c3a30 }),
  roofRed: new THREE.MeshLambertMaterial({ color: 0x9c3524 }),
  snowCap: new THREE.MeshLambertMaterial({ color: 0xf4f9ff }),
  window: new THREE.MeshBasicMaterial({ color: 0xffc978 }),
  trunk: new THREE.MeshLambertMaterial({ color: 0x4a3826 }),
  steel: new THREE.MeshLambertMaterial({ color: 0x8b95a1 }),
  glass: new THREE.MeshPhongMaterial({ color: 0x22384e, shininess: 90, specular: 0x99c4e8 }),
};

function makeChalet(rand, roofMat) {
  const g = new THREE.Group();
  const w = 9 + rand() * 7, d = 7.5 + rand() * 4.5, hgt = 3.8 + rand() * 1.8;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, hgt, d),
    rand() > 0.5 ? MAT.chaletWall : MAT.chaletWall2,
  );
  body.position.y = hgt / 2;
  g.add(body);
  const roof = prismRoof(w + 1.6, d + 1.8, 2.6 + rand() * 1.2, roofMat || MAT.roofDark);
  roof.position.y = hgt;
  g.add(roof);
  const cap = prismRoof(w + 1.7, d + 1.9, 2.7 + rand() * 1.2, MAT.snowCap);
  cap.scale.set(1, 0.32, 1);
  cap.position.y = hgt + 1.9 + rand() * 0.8;
  g.add(cap);
  // Warm lit windows on both long faces.
  const winGeo = new THREE.PlaneGeometry(1.0, 1.15);
  const nWin = 2 + (rand() * 2 | 0);
  for (let i = 0; i < nWin; i++) {
    for (const s of [-1, 1]) {
      const win = new THREE.Mesh(winGeo, MAT.window);
      win.position.set(-w / 2 + (i + 0.7) * (w / (nWin + 0.4)), 1.9, s * (d / 2 + 0.06));
      if (s < 0) win.rotation.y = Math.PI;
      g.add(win);
    }
  }
  return g;
}

function buildVillage(group) {
  const rand = mulberry32(4102);
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const r = 26 + rand() * 130;
    const x = VILLAGE.x + Math.cos(a) * r;
    const z = VILLAGE.z + Math.sin(a) * r * 0.8;
    if (lakeEllipse(x, z, 26) < 1 || inPad(x, z, 30)) continue;
    const ch = makeChalet(rand);
    ch.position.set(x, heightAt(x, z) - 0.25, z);
    ch.rotation.y = rand() * Math.PI;
    group.add(ch);
  }
}

function buildPines(group) {
  const rand = mulberry32(9021);
  const COUNT = 600;
  const fol = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.7, 7.6, 6),
    new THREE.MeshLambertMaterial({ color: 0x1e4630, flatShading: true }),
    COUNT,
  );
  const trk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.34, 0.46, 2.4, 5),
    MAT.trunk,
    COUNT,
  );
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  let placed = 0, guard = 0;
  while (placed < COUNT && guard++ < 6000) {
    const x = (rand() * 2 - 1) * 2450;
    const z = (rand() * 2 - 1) * 2450;
    const h = heightAt(x, z);
    if (h < 304 || h > 690) continue;
    if (lakeEllipse(x, z, 14) < 1 || inPad(x, z, 22)) continue;
    const slope = Math.abs(heightAt(x + 5, z) - h) + Math.abs(heightAt(x, z + 5) - h);
    if (slope > 6.5) continue;
    const s = 0.8 + rand() * 0.9;
    e.set(0, rand() * Math.PI * 2, 0); q.setFromEuler(e);
    v.set(x, h + 1.1 * s, z); sc.set(s, s, s);
    m4.compose(v, q, sc); trk.setMatrixAt(placed, m4);
    v.set(x, h + (2.2 + 3.6) * s, z);
    m4.compose(v, q, sc); fol.setMatrixAt(placed, m4);
    placed++;
  }
  fol.count = trk.count = placed;
  group.add(fol); group.add(trk);
}

function buildRocks(group) {
  const rand = mulberry32(5177);
  const COUNT = 90;
  const rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1.7, 0),
    new THREE.MeshLambertMaterial({ color: 0x7d7a74, flatShading: true }),
    COUNT,
  );
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  let placed = 0, guard = 0;
  while (placed < COUNT && guard++ < 2000) {
    const x = (rand() * 2 - 1) * 2500;
    const z = (rand() * 2 - 1) * 2500;
    if (lakeEllipse(x, z, 10) < 1 || inPad(x, z, 18)) continue;
    const h = heightAt(x, z);
    const s = 0.7 + rand() * 2.0;
    e.set(rand() * 3, rand() * 3, rand() * 3); q.setFromEuler(e);
    v.set(x, h + 0.2, z); sc.set(s, s * (0.6 + rand() * 0.5), s);
    m4.compose(v, q, sc);
    rocks.setMatrixAt(placed, m4);
    placed++;
  }
  rocks.count = placed;
  group.add(rocks);
}

// ------------------------------------------------------------ chairlift, refuge, strip gear

function buildChairlift(group, world) {
  const A = { x: -470, z: 330 }, B = { x: -1230, z: -140 };
  const A3 = new THREE.Vector3(A.x, heightAt(A.x, A.z) + 9.5, A.z);
  const B3 = new THREE.Vector3(B.x, heightAt(B.x, B.z) + 9.5, B.z);
  const dir = new THREE.Vector3().subVectors(B3, A3);
  const len = Math.hypot(dir.x, dir.z);
  const perp = new THREE.Vector3(-dir.z / len, 0, dir.x / len);
  const cableY = (t) => lerp(A3.y, B3.y, t) - Math.sin(Math.PI * t) * 4;
  const cablePoint = (t, side) => new THREE.Vector3(
    lerp(A3.x, B3.x, t) + perp.x * side,
    cableY(t),
    lerp(A3.z, B3.z, t) + perp.z * side,
  );

  // Poles with crossarms.
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x3c4652 });
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const gx = lerp(A.x, B.x, t), gz = lerp(A.z, B.z, t);
    const gy = heightAt(gx, gz);
    const top = cableY(t) + 0.4;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, top - gy, 6), poleMat);
    pole.position.set(gx, (gy + top) / 2, gz);
    group.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 5.2), poleMat);
    arm.position.set(gx, top, gz);
    arm.rotation.y = Math.atan2(perp.x, perp.z);
    group.add(arm);
  }

  // Twin cables.
  const cableMat = new THREE.LineBasicMaterial({ color: 0x222831 });
  for (const side of [-1.4, 1.4]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) pts.push(cablePoint(i / 24, side));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
  }

  // Six chairs, three up / three down, animated in update.
  const chairMat = new THREE.MeshLambertMaterial({ color: 0xb8452a });
  world.lift = { A3, B3, perp, cableY, chairs: [] };
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 5), poleMat);
    hanger.position.y = -0.85;
    g.add(hanger);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.55), chairMat);
    seat.position.y = -1.75;
    g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 0.1), chairMat);
    back.position.set(0, -1.3, -0.26);
    g.add(back);
    group.add(g);
    world.lift.chairs.push({
      g, t: i / 6, dir: i % 2 ? 1 : -1, side: i % 2 ? 1.4 : -1.4,
    });
  }
}

function buildRefuge(group) {
  const rand = mulberry32(2024);
  const hut = makeChalet(rand, MAT.roofRed);
  const x = 1150, z = 350;
  hut.scale.set(1.35, 1.35, 1.35);
  hut.position.set(x, heightAt(x, z) - 0.25, z);
  hut.rotation.y = -0.7;
  group.add(hut);
  // Rescue post: red board with a white cross on a pole.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 5.4, 6),
    new THREE.MeshLambertMaterial({ color: 0x3c4652 }),
  );
  pole.position.set(x - 14, heightAt(x - 14, z + 8) + 2.7, z + 8);
  group.add(pole);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.9, 0.25),
    new THREE.MeshLambertMaterial({ color: 0xc23a2a }),
  );
  board.position.set(x - 14, heightAt(x - 14, z + 8) + 5.6, z + 8);
  board.rotation.y = -0.7;
  group.add(board);
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cv1 = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.3), crossMat);
  cv1.position.set(0, 0, 0.14);
  board.add(cv1);
  const cv2 = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.42), crossMat);
  cv2.position.set(0, 0, 0.14);
  board.add(cv2);
}

function makeSnowcat() {
  const g = new THREE.Group();
  const trackMat = new THREE.MeshLambertMaterial({ color: 0x26262a });
  for (const s of [-1, 1]) {
    const track = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.8, 0.55), trackMat);
    track.position.set(0, 0.4, s * 0.88);
    g.add(track);
  }
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.5, 2.1),
    new THREE.MeshLambertMaterial({ color: 0xd86a1e }),
  );
  body.position.y = 1.55;
  g.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.25, 1.9), MAT.glass);
  cabin.position.set(0.7, 2.9, 0);
  g.add(cabin);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.95, 3.1), MAT.steel);
  blade.position.set(2.65, 0.75, 0);
  blade.rotation.z = -0.25;
  g.add(blade);
  return g;
}

function buildStripGear(group, world) {
  const cat1 = makeSnowcat();
  cat1.position.set(70, heightAt(70, 692), 692);
  cat1.rotation.y = 0.4;
  group.add(cat1);
  const cat2 = makeSnowcat();
  cat2.position.set(-95, heightAt(-95, 548), 548);
  cat2.rotation.y = -0.85;
  group.add(cat2);

  // Fuel drums near the strip's south edge.
  const drumMats = [0xd86a1e, 0xc23a2a, 0x8b95a1, 0xd86a1e, 0x5d6873]
    .map((c) => new THREE.MeshLambertMaterial({ color: c }));
  const drumGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.15, 10);
  [[46, 586], [48.5, 588.5], [45, 590], [50, 585], [47.5, 583]].forEach(([x, z], i) => {
    const d = new THREE.Mesh(drumGeo, drumMats[i]);
    d.position.set(x, heightAt(x, z) + 0.58, z);
    group.add(d);
  });

  // Windsock west of the strip.
  const wx = -352, wz = 668;
  const wy = heightAt(wx, wz);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.12, 6.5, 6),
    new THREE.MeshLambertMaterial({ color: 0x8b95a1 }),
  );
  pole.position.set(wx, wy + 3.25, wz);
  group.add(pole);
  const sock = new THREE.Group();
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 3.6, 8),
    new THREE.MeshLambertMaterial({ color: 0xff8c3a }),
  );
  cone.geometry.rotateZ(Math.PI / 2); // tip toward −X, mouth at the pole
  cone.position.x = 1.8;
  sock.add(cone);
  sock.position.set(wx, wy + 6.3, wz);
  group.add(sock);
  world.windsock = sock;
}

// ------------------------------------------------------------ clouds & snow

function buildClouds(group, world) {
  const rand = mulberry32(777);
  const mat = new THREE.MeshBasicMaterial({ color: 0xf3e8da, transparent: true, opacity: 0.92 });
  world.clouds = [];
  for (let i = 0; i < 11; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + (rand() * 3 | 0);
    for (let p = 0; p < puffs; p++) {
      const r = 26 + rand() * 36;
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
      s.position.set((rand() - 0.5) * 110, (rand() - 0.5) * 12, (rand() - 0.5) * 55);
      s.scale.y = 0.42;
      cloud.add(s);
    }
    cloud.position.set((rand() * 2 - 1) * 2400, 1000 + rand() * 150, (rand() * 2 - 1) * 2400);
    group.add(cloud);
    world.clouds.push(cloud);
  }
}

function buildSnow(group, world) {
  const COUNT = 800;
  const arr = new Float32Array(COUNT * 3);
  const fall = new Float32Array(COUNT);
  const rand = mulberry32(31337);
  for (let i = 0; i < COUNT; i++) {
    arr[i * 3] = (rand() * 2 - 1) * 280;
    arr[i * 3 + 1] = 300 + rand() * 360;
    arr[i * 3 + 2] = (rand() * 2 - 1) * 280;
    fall[i] = 5 + rand() * 7;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xffffff, size: 2.4, sizeAttenuation: true,
    transparent: true, opacity: 0.75, depthWrite: false,
  }));
  group.add(pts);
  world.snow = { geo, fall, count: COUNT };
}

function wrap(v, centre, half) {
  let d = (v - centre) % (half * 2);
  if (d > half) d -= half * 2;
  if (d < -half) d += half * 2;
  return centre + d;
}

// ------------------------------------------------------------ lightings

const LIGHTINGS = {
  alpenglow: {
    bg: 0xc9d6e6, fog: [0xd9d2c6, 1200, 6200],
    hemi: [0xd6e4f5, 0x5a6a80, 0.95],
    sun: [0xffd2a0, 1.35, [2600, 620, 300]],
    snowRate: 1,
  },
  midday: {
    bg: 0xa9c8e8, fog: [0xc4d9ec, 1400, 6500],
    hemi: [0xcfe4ff, 0x5f7186, 0.95],
    sun: [0xffffff, 1.6, [1200, 2800, 900]],
    snowRate: 0.7,
  },
  blizzard: {
    bg: 0x9fabb6, fog: [0xa7b3bf, 120, 1500],
    hemi: [0xaebdd0, 0x4c5866, 0.8],
    sun: [0xd8dee6, 0.55, [-800, 1500, -600]],
    snowRate: 2.3,
  },
};

// ------------------------------------------------------------ build & update

export function buildWorld(scene, lightingKey) {
  const L = LIGHTINGS[lightingKey] || LIGHTINGS.alpenglow;
  const group = new THREE.Group();
  scene.add(group);
  scene.background = new THREE.Color(L.bg);
  scene.fog = new THREE.Fog(L.fog[0], L.fog[1], L.fog[2]);

  const hemi = new THREE.HemisphereLight(L.hemi[0], L.hemi[1], L.hemi[2]);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(L.sun[0], L.sun[1]);
  sun.position.set(L.sun[2][0], L.sun[2][1], L.sun[2][2]);
  group.add(sun);

  const world = {
    group,
    lighting: lightingKey,
    snowRate: L.snowRate,
    papi: { a: [], b: [] },
    clouds: [],
    snow: null,
    time: 0,
    update(dt, focus) { updateWorld(world, dt, focus); },
  };

  buildTerrain(group);
  buildStrip(group, world);
  buildVillage(group);
  buildChairlift(group, world);
  buildRefuge(group);
  buildStripGear(group, world);
  buildPines(group);
  buildRocks(group);
  buildClouds(group, world);
  buildSnow(group, world);
  return world;
}

function updateWorld(world, dt, focus) {
  world.time += dt;
  const f = focus || { x: 0, y: 400, z: 0 };
  if (world.lift) {
    const { A3, B3, perp, cableY, chairs } = world.lift;
    for (const ch of chairs) {
      ch.t += dt * 0.011 * ch.dir;
      if (ch.t > 1) ch.t -= 1;
      if (ch.t < 0) ch.t += 1;
      ch.g.position.set(
        lerp(A3.x, B3.x, ch.t) + perp.x * ch.side,
        cableY(ch.t),
        lerp(A3.z, B3.z, ch.t) + perp.z * ch.side,
      );
    }
  }
  if (world.windsock) {
    world.windsock.rotation.y = Math.sin(world.time * 0.6) * 0.35 + Math.sin(world.time * 1.7) * 0.08;
  }
  for (const cloud of world.clouds) {
    cloud.position.x += dt * 4;
    if (cloud.position.x > 2900) cloud.position.x = -2900;
  }
  if (world.snow) {
    const { geo, fall, count } = world.snow;
    const arr = geo.attributes.position.array;
    const rate = world.snowRate;
    for (let i = 0; i < count; i++) {
      const j = i * 3;
      arr[j] += Math.sin(world.time * 0.7 + i * 1.7) * dt * 1.6;
      arr[j + 1] -= fall[i] * rate * dt;
      arr[j] = wrap(arr[j], f.x, 280);
      arr[j + 1] = wrap(arr[j + 1], f.y + 40, 190);
      arr[j + 2] = wrap(arr[j + 2], f.z, 280);
    }
    geo.attributes.position.needsUpdate = true;
  }
}

// ------------------------------------------------------------ rings

function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  const gr = c.createRadialGradient(64, 64, 8, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,198,58,0.55)');
  gr.addColorStop(1, 'rgba(255,198,58,0)');
  c.fillStyle = gr;
  c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
let sharedGlow = null;

export function makeRing(x, y, z, course) {
  if (!sharedGlow) sharedGlow = glowTexture();
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = Math.PI / 2 - course;
  const torusMat = new THREE.MeshBasicMaterial({ color: 0xffc63a });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(26, 1.7, 10, 42), torusMat);
  group.add(torus);
  const sprMat = new THREE.SpriteMaterial({
    map: sharedGlow, transparent: true, depthWrite: false, opacity: 0.4,
  });
  const spr = new THREE.Sprite(sprMat);
  spr.scale.set(115, 115, 1);
  group.add(spr);

  const ring = {
    x, y, z, course, group, state: 'upcoming',
    setState(s) {
      ring.state = s;
      if (s === 'next') {
        torusMat.color.setHex(0xffc63a);
        sprMat.opacity = 0.95;
      } else if (s === 'upcoming') {
        torusMat.color.setHex(0xc79a3f);
        sprMat.opacity = 0.35;
      } else if (s === 'passed') {
        torusMat.color.setHex(0x2e8f66);
        sprMat.opacity = 0;
      } else if (s === 'missed') {
        torusMat.color.setHex(0xb0402f);
        sprMat.opacity = 0;
      }
    },
  };
  ring.setState('upcoming');
  return ring;
}

export function buildGates(world, defs) {
  return defs.map((d) => {
    const ring = makeRing(d.x, d.y, d.z, d.course);
    world.group.add(ring.group);
    return ring;
  });
}
