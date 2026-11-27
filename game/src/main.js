// main.js — SNOWPEAK RUN game logic: state machine, arcade flight model,
// ring courses through the passes, graded landings on the frozen lake strip,
// cameras, and the staged screenshot scenes (?shot=title|rings|cockpit|complete).

import * as THREE from 'three';
import { buildWorld, buildGates, heightAt, updatePAPI, RUNWAY } from './world.js';
import { AIRCRAFT, buildAircraft } from './plane.js';
import { drawChaseHud, drawCockpitHud } from './hud.js';
import { drawMenu, drawResults, drawCrashed, drawPaused, menuHitboxes } from './screens.js';
import * as input from './input.js';
import * as audio from './audio.js';

// ------------------------------------------------------------ setup

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const ctx = hudCanvas.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1280 / 720, 0.5, 12000);

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
input.initInput(hudCanvas);
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });

// ------------------------------------------------------------ sorties

const SORTIES = [
  {
    code: 'S1', name: 'Alpenglow Pass', lighting: 'alpenglow', wind: 6, startFuel: 1,
    landCourse: 0,
    rings: [
      { x: -350, y: 470, z: -150, course: -2.35 },
      { x: -750, y: 520, z: -380, course: -2.50 },
      { x: -1050, y: 540, z: -500, course: -2.70 },
      { x: -800, y: 460, z: 150, course: 1.35 },
      { x: -350, y: 400, z: 480, course: 0.70 },
      { x: 150, y: 380, z: 620, course: 0.15 },
    ],
  },
  {
    code: 'S2', name: 'Twin Passes', lighting: 'midday', wind: 14, startFuel: 1,
    landCourse: 0,
    rings: [
      { x: -350, y: 480, z: -150, course: -2.35 },
      { x: -750, y: 530, z: -380, course: -2.50 },
      { x: -1050, y: 545, z: -500, course: -2.70 },
      { x: -200, y: 600, z: -700, course: 0.50 },
      { x: 600, y: 620, z: -200, course: 0.90 },
      { x: 1150, y: 580, z: 350, course: 0.35 },
      { x: 700, y: 450, z: 600, course: 2.60 },
      { x: 150, y: 390, z: 620, course: 0.10 },
    ],
  },
  {
    code: 'S3', name: 'Blizzard Rescue', lighting: 'blizzard', wind: 10, startFuel: 0.5,
    landCourse: Math.PI,
    rings: [
      { x: -200, y: 430, z: 100, course: -2.20 },
      { x: -800, y: 500, z: -420, course: -2.60 },
      { x: -1050, y: 520, z: -500, course: -2.80 },
      { x: -300, y: 420, z: 350, course: 0.80 },
      { x: 350, y: 390, z: 620, course: 0.40 },
    ],
  },
];

// ------------------------------------------------------------ state

let mode = 'menu'; // menu | fly | results | crashed
let paused = false;
let world = null;
let gates = [];
let planeMesh = null;
let parts = {};
let sel = { aircraft: 0, sortie: 0 };
let view = 'chase';
let P = null;          // flight state
let res = null;        // results / crash payload
let crashReason = '';
let banner = null;     // { title, sub } | null
let popup = null;      // { text, t } | null
let currentProj = null; // cockpit approach guidance { loc, glide, final }
let elapsed = 0;

const camPos = new THREE.Vector3(-320, 330, 560);
const shadowDisc = new THREE.Mesh(
  new THREE.CircleGeometry(6.5, 20),
  new THREE.MeshBasicMaterial({ color: 0x0a1626, transparent: true, opacity: 0.3, depthWrite: false }),
);
shadowDisc.rotation.x = -Math.PI / 2;
shadowDisc.visible = false;
scene.add(shadowDisc);

// ------------------------------------------------------------ helpers

