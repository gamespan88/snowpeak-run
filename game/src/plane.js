// plane.js — SNOWPEAK RUN aircraft, built from three.js primitives with
// canvas-painted liveries. Convention: nose points +X, origin at the
// fuselage centre. Animated parts are exposed on group.userData.parts
// ({ blade, disc } for props, { burner } for the jet) — any may be absent.

import * as THREE from 'three';

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  return new THREE.CanvasTexture(cv);
}

const MAT = {
  orange: new THREE.MeshLambertMaterial({ color: 0xe86a17 }),
  orangeDark: new THREE.MeshLambertMaterial({ color: 0xbc520d }),
  white: new THREE.MeshLambertMaterial({ color: 0xf2f5f7 }),
  redTrim: new THREE.MeshLambertMaterial({ color: 0xc23a2a }),
  dark: new THREE.MeshLambertMaterial({ color: 0x2a2f36 }),
  steel: new THREE.MeshLambertMaterial({ color: 0x8b95a1 }),
  ski: new THREE.MeshLambertMaterial({ color: 0xd8dde2 }),
  glass: new THREE.MeshPhongMaterial({ color: 0x22384e, shininess: 90, specular: 0x99c4e8 }),
};

function sideDecal(tex, w, h) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const geo = new THREE.PlaneGeometry(w, h);
  const out = [];
  for (const s of [1, -1]) {
    const m = new THREE.Mesh(geo, mat);
    if (s < 0) m.rotation.y = Math.PI;
    out.push(m);
  }
  return out;
}

// ------------------------------------------------------------ SKU-1 CEMARA

function cemaraTexture() {
  return canvasTex(512, 128, (c) => {
    c.clearRect(0, 0, 512, 128);
    // Rescue cross in a white roundel.
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(52, 64, 40, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#d43a26';
    c.fillRect(40, 34, 24, 60);
    c.fillRect(22, 52, 60, 24);
    // Name.
    c.fillStyle = '#ffffff';
    c.font = '800 62px "Segoe UI", sans-serif';
    c.textBaseline = 'middle';
    c.fillText('CEMARA', 116, 66);
  });
}

function buildCemara() {
  const g = new THREE.Group();
  const parts = {};

  // Fuselage + tapered tail.
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.8, 7.4, 12), MAT.orange);
  fus.geometry.rotateZ(Math.PI / 2);
  g.add(fus);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.24, 2.8, 10), MAT.orangeDark);
  tail.geometry.rotateZ(Math.PI / 2);
  tail.position.x = -5.0;
  g.add(tail);

  // Radial engine cowl + cylinders.
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.06, 1.15, 14), MAT.dark);
  cowl.geometry.rotateZ(Math.PI / 2);
  cowl.position.x = 3.95;
  g.add(cowl);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 6), MAT.steel);
    cyl.geometry.rotateZ(Math.PI / 2);
    cyl.position.set(4.35, Math.cos(a) * 0.82, Math.sin(a) * 0.82);
    g.add(cyl);
  }

  // Prop: spinning 2-blade + translucent blur disc.
  const blade = new THREE.Group();
  const bladeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 4.3, 0.34), MAT.dark);
  blade.add(bladeMesh);
  const tipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.7, 0.35), MAT.orange);
  tipMesh.position.y = 1.85;
  blade.add(tipMesh);
  const tipMesh2 = tipMesh.clone();
  tipMesh2.position.y = -1.85;
  blade.add(tipMesh2);
  blade.position.x = 4.62;
  g.add(blade);
  parts.blade = blade;
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), MAT.steel);
  hub.position.x = 4.66;
  g.add(hub);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(2.18, 24),
    new THREE.MeshBasicMaterial({ color: 0xe8eef2, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }),
  );
  disc.geometry.rotateY(Math.PI / 2);
  disc.position.x = 4.6;
  g.add(disc);
  parts.disc = disc;

  // High wing + struts.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.22, 11.6), MAT.orange);
  wing.position.set(0.45, 1.62, 0);
  g.add(wing);
  const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 0.5), MAT.white);
  wingTipL.position.set(0.45, 1.62, 5.95);
  g.add(wingTipL);
  const wingTipR = wingTipL.clone();
  wingTipR.position.z = -5.95;
  g.add(wingTipR);
  const strutGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.1, 5);
  for (const sx of [1.15, -0.35]) {
    for (const sz of [1, -1]) {
      const st = new THREE.Mesh(strutGeo, MAT.steel);
      st.position.set(sx, 0.75, sz * 1.7);
      st.rotation.x = sz * 0.62;
      g.add(st);
    }
  }

  // Canopy.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 10), MAT.glass);
  canopy.scale.set(1.5, 0.72, 0.92);
  canopy.position.set(1.25, 1.02, 0);
  g.add(canopy);

  // Tail feathers.
  const hstab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 4.5), MAT.orange);
  hstab.position.set(-6.1, 0.32, 0);
  g.add(hstab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.8, 0.16), MAT.orange);
  fin.position.set(-6.2, 1.05, 0);
  g.add(fin);
  const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.18), MAT.white);
  finStripe.position.set(-6.55, 1.05, 0);
  g.add(finStripe);

  // Skis on struts (tail-dragger stance) + tail ski.
  const skiStrutGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.9, 5);
  for (const sz of [1, -1]) {
    for (const sx of [1.5, -0.7]) {
      const st = new THREE.Mesh(skiStrutGeo, MAT.steel);
      st.position.set(sx, -1.35, sz * 1.02);
      st.rotation.x = sz * 0.18;
      g.add(st);
    }
    const ski = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.14, 0.56), MAT.ski);
    ski.position.set(0.35, -2.32, sz * 1.08);
    g.add(ski);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.13, 0.56), MAT.ski);
    tip.position.set(2.85, -2.14, sz * 1.08);
    tip.rotation.z = 0.5;
    g.add(tip);
  }
  const tailSki = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.4), MAT.ski);
  tailSki.position.set(-5.9, -1.72, 0);
  g.add(tailSki);

  // Side decals.
  const tex = cemaraTexture();
  for (const d of sideDecal(tex, 4.4, 1.1)) {
    d.position.set(0.2, 0.18, d.rotation.y === 0 ? 1.0 : -1.0);
    g.add(d);
  }

  g.userData.parts = parts;
  return g;
}

