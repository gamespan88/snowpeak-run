// screens.js — SNOWPEAK RUN menu, results, crashed and paused screens.
// The menu layout constants live here and are shared verbatim with
// menuHitboxes(), so what is drawn is exactly what is clickable.

import { AIRCRAFT } from './plane.js';

const COL = {
  panel: 'rgba(8,18,34,0.90)',
  panelSoft: 'rgba(8,18,34,0.78)',
  edge: 'rgba(150,200,255,0.42)',
  edgeDim: 'rgba(150,200,255,0.18)',
  txt: '#eef6ff',
  dim: '#9db8d6',
  faint: '#6d87a5',
  acc: '#ff8c3a',
  amber: '#ffc46b',
  good: '#3ae08b',
  bad: '#ff5347',
};

export const MENU = {
  panel: { x: 36, y: 36, w: 436, h: 648 },
  innerX: 56, innerW: 396,
  acY: 188, acH: 92, acGap: 12,
  soY: 424, soH: 52, soGap: 8,
  flyY: 612, flyH: 52,
  card: { x: 880, y: 48, w: 364, h: 216 },
};

function panel(ctx, x, y, w, h, r = 10, fill = COL.panel) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = COL.edge;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}
function label(ctx, x, y, text, size, color, align = 'left', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}
function num(ctx, x, y, text, size, color, align = 'center') {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px Consolas, "SF Mono", monospace`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}
function kt(ms) { return Math.round(ms * 1.944); }

// ------------------------------------------------------------ menu

export function menuHitboxes() {
  const boxes = [];
  AIRCRAFT.forEach((a, i) => {
    boxes.push({
      type: 'aircraft', idx: i,
      x: MENU.innerX, y: MENU.acY + i * (MENU.acH + MENU.acGap),
      w: MENU.innerW, h: MENU.acH,
    });
  });
  for (let i = 0; i < 3; i++) {
    boxes.push({
      type: 'sortie', idx: i,
      x: MENU.innerX, y: MENU.soY + i * (MENU.soH + MENU.soGap),
      w: MENU.innerW, h: MENU.soH,
    });
  }
  boxes.push({ type: 'fly', x: MENU.innerX, y: MENU.flyY, w: MENU.innerW, h: MENU.flyH });
  return boxes;
}

export function drawMenu(ctx, st) {
  // Soft veil so the panel reads over the bright snowfield.
  const grad = ctx.createLinearGradient(0, 0, 760, 0);
  grad.addColorStop(0, 'rgba(5,10,20,0.55)');
  grad.addColorStop(1, 'rgba(5,10,20,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 760, 720);

  const P = MENU.panel;
  panel(ctx, P.x, P.y, P.w, P.h, 14);
  label(ctx, MENU.innerX, 96, 'SNOWPEAK RUN', 39, COL.txt, 'left', 800);
  ctx.fillStyle = COL.acc;
  ctx.fillRect(MENU.innerX, 110, 150, 4);
  label(ctx, MENU.innerX, 136, 'ALPINE RESCUE FLYING · DAWN PATROL', 11.5, COL.dim, 'left', 700);

  label(ctx, MENU.innerX, 176, 'AIRCRAFT', 11, COL.acc, 'left', 800);
  AIRCRAFT.forEach((a, i) => {
    const y = MENU.acY + i * (MENU.acH + MENU.acGap);
    const sel = st.selAircraft === i;
    ctx.fillStyle = sel ? 'rgba(255,140,58,0.13)' : COL.panelSoft;
    ctx.strokeStyle = sel ? COL.acc : COL.edgeDim;
    ctx.lineWidth = sel ? 2 : 1;
    ctx.beginPath(); ctx.roundRect(MENU.innerX, y, MENU.innerW, MENU.acH, 10); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1.2;
    label(ctx, MENU.innerX + 16, y + 30, a.name, 17, COL.txt, 'left', 800);
    label(ctx, MENU.innerX + 16, y + 52, a.kind, 11.5, COL.dim, 'left', 600);
    label(ctx, MENU.innerX + 16, y + 74,
      `MAX ${kt(a.maxSpeed)} KT · STALL ${kt(a.stall)} KT`, 11, sel ? COL.amber : COL.faint, 'left', 700);
    if (sel) label(ctx, MENU.innerX + MENU.innerW - 16, y + 30, '▸ READY', 11, COL.acc, 'right', 800);
  });

  label(ctx, MENU.innerX, 412, 'SORTIE', 11, COL.acc, 'left', 800);
  st.sorties.forEach((s, i) => {
    const y = MENU.soY + i * (MENU.soH + MENU.soGap);
    const sel = st.selSortie === i;
    ctx.fillStyle = sel ? 'rgba(255,140,58,0.13)' : COL.panelSoft;
    ctx.strokeStyle = sel ? COL.acc : COL.edgeDim;
    ctx.lineWidth = sel ? 2 : 1;
    ctx.beginPath(); ctx.roundRect(MENU.innerX, y, MENU.innerW, MENU.soH, 8); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1.2;
    label(ctx, MENU.innerX + 16, y + 22, `${s.code} · ${s.name}`, 14.5, COL.txt, 'left', 700);
    label(ctx, MENU.innerX + 16, y + 42,
      `${s.rings.length} RINGS · ${s.lighting.toUpperCase()} · LAND ${s.landCourse === 0 ? '→ EAST' : '→ WEST'}`,
      10.5, COL.dim, 'left', 600);
  });

  // FLY button.
  ctx.fillStyle = COL.acc;
  ctx.beginPath(); ctx.roundRect(MENU.innerX, MENU.flyY, MENU.innerW, MENU.flyH, 10); ctx.fill();
  label(ctx, MENU.innerX + MENU.innerW / 2, MENU.flyY + 35, 'FLY ▸', 19, '#1a0e02', 'center', 800);

  // Flight manual card (lines kept short enough for the 364 px card).
  const C = MENU.card;
  panel(ctx, C.x, C.y, C.w, C.h, 12);
  label(ctx, C.x + 22, C.y + 32, 'FLIGHT MANUAL', 12, COL.acc, 'left', 800);
  const lines = [
    'W/S throttle · ↑↓ pitch · ←→ bank',
    'A/D rudder · G skis · F flaps · C cam',
    'Gold rings first, then land the lake:',
    '2 white 2 red PAPI = on the glide.',
    'Skis down, sink gentle, centre line.',
  ];
  lines.forEach((ln, i) => {
    label(ctx, C.x + 22, C.y + 64 + i * 26, ln, 11.5, i < 2 ? COL.txt : COL.dim, 'left', 600);
  });
  label(ctx, C.x + 22, C.y + 64 + 5 * 26, 'Combo streaks multiply ring points.', 11.5, COL.amber, 'left', 700);
}

// ------------------------------------------------------------ results

function row(ctx, y, name, value, color = COL.txt) {
  label(ctx, 428, y, name, 12.5, COL.dim, 'left', 600);
  label(ctx, 852, y, value, 12.5, color, 'right', 700);
}

export function drawResults(ctx, res) {
  ctx.fillStyle = 'rgba(4,10,20,0.42)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 372, 78, 536, 564, 14);
  label(ctx, 640, 118, 'SORTIE COMPLETE', 12, COL.acc, 'center', 800);

  // Grade ring.
  ctx.strokeStyle = COL.acc;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(640, 178, 44, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.2;
  label(ctx, 640, 196, res.grade, 42, COL.txt, 'center', 800);

  let y = 262;
  row(ctx, y, 'TIME', res.time); y += 30;
  row(ctx, y, 'RINGS', `${res.ringsHit} / ${res.ringsTotal}`); y += 30;
  row(ctx, y, 'MAX COMBO', `×${res.maxCombo}`); y += 30;
  row(ctx, y, 'LANDING', res.landing, COL.amber); y += 30;
  row(ctx, y, 'SINK RATE', res.sink); y += 30;
  row(ctx, y, 'CENTRELINE', res.centre); y += 30;
  row(ctx, y, 'FUEL LEFT', res.fuelLeft); y += 38;

  ctx.strokeStyle = COL.edgeDim;
  ctx.beginPath(); ctx.moveTo(428, y - 24); ctx.lineTo(852, y - 24); ctx.stroke();
  row(ctx, y, 'RING POINTS', String(res.breakdown.rings)); y += 27;
  row(ctx, y, 'COMBO BONUS', String(res.breakdown.combo)); y += 27;
  row(ctx, y, 'LANDING BONUS', String(res.breakdown.landing)); y += 27;
  row(ctx, y, 'FUEL BONUS', String(res.breakdown.fuel)); y += 27;
  row(ctx, y, 'TIME BONUS', String(res.breakdown.time)); y += 42;

  label(ctx, 428, y, 'TOTAL', 15, COL.txt, 'left', 800);
  num(ctx, 852, y, String(res.total), 24, COL.acc, 'right');
  label(ctx, 640, 622, 'Click or press Enter for the hangar', 11, COL.faint, 'center', 600);
}

// ------------------------------------------------------------ crashed / paused

export function drawCrashed(ctx, res) {
  ctx.fillStyle = 'rgba(24,4,4,0.5)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 390, 218, 500, 264, 14);
  label(ctx, 640, 282, 'AIRCRAFT DOWN', 26, COL.bad, 'center', 800);
  label(ctx, 640, 322, res.reason, 13.5, COL.txt, 'center', 600);
  label(ctx, 640, 366, `SCORE ${res.score}`, 15, COL.amber, 'center', 700);
  label(ctx, 640, 442, 'Click or press Enter for the hangar', 11.5, COL.faint, 'center', 600);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4,10,20,0.45)';
  ctx.fillRect(0, 0, 1280, 720);
  label(ctx, 640, 356, 'PAUSED', 30, COL.txt, 'center', 800);
  label(ctx, 640, 388, 'Press P or Esc to resume', 12.5, COL.dim, 'center', 600);
}