function angNorm(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function damp(cur, target, rate, dt) {
  return cur + (target - cur) * (1 - Math.exp(-rate * dt));
}
function aircraft() { return AIRCRAFT[sel.aircraft]; }
function sortie() { return SORTIES[sel.sortie]; }
function fwdH(course) { return { x: Math.cos(course), z: Math.sin(course) }; }

function loadWorld(lighting) {
  if (world) scene.remove(world.group);
  world = buildWorld(scene, lighting);
  gates = [];
}
function setAircraft(idx) {
  if (planeMesh) scene.remove(planeMesh);
  planeMesh = buildAircraft(AIRCRAFT[idx].id);
  parts = planeMesh.userData.parts || {};
  scene.add(planeMesh);
  shadowDisc.visible = true;
}
function parkOnStrip(x, course) {
  planeMesh.position.set(x, RUNWAY.y + 2.4, RUNWAY.cz);
  planeMesh.rotation.order = 'YXZ';
  planeMesh.rotation.set(0, -course, 0);
}
function syncMesh() {
  planeMesh.position.set(P.x, P.y, P.z);
  planeMesh.rotation.order = 'YXZ';
  planeMesh.rotation.y = -P.course;
  planeMesh.rotation.x = P.roll;
  planeMesh.rotation.z = P.pitch;
}

// ------------------------------------------------------------ flight state

function makeFlightState() {
  return {
    x: 0, y: 0, z: 0, course: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0.6, fuel: 1, gearDown: true, flaps: 0,
    airframe: 100, gateIdx: 0, score: 0, combo: 0, maxCombo: 0,
    ringPts: 0, comboPts: 0, hits: 0, time: 0, vy: 0, stall: false,
  };
}

function startSortie(idx) {
  sel.sortie = idx;
  const s = sortie();
  loadWorld(s.lighting);
  gates = buildGates(world, s.rings);
  if (gates.length) gates[0].setState('next');
  setAircraft(sel.aircraft);
  P = makeFlightState();
  P.fuel = s.startFuel;
  const r0 = s.rings[0];
  const f = fwdH(r0.course);
  P.x = r0.x - f.x * 650;
  P.z = r0.z - f.z * 650;
  P.y = r0.y + 15;
  P.course = r0.course;
  P.speed = aircraft().maxSpeed * 0.62;
  P.throttle = 0.65;
  view = 'chase';
  banner = null;
  popup = null;
  currentProj = null;
  paused = false;
  mode = 'fly';
  syncMesh();
  const fh = fwdH(P.course);
  camPos.set(P.x - fh.x * 19.5, P.y + 4.2, P.z - fh.z * 19.5);
  audio.unlock();
}

function resetToMenu() {
  loadWorld(sortie().lighting);
  setAircraft(sel.aircraft);
  parkOnStrip(RUNWAY.cx - RUNWAY.len / 2 + 60, 0.3);
  P = null;
  res = null;
  banner = null;
  currentProj = null;
  mode = 'menu';
}

// ------------------------------------------------------------ flight model

function passRing(ring) {
  ring.setState('passed');
  P.hits++;
  P.combo++;
  P.maxCombo = Math.max(P.maxCombo, P.combo);
  const flat = 150;
  const bonus = 150 * (P.combo - 1);
  P.ringPts += flat;
  P.comboPts += bonus;
  P.score += flat + bonus;
  popup = { text: `+${flat + bonus}`, t: 1.2 };
  audio.ringChime();
  P.gateIdx++;
  if (P.gateIdx < gates.length) gates[P.gateIdx].setState('next');
}
function missRing(ring) {
  ring.setState('missed');
  P.combo = 0;
  audio.ringMiss();
  P.gateIdx++;
  if (P.gateIdx < gates.length) gates[P.gateIdx].setState('next');
}

function finishFlight(landingGrade, landingPts, sink, centre) {
  const fuelBonus = Math.round(P.fuel * 200);
  const timeBonus = Math.max(0, 300 - Math.floor(P.time));
  const total = P.ringPts + P.comboPts + landingPts + fuelBonus + timeBonus;
  const grade = (P.hits === gates.length && landingGrade === 'S' && total >= 1600) ? 'S'
    : total >= 1200 ? 'A' : total >= 800 ? 'B' : 'C';
  const m = Math.floor(P.time / 60), s = Math.floor(P.time % 60);
  res = {
    grade,
    time: `${m}:${String(s).padStart(2, '0')}`,
    ringsHit: P.hits, ringsTotal: gates.length,
    maxCombo: Math.max(1, P.maxCombo),
    landing: landingGrade,
    sink: `${sink.toFixed(1)} m/s`,
    centre: `${centre.toFixed(1)} m`,
    fuelLeft: `${Math.round(P.fuel * 100)}%`,
    breakdown: {
      rings: P.ringPts, combo: P.comboPts, landing: landingPts,
      fuel: fuelBonus, time: timeBonus,
    },
    total,
    score: total,
  };
  P.score = total;
  mode = 'results';
  audio.touchdown();
  audio.engineStop();
}

function crash(reason) {
  crashReason = reason;
  res = { reason, score: P ? P.score : 0 };
  mode = 'crashed';
  audio.crashSfx();
  audio.engineStop();
}

function stepFlight(dt) {
  const A = aircraft();
  const s = sortie();
  const prev = { x: P.x, y: P.y, z: P.z };

  // Controls.
  const pitchIn = (input.isDown('ArrowUp') ? 1 : 0) + (input.isDown('ArrowDown') ? -1 : 0);
  const rollIn = (input.isDown('ArrowRight') ? 1 : 0) + (input.isDown('ArrowLeft') ? -1 : 0);
  const yawIn = (input.isDown('KeyD') ? 1 : 0) + (input.isDown('KeyA') ? -1 : 0);
  if (input.isDown('KeyW')) P.throttle = Math.min(1, P.throttle + dt * 0.5);
  if (input.isDown('KeyS')) P.throttle = Math.max(0, P.throttle - dt * 0.6);
  if (input.take('KeyG')) P.gearDown = !P.gearDown;
  if (input.take('KeyF')) P.flaps = P.flaps === 0 ? 15 : P.flaps === 15 ? 30 : 0;
  if (input.take('KeyC')) view = view === 'chase' ? 'cockpit' : 'chase';

  P.pitch = damp(P.pitch, pitchIn * 0.38, 3.2, dt);
  P.roll = damp(P.roll, rollIn * 0.85, 3.6, dt);
  P.course += yawIn * 0.28 * dt;

  // Fuel & flameout.
  P.fuel = Math.max(0, P.fuel - dt * (0.0022 + P.throttle * 0.0038));
  const power = P.fuel > 0 ? P.throttle : 0;

  // Speed.
  const acc = power * A.accel - 1.6 - Math.sin(P.pitch) * 7.5 - P.speed * 0.02;
  P.speed = Math.max(0, Math.min(A.maxSpeed * 1.12, P.speed + acc * dt));

  // Stall.
  const stallSpd = A.stall * (1 - P.flaps * 0.006);
  P.stall = P.speed < stallSpd;
  if (P.stall) {
    P.pitch = Math.max(-0.55, P.pitch - dt * 0.5);
    P.roll += (Math.random() - 0.5) * dt * 1.1;
  }

  // Banked turn.
  const turnRate = (0.5 + P.speed * 0.011) * (P.stall ? 0.45 : 1);
  P.course += P.roll * turnRate * dt;

  // Airframe stress.
  if (Math.abs(P.roll) > 1.05 && P.speed > A.maxSpeed * 0.85) {
    P.airframe = Math.max(0, P.airframe - dt * 2.5);
  }

  // Move.
  const cp = Math.cos(P.pitch), sp = Math.sin(P.pitch);
  const fx = Math.cos(P.course) * cp, fy = sp, fz = Math.sin(P.course) * cp;
  const windX = -s.wind * 0.28, windZ = s.wind * 0.1;
  P.x += (fx * P.speed + windX) * dt;
  P.y += fy * P.speed * dt - (P.stall ? 5.5 * dt : 0);
  P.z += (fz * P.speed + windZ) * dt;
  P.vy = dt > 0 ? (P.y - prev.y) / dt : 0;
  P.time += dt;

  audio.engine(power);

  // Ring crossing.
  const ring = gates[P.gateIdx];
  if (ring) {
    const nx = Math.cos(ring.course), nz = Math.sin(ring.course);
    const dPrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
    const dNow = (P.x - ring.x) * nx + (P.z - ring.z) * nz;
    if (dPrev < 0 && dNow >= 0) {
      const dx = P.x - ring.x, dy = P.y - ring.y, dz = P.z - ring.z;
      const radial = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - dNow * dNow));
      if (radial <= 26) passRing(ring);
      else if (radial <= 70) missRing(ring);
    }
  }

  // Ground contact.
  const gh = heightAt(P.x, P.z);
  if (P.y - gh <= 2.35) {
    const onStrip = Math.abs(P.x - RUNWAY.cx) <= RUNWAY.len / 2
      && Math.abs(P.z - RUNWAY.cz) <= RUNWAY.wid / 2 + 4;
    const courseDiff = Math.abs(angNorm(P.course - s.landCourse));
    const sink = -P.vy;
    if (onStrip && P.gearDown && sink < 6.5 && courseDiff < 0.35 && P.speed < 58) {
      const centre = Math.abs(P.z - RUNWAY.cz);
      let grade, pts;
      if (sink <= 2.0 && centre <= 3 && P.speed <= 42) { grade = 'S'; pts = 500; }
      else if (sink <= 3.2 && centre <= 6) { grade = 'A'; pts = 350; }
      else if (sink <= 4.6 && centre <= 10) { grade = 'B'; pts = 200; }
      else { grade = 'C'; pts = 100; }
      P.y = gh + 2.35;
      syncMesh();
      finishFlight(grade, pts, sink, centre);
      return;
    }
    if (!onStrip) return crash('You came down off the strip — the snowfields are unforgiving.');
    if (!P.gearDown) return crash('Skis up on touchdown — the airframe folded.');
    if (sink >= 6.5) return crash('You slammed into the ice far too hard.');
    if (courseDiff >= 0.35) return crash('Sideways on touchdown — the skis dug in and flipped you.');
    return crash('Too fast for the lake strip — you ran out of ice.');
  }

  syncMesh();
}