// ------------------------------------------------------------ JETI-2

function jetiTexture() {
  return canvasTex(512, 128, (c) => {
    c.clearRect(0, 0, 512, 128);
    c.fillStyle = '#c23a2a';
    c.fillRect(0, 78, 512, 20);
    c.fillStyle = '#22303e';
    c.font = '800 58px "Segoe UI", sans-serif';
    c.textBaseline = 'middle';
    c.fillText('JETI-2', 118, 42);
    c.fillStyle = '#c23a2a';
    c.fillRect(30, 18, 56, 48);
    c.fillStyle = '#ffffff';
    c.font = '800 34px "Segoe UI", sans-serif';
    c.fillText('R', 48, 44);
  });
}

function buildJeti() {
  const g = new THREE.Group();
  const parts = {};

  // Fuselage + pointed nose + tail pipe.
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.96, 8.2, 12), MAT.white);
  fus.geometry.rotateZ(Math.PI / 2);
  g.add(fus);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.74, 2.7, 12), MAT.redTrim);
  nose.geometry.rotateZ(-Math.PI / 2);
  nose.position.x = 5.45;
  g.add(nose);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.6, 0.7, 10), MAT.dark);
  pipe.geometry.rotateZ(Math.PI / 2);
  pipe.position.x = -4.35;
  g.add(pipe);

  // Afterburner glow disc.
  const burner = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 16),
    new THREE.MeshBasicMaterial({ color: 0xff7a26, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  );
  burner.geometry.rotateY(-Math.PI / 2);
  burner.position.x = -4.72;
  g.add(burner);
  parts.burner = burner;
  const burnerCore = new THREE.Mesh(
    new THREE.CircleGeometry(0.26, 12),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.95, side: THREE.DoubleSide }),
  );
  burnerCore.geometry.rotateY(-Math.PI / 2);
  burnerCore.position.x = -4.74;
  g.add(burnerCore);
  parts.burnerCore = burnerCore;

  // Bubble canopy.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.98, 14, 12), MAT.glass);
  canopy.scale.set(1.7, 0.78, 0.9);
  canopy.position.set(1.7, 0.72, 0);
  g.add(canopy);

  // Swept wings (two halves, raked back).
  for (const s of [1, -1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 4.6), MAT.white);
    w.position.set(-0.75, -0.52, s * 2.45);
    w.rotation.y = -s * 0.52;
    g.add(w);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.17, 0.5), MAT.redTrim);
    tip.position.set(-2.35, -0.52, s * 4.35);
    tip.rotation.y = -s * 0.52;
    g.add(tip);
    // Twin canted fins.
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.55, 0.14), MAT.redTrim);
    fin.position.set(-3.9, 0.95, s * 0.95);
    fin.rotation.x = s * 0.38;
    g.add(fin);
    // Ski pods under the wings.
    const ski = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.13, 0.5), MAT.ski);
    ski.position.set(0.1, -2.05, s * 1.35);
    g.add(ski);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 5), MAT.steel);
    strut.position.set(0.1, -1.25, s * 1.3);
    g.add(strut);
  }
  const hstab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 3.6), MAT.white);
  hstab.position.set(-4.15, 0.28, 0);
  g.add(hstab);

  // Side decals.
  const tex = jetiTexture();
  for (const d of sideDecal(tex, 4.6, 1.15)) {
    d.position.set(0.1, 0.22, d.rotation.y === 0 ? 0.94 : -0.94);
    g.add(d);
  }

  g.userData.parts = parts;
  return g;
}

// ------------------------------------------------------------ registry

export const AIRCRAFT = [
  {
    id: 'sku1', name: 'SKU-1 CEMARA', kind: 'Ski rescue plane',
    desc: 'Bright orange bush plane on skis. Forgiving, slow, sure-footed.',
    maxSpeed: 58, stall: 15, accel: 7.5, build: buildCemara,
  },
  {
    id: 'jeti2', name: 'JETI-2', kind: 'Alpine jet trainer',
    desc: 'White-and-red jet. Fast and eager — watch the stall.',
    maxSpeed: 88, stall: 24, accel: 11, build: buildJeti,
  },
];

export function buildAircraft(id) {
  const a = AIRCRAFT.find((v) => v.id === id) || AIRCRAFT[0];
  return a.build();
}