// ------------------------------------------------------------ final guidance

// Once every ring is resolved the approach takes over: the PAPI at the
// landing end is driven live from the glide deviation, the cockpit HUD gets
// localiser/glideslope diamonds, and a banner pins the final call. Shot
// staging pins its own banner and guidance, so this only runs live.
function updateFinalGuidance() {
  if (SHOT) return;
  banner = null;
  currentProj = null;
  if (!P || mode !== 'fly' || P.gateIdx < gates.length) return;
  const s = sortie();
  const thrX = s.landCourse === 0 ? RUNWAY.cx - RUNWAY.len / 2 : RUNWAY.cx + RUNWAY.len / 2;
  const dist = s.landCourse === 0 ? thrX - P.x : P.x - thrX;
  if (dist <= 0) return;
  const idealY = RUNWAY.y + 2.35 + dist * 0.0524; // 3° glide
  const dev = Math.max(-1, Math.min(1, (P.y - idealY) / 12));
  updatePAPI(world, s.landCourse === 0 ? 'a' : 'b', dev);
  currentProj = {
    loc: Math.max(-1, Math.min(1, (RUNWAY.cz - P.z) / 30)),
    glide: Math.max(-1, Math.min(1, dev * 1.6)),
    final: true,
  };
  if (dist < 750) {
    banner = { title: 'FINAL — FROZEN LAKE STRIP', sub: 'Follow the PAPI · two white, two red' };
  }
}

// ------------------------------------------------------------ cameras

const TITLE_ANG = -0.5, TITLE_R = 25, TITLE_H = 5, TITLE_LOOK = { x: 12, y: 5, z: 0 };
const RINGS_CAM_DIST = 25;

function orbitCamera(centre, ang, r, h, look) {
  camera.position.set(
    centre.x + Math.cos(ang) * r,
    centre.y + h,
    centre.z + Math.sin(ang) * r,
  );
  camera.lookAt(centre.x + look.x, centre.y + look.y, centre.z + look.z);
  camera.fov = 60;
  camera.updateProjectionMatrix();
}

function updateCamera(dt) {
  if (mode === 'menu') {
    const c = planeMesh.position;
    const ang = SHOT ? TITLE_ANG : TITLE_ANG + elapsed * 0.045;
    orbitCamera(c, ang, TITLE_R, TITLE_H, TITLE_LOOK);
    return;
  }
  if (mode === 'results' || mode === 'crashed') {
    const c = planeMesh.position;
    orbitCamera(c, 0.9, 108, 32, { x: 0, y: 4, z: 0 });
    return;
  }
  // fly
  const fh = fwdH(P.course);
  if (view === 'cockpit') {
    const cp = Math.cos(P.pitch), sp = Math.sin(P.pitch);
    const fx = Math.cos(P.course) * cp, fy = sp, fz = Math.sin(P.course) * cp;
    camera.position.set(P.x + fx * 2.8, P.y + 1.7 + fy * 2.8, P.z + fz * 2.8);
    camera.lookAt(P.x + fx * 120, P.y + fy * 120, P.z + fz * 120);
    camera.fov = 66;
  } else {
    const dist = SHOT === 'rings' ? RINGS_CAM_DIST : (aircraft().id === 'jeti2' ? 23 : 19.5);
    const desired = new THREE.Vector3(
      P.x - fh.x * dist, P.y + 4.2, P.z - fh.z * dist,
    );
    if (SHOT) camPos.copy(desired);
    else camPos.lerp(desired, 1 - Math.exp(-dt * 4.5));
    camera.position.copy(camPos);
    camera.lookAt(P.x + fh.x * 24, P.y + 1.5, P.z + fh.z * 24);
    camera.fov = 60;
  }
  camera.updateProjectionMatrix();
}

// ------------------------------------------------------------ HUD state

function projectToScreen(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  if (v.z > 1 || v.z < -1) return null;
  return { x: (v.x * 0.5 + 0.5) * 1280, y: (-v.y * 0.5 + 0.5) * 720 };
}

function buildSt() {
  const s = sortie();
  const ring = gates[P.gateIdx];
  let nextDist = null;
  if (ring) nextDist = Math.hypot(P.x - ring.x, P.y - ring.y, P.z - ring.z);
  return {
    sortieCode: s.code,
    sortieName: s.name,
    ringIdx: Math.min(P.gateIdx, gates.length),
    ringCount: gates.length,
    nextDist,
    score: P.score,
    combo: P.combo,
    time: P.time,
    windKt: s.wind,
    plane: {
      knots: Math.round(P.speed * 1.944),
      feet: Math.round(P.y * 3.281),
      courseDeg: ((P.course * 180 / Math.PI) % 360 + 360) % 360,
      pitchDeg: P.pitch * 180 / Math.PI,
      roll: P.roll,
      fuel: P.fuel,
      throttle: P.throttle,
      airframe: P.airframe,
      gearDown: P.gearDown,
      flaps: P.flaps,
    },
    lead: ring && view === 'chase' ? projectToScreen(ring.x, ring.y, ring.z) : null,
    stall: P.stall,
    banner,
    popup: popup ? { text: popup.text, a: Math.min(1, popup.t) } : null,
    message: !P.gearDown && P.gateIdx >= gates.length ? 'SKIS UP — PRESS G BEFORE LANDING' : null,
    map: {
      rings: gates.map((g) => ({ x: g.x, z: g.z, state: g.state })),
      planeX: P.x, planeZ: P.z,
      courseDeg: ((P.course * 180 / Math.PI) % 360 + 360) % 360,
    },
  };
}

function drawOverlay() {
  ctx.clearRect(0, 0, 1280, 720);
  if (mode === 'menu') {
    drawMenu(ctx, { selAircraft: sel.aircraft, selSortie: sel.sortie, sorties: SORTIES });
  } else if (mode === 'fly') {
    const st = buildSt();
    if (view === 'cockpit') drawCockpitHud(ctx, st, currentProj);
    else drawChaseHud(ctx, st);
    if (paused) drawPaused(ctx);
  } else if (mode === 'results') {
    drawResults(ctx, res);
  } else if (mode === 'crashed') {
    drawCrashed(ctx, res);
  }
}

// ------------------------------------------------------------ menu input

function handleMenuInput() {
  let click;
  while ((click = input.pollClick())) {
    audio.unlock();
    if (mode === 'menu') {
      for (const b of menuHitboxes()) {
        if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
          if (b.type === 'aircraft') {
            sel.aircraft = b.idx;
            setAircraft(sel.aircraft);
            parkOnStrip(RUNWAY.cx - RUNWAY.len / 2 + 60, 0.3);
          } else if (b.type === 'sortie') {
            sel.sortie = b.idx;
            loadWorld(sortie().lighting);
            setAircraft(sel.aircraft);
            parkOnStrip(RUNWAY.cx - RUNWAY.len / 2 + 60, 0.3);
          } else if (b.type === 'fly') {
            startSortie(sel.sortie);
          }
          break;
        }
      }
    } else if (mode === 'results' || mode === 'crashed') {
      resetToMenu();
    }
  }
  if (mode === 'menu') {
    if (input.take('Digit1')) { sel.aircraft = 0; setAircraft(0); parkOnStrip(RUNWAY.cx - RUNWAY.len / 2 + 60, 0.3); }
    if (input.take('Digit2')) { sel.aircraft = 1; setAircraft(1); parkOnStrip(RUNWAY.cx - RUNWAY.len / 2 + 60, 0.3); }
    if (input.take('Enter') || input.take('Space')) startSortie(sel.sortie);
  } else if ((mode === 'results' || mode === 'crashed')
    && (input.take('Enter') || input.take('Space'))) {
    resetToMenu();
  }
  if (mode === 'fly' && (input.take('KeyP') || input.take('Escape'))) {
    paused = !paused;
  }
}

// ------------------------------------------------------------ shot staging

function stageShot(name) {
  sel = { aircraft: 0, sortie: 0 };
  const s = SORTIES[0];
  if (name === 'title') {
    loadWorld('alpenglow');
    setAircraft(0);
    parkOnStrip(RUNWAY.cx - RUNWAY.len / 2 + 60, 0.3);
    mode = 'menu';
  } else if (name === 'rings') {
    loadWorld('alpenglow');
    gates = buildGates(world, s.rings);
    gates[0].setState('passed');
    gates[1].setState('passed');
    gates[0].group.visible = false;
    gates[1].group.visible = false;
    gates[2].setState('next');
    setAircraft(0);
    P = makeFlightState();
    const r = gates[2];
    P.x = r.x - Math.cos(r.course) * 380;
    P.z = r.z - Math.sin(r.course) * 380;
    P.y = r.y + 6;
    P.course = r.course;
    P.roll = -0.35;
    P.pitch = 0.03;
    P.speed = 41;
    P.throttle = 0.72;
    P.fuel = 0.8;
    P.gateIdx = 2;
    P.score = 675;
    P.combo = 2;
    P.maxCombo = 2;
    view = 'chase';
    mode = 'fly';
    syncMesh();
    const fh = fwdH(P.course);
    camPos.set(P.x - fh.x * RINGS_CAM_DIST, P.y + 4.2, P.z - fh.z * RINGS_CAM_DIST);
  } else if (name === 'cockpit') {
    loadWorld('alpenglow');
    gates = buildGates(world, s.rings);
    gates.forEach((g) => { g.setState('passed'); g.group.visible = false; });
    setAircraft(0);
    P = makeFlightState();
    P.x = RUNWAY.cx - RUNWAY.len / 2 - 285;
    P.y = RUNWAY.y + 19;
    P.z = RUNWAY.cz + 12;
    P.course = 0.02;
    P.pitch = -0.04;
    P.speed = 34;
    P.throttle = 0.38;
    P.fuel = 0.45;
    P.gearDown = true;
    P.flaps = 15;
    P.gateIdx = gates.length;
    P.score = 1275;
    P.hits = gates.length;
    view = 'cockpit';
    banner = { title: 'FINAL — FROZEN LAKE STRIP', sub: 'Follow the PAPI · two white, two red' };
    currentProj = { loc: 0.1, glide: 0.04, final: true };
    mode = 'fly';
    syncMesh();
    updatePAPI(world, 'a', 0);
  } else if (name === 'complete') {
    loadWorld('alpenglow');
    setAircraft(0);
    parkOnStrip(RUNWAY.cx + 150, 0);
    res = {
      grade: 'S', time: '2:47', ringsHit: 6, ringsTotal: 6, maxCombo: 4,
      landing: 'S', sink: '-2.0 m/s', centre: '1.8 m', fuelLeft: '41%',
      breakdown: { rings: 1050, combo: 225, landing: 500, fuel: 82, time: 0 },
      total: 1857, score: 1857,
    };
    mode = 'results';
  }
}

// ------------------------------------------------------------ main loop

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0005, (now - last) / 1000));
  last = now;
  elapsed += dt;

  if (!SHOT) {
    if (mode === 'fly' && !paused && P) stepFlight(dt);
    handleMenuInput();
    updateFinalGuidance();
  }
  if (popup) {
    popup.t -= dt * 0.75;
    if (popup.t <= 0) popup = null;
  }

  // Prop / burner animation + ground shadow.
  if (planeMesh) {
    if (parts.blade) {
      const rpm = mode === 'fly' && P ? 5 + P.throttle * 46 : 2.5;
      parts.blade.rotation.x += dt * rpm;
      if (parts.disc) parts.disc.material.opacity = mode === 'fly' ? 0.08 + (P ? P.throttle * 0.1 : 0) : 0.05;
    }
    if (parts.burner) {
      const flick = 0.75 + Math.random() * 0.35;
      parts.burner.material.opacity = mode === 'fly' && P ? (0.25 + P.throttle * 0.65) * flick : 0.15;
      if (parts.burnerCore) parts.burnerCore.material.opacity = parts.burner.material.opacity;
    }
    shadowDisc.position.set(
      planeMesh.position.x,
      heightAt(planeMesh.position.x, planeMesh.position.z) + 0.25,
      planeMesh.position.z,
    );
    const alt = planeMesh.position.y - heightAt(planeMesh.position.x, planeMesh.position.z);
    const sc = Math.max(0.35, 1 - alt / 320);
    shadowDisc.scale.set(sc, sc, sc);
    shadowDisc.material.opacity = 0.3 * sc;
  }

  if (world) world.update(dt, planeMesh ? planeMesh.position : { x: 0, y: 400, z: 0 });
  updateCamera(dt);
  renderer.render(scene, camera);
  drawOverlay();
  input.endFrame();
}

// ------------------------------------------------------------ boot

if (SHOT) stageShot(SHOT);
else resetToMenu();
const boot = document.getElementById('boot');
if (boot) boot.style.display = 'none';
requestAnimationFrame(frame);
