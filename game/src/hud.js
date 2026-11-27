// hud.js — SNOWPEAK RUN cockpit instruments, drawn on the 2D overlay canvas.
// Visual language: deep alpine-blue glass, ice-white text, rescue-orange
// accents. Two layouts: a chase HUD (dials + cards) and a cockpit HUD
// (slim pillars + a lit dashboard band).

const COL = {
  panel: 'rgba(8,18,34,0.88)',
  panelSoft: 'rgba(8,18,34,0.72)',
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
const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, r = 10) {
  ctx.fillStyle = COL.panel;
  ctx.strokeStyle = COL.edge;
  ctx.lineWidth = 1.2;
  rr(ctx, x, y, w, h, r);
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
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}
function pad(n, w) {
  return String(Math.max(0, Math.round(n))).padStart(w, '0');
}
function bar(ctx, x, y, w, frac, color) {
  ctx.fillStyle = 'rgba(150,200,255,0.14)';
  ctx.fillRect(x, y, w, 7);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 7);
}
function chip(ctx, x, y, w, text, on, color = COL.good) {
  ctx.fillStyle = on ? 'rgba(58,224,139,0.14)' : 'rgba(255,83,71,0.13)';
  ctx.strokeStyle = on ? color : COL.bad;
  ctx.lineWidth = 1;
  rr(ctx, x, y, w, 25, 6);
  ctx.fill(); ctx.stroke();
  label(ctx, x + w / 2, y + 17, text, 10.5, on ? color : COL.bad, 'center', 700);
}

// ------------------------------------------------------------ compass

function compass(ctx, cx, y, courseDeg, w = 340) {
  panel(ctx, cx - w / 2, y, w, 42, 8);
  const x0 = cx - w / 2 + 12, x1 = cx + w / 2 - 12;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y, x1 - x0, 42); ctx.clip();
  const pxPerDeg = 2.4;
  const base = Math.round(courseDeg / 5) * 5;
  for (let d = -60; d <= 60; d += 5) {
    const hdg = ((base + d) % 360 + 360) % 360;
    const x = cx + d * pxPerDeg;
    if (x < x0 || x > x1) continue;
    const major = hdg % 30 === 0;
    ctx.strokeStyle = major ? COL.acc : COL.edgeDim;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y + 28); ctx.lineTo(x, y + (major ? 15 : 21)); ctx.stroke();
    if (major) {
      const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
      label(ctx, x, y + 12, names[hdg] || pad(hdg / 10, 2), 10, COL.txt, 'center', 700);
    }
  }
  ctx.restore();
  ctx.fillStyle = COL.acc;
  ctx.beginPath();
  ctx.moveTo(cx - 6, y + 42); ctx.lineTo(cx + 6, y + 42); ctx.lineTo(cx, y + 35);
  ctx.closePath(); ctx.fill();
  // HDG readout on its own dark chip under the strip — never clipped.
  panel(ctx, cx - 49, y + 48, 98, 22, 6);
  label(ctx, cx, y + 63, `HDG ${pad(courseDeg, 3)}°`, 12, COL.acc, 'center', 700);
}

// ------------------------------------------------------------ dials

function dial(ctx, cx, cy, r, value, maxV, labelVals, valueText, unitText, warn) {
  ctx.fillStyle = COL.panel;
  ctx.strokeStyle = COL.edge;
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
  const a0 = Math.PI * 0.75, sweep = Math.PI * 1.5;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (i / 10) * sweep;
    const c = Math.cos(a), s = Math.sin(a);
    ctx.strokeStyle = i % 5 === 0 ? COL.acc : COL.edgeDim;
    ctx.beginPath();
    ctx.moveTo(cx + c * (r - 9), cy + s * (r - 9));
    ctx.lineTo(cx + c * (r - 3), cy + s * (r - 3));
    ctx.stroke();
  }
  // Tick labels — the max value is deliberately skipped so its label can
  // never collide with the digital readout at the dial's lower right.
  for (const v of labelVals) {
    const a = a0 + (v / maxV) * sweep;
    const c = Math.cos(a), s = Math.sin(a);
    label(ctx, cx + c * (r - 21), cy + s * (r - 21) + 3.5, String(v), 9.5, COL.dim, 'center', 700);
  }
  const a = a0 + Math.max(0, Math.min(1, value / maxV)) * sweep;
  ctx.strokeStyle = warn ? COL.bad : COL.txt;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * 8, cy - Math.sin(a) * 8);
  ctx.lineTo(cx + Math.cos(a) * (r - 15), cy + Math.sin(a) * (r - 15));
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.fillStyle = COL.acc;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, TAU); ctx.fill();
  num(ctx, cx, cy + r * 0.55, valueText, 20, warn ? COL.bad : COL.txt);
  label(ctx, cx, cy + r * 0.82, unitText, 8.5, COL.faint, 'center', 700);
}

// ------------------------------------------------------------ minimap

const MAP_WORLD = 2800;
export function drawMinimap(ctx, x, y, w, h, map, title) {
  panel(ctx, x, y, w, h);
  label(ctx, x + 14, y + 21, title, 10.5, COL.acc, 'left', 700);
  const mx = x + 12, my = y + 30, mw = w - 24, mh = h - 42;
  const sx = (wx) => mx + (wx + MAP_WORLD) / (MAP_WORLD * 2) * mw;
  const sz = (wz) => my + (wz + MAP_WORLD) / (MAP_WORLD * 2) * mh;
  // Valley walls.
  ctx.strokeStyle = COL.edgeDim;
  ctx.lineWidth = 1;
  ctx.strokeRect(sx(-1250), my + 4, sx(1250) - sx(-1250), mh - 8);
  // Frozen lake + strip.
  ctx.fillStyle = 'rgba(160,220,240,0.35)';
  ctx.beginPath();
  ctx.ellipse(sx(0), sz(620), (350 / MAP_WORLD) * mw * 0.5 + 6, (130 / MAP_WORLD) * mh * 0.5 + 3, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = COL.txt;
  ctx.beginPath(); ctx.moveTo(sx(-320), sz(620)); ctx.lineTo(sx(320), sz(620)); ctx.stroke();
  // Passes.
  ctx.fillStyle = COL.amber;
  for (const p of [[-1050, -500], [1150, 350]]) {
    ctx.beginPath(); ctx.arc(sx(p[0]), sz(p[1]), 3, 0, TAU); ctx.fill();
  }
  // Village.
  ctx.fillStyle = COL.dim;
  ctx.fillRect(sx(-260) - 3, sz(430) - 3, 6, 6);
  // Rings.
  if (map) {
    for (const r of map.rings) {
      ctx.fillStyle = r.state === 'passed' ? COL.good
        : r.state === 'missed' ? COL.bad
        : r.state === 'next' ? COL.acc : COL.faint;
      ctx.beginPath(); ctx.arc(sx(r.x), sz(r.z), r.state === 'next' ? 3.6 : 2.6, 0, TAU); ctx.fill();
    }
    // Plane dot + heading tick.
    const px = sx(map.planeX), py = sz(map.planeZ);
    const hd = (map.courseDeg || 0) * Math.PI / 180;
    ctx.strokeStyle = COL.acc;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(hd) * 10, py + Math.sin(hd) * 10); ctx.stroke();
    ctx.fillStyle = COL.acc;
    ctx.beginPath(); ctx.arc(px, py, 3.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = COL.txt;
    ctx.beginPath(); ctx.arc(px, py, 5.4, 0, TAU); ctx.stroke();
  }
}

// ------------------------------------------------------------ shared bits

function bannerDraw(ctx, st) {
  if (!st.banner) return;
  panel(ctx, 380, 88, 520, 56, 10);
  label(ctx, 640, 113, st.banner.title, 16.5, COL.txt, 'center', 800);
  label(ctx, 640, 133, st.banner.sub, 11.5, COL.dim, 'center', 600);
}
function reticle(ctx, cx, cy) {
  ctx.strokeStyle = COL.acc;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, 15, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 19, cy);
  ctx.moveTo(cx + 19, cy); ctx.lineTo(cx + 26, cy);
  ctx.moveTo(cx, cy - 26); ctx.lineTo(cx, cy - 19);
  ctx.moveTo(cx, cy + 19); ctx.lineTo(cx, cy + 26);
  ctx.stroke();
  ctx.lineWidth = 1.2;
}
function leadMarker(ctx, st) {
  if (!st.lead) return;
  const { x, y } = st.lead;
  ctx.strokeStyle = COL.acc;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x, y - 9); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 9, y);
  ctx.closePath(); ctx.stroke();
  ctx.lineWidth = 1.2;
}
function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${pad(s, 2)}`;
}

// ------------------------------------------------------------ chase HUD

export function drawChaseHud(ctx, st) {
  const p = st.plane;
  compass(ctx, 640, 14, p.courseDeg);

  // Sortie / ring card.
  panel(ctx, 16, 14, 264, 66);
  label(ctx, 32, 38, `${st.sortieCode} · ${st.sortieName}`, 13, COL.txt, 'left', 700);
  label(ctx, 32, 62,
    st.nextDist != null ? `RINGS ${st.ringIdx}/${st.ringCount} · NEXT ${Math.round(st.nextDist)} M`
                        : `RINGS ${st.ringIdx}/${st.ringCount} · FINAL — LAND`,
    11.5, COL.acc, 'left', 700);

  // Score card.
  panel(ctx, 1000, 14, 264, 66);
  label(ctx, 1248, 38, `SCORE ${pad(st.score, 6)}`, 13, COL.txt, 'right', 700);
  label(ctx, 1248, 62, st.combo > 1 ? `COMBO ×${st.combo} · ${fmtTime(st.time)}` : fmtTime(st.time),
    11.5, COL.acc, 'right', 700);

  // Dials.
  dial(ctx, 108, 300, 63, p.knots, 180, [0, 30, 60, 90, 120, 150], pad(p.knots, 3), 'KNOTS', p.knots < 30);
  dial(ctx, 1172, 300, 63, p.feet, 6000, [0, 1000, 2000, 3000, 4000, 5000], pad(p.feet, 4), 'FEET MSL', false);

  reticle(ctx, 640, 330);
  leadMarker(ctx, st);

  if (st.stall) {
    label(ctx, 640, 252, '— STALL —', 21, COL.bad, 'center', 800);
  }
  if (st.popup) {
    ctx.globalAlpha = Math.max(0, Math.min(1, st.popup.a));
    label(ctx, 640, 428, st.popup.text, 24, COL.acc, 'center', 800);
    ctx.globalAlpha = 1;
  }
  bannerDraw(ctx, st);
  if (st.message) label(ctx, 640, 636, st.message, 13, COL.amber, 'center', 700);

  // Bars.
  panel(ctx, 16, 592, 252, 112);
  label(ctx, 32, 616, 'FUEL', 10, COL.dim, 'left', 700);
  bar(ctx, 96, 609, 156, p.fuel, p.fuel < 0.25 ? COL.bad : COL.good);
  label(ctx, 32, 642, 'THROTTLE', 10, COL.dim, 'left', 700);
  bar(ctx, 96, 635, 156, p.throttle, COL.acc);
  label(ctx, 32, 668, 'AIRFRAME', 10, COL.dim, 'left', 700);
  bar(ctx, 96, 661, 156, p.airframe / 100, p.airframe < 40 ? COL.bad : COL.dim);
  label(ctx, 32, 692, `WIND ${st.windKt} KT`, 10, COL.faint, 'left', 700);

  // Chips.
  chip(ctx, 452, 676, 118, p.gearDown ? 'SKIS DOWN' : 'SKIS UP', p.gearDown);
  chip(ctx, 582, 676, 96, `FLAPS ${p.flaps}°`, p.flaps > 0, COL.amber);
  chip(ctx, 690, 676, 118, st.nextDist != null ? 'TO RING' : 'TO STRIP', true, COL.acc);

  drawMinimap(ctx, 1052, 512, 212, 192, st.map, 'VALLEY SECTOR');
}

// ------------------------------------------------------------ cockpit HUD

export function drawCockpitHud(ctx, st, proj) {
  const p = st.plane;

  // Slim airframe pillars + top corners.
  ctx.fillStyle = COL.panel;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(158, 0); ctx.lineTo(112, 470); ctx.lineTo(0, 470);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1280, 0); ctx.lineTo(1122, 0); ctx.lineTo(1168, 470); ctx.lineTo(1280, 470);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = COL.edge;
  ctx.beginPath(); ctx.moveTo(158, 0); ctx.lineTo(112, 470); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1122, 0); ctx.lineTo(1168, 470); ctx.stroke();
  label(ctx, 42, 44, 'SKU', 12, COL.faint, 'left', 800);
  label(ctx, 1238, 44, 'RSC', 12, COL.faint, 'right', 800);

  compass(ctx, 640, 16, p.courseDeg, 300);
  bannerDraw(ctx, st);

  // Pitch ladder + reticle, rolled with the aircraft.
  ctx.save();
  ctx.translate(640, 296);
  ctx.rotate(-p.roll);
  ctx.strokeStyle = 'rgba(238,246,255,0.55)';
  ctx.lineWidth = 1.4;
  const pitchPx = (p.pitchDeg || 0) * 3.2;
  for (const d of [-10, -5, 5, 10]) {
    const y = d * 3.2 + pitchPx;
    if (Math.abs(y) > 120) continue;
    const wdt = d % 10 === 0 ? 64 : 40;
    ctx.beginPath(); ctx.moveTo(-wdt, y); ctx.lineTo(-22, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(22, y); ctx.lineTo(wdt, y); ctx.stroke();
    label(ctx, -wdt - 8, y + 4, String(Math.abs(d)), 9.5, COL.dim, 'right', 600);
    label(ctx, wdt + 8, y + 4, String(Math.abs(d)), 9.5, COL.dim, 'left', 600);
  }
  ctx.restore();
  reticle(ctx, 640, 296);

  // Localiser / glideslope diamonds on final.
  if (proj && proj.final) {
    ctx.strokeStyle = COL.acc;
    ctx.lineWidth = 1.8;
    const lx = 640 + proj.loc * 92;
    ctx.beginPath();
    ctx.moveTo(lx, 296 - 10); ctx.lineTo(lx + 8, 296); ctx.lineTo(lx, 296 + 10); ctx.lineTo(lx - 8, 296);
    ctx.closePath(); ctx.stroke();
    const gy = 296 + proj.glide * 66;
    ctx.beginPath();
    ctx.moveTo(756, gy - 8); ctx.lineTo(764, gy); ctx.lineTo(756, gy + 8); ctx.lineTo(748, gy);
    ctx.closePath(); ctx.stroke();
    ctx.lineWidth = 1.2;
    label(ctx, 640, 352, 'ILS · LAKE STRIP', 10.5, COL.acc, 'center', 700);
  }
  if (st.stall) label(ctx, 640, 210, '— STALL —', 20, COL.bad, 'center', 800);
  if (st.message) label(ctx, 640, 448, st.message, 13, COL.amber, 'center', 700);

  // Dashboard band.
  ctx.fillStyle = COL.panel;
  ctx.fillRect(0, 470, 1280, 250);
  ctx.strokeStyle = COL.edge;
  ctx.beginPath(); ctx.moveTo(0, 470); ctx.lineTo(1280, 470); ctx.stroke();

  drawMinimap(ctx, 24, 486, 296, 218, st.map, 'VALLEY NAV');

  // Attitude panel.
  panel(ctx, 344, 486, 372, 218);
  label(ctx, 530, 508, 'ATTITUDE', 10.5, COL.acc, 'center', 700);
  const bx = 530, by = 592, br = 62;
  ctx.save();
  ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.clip();
  ctx.translate(bx, by);
  ctx.rotate(-p.roll);
  const po = (p.pitchDeg || 0) * 2.4;
  ctx.fillStyle = '#33507a';
  ctx.fillRect(-br - 4, -br - 4 + po, (br + 4) * 2, br + 4 - po + 60);
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(-br - 4, po, (br + 4) * 2, br + 4);
  ctx.strokeStyle = COL.amber;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-br - 4, po); ctx.lineTo(br + 4, po); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = COL.edge;
  ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.stroke();
  ctx.strokeStyle = COL.acc;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(bx - 26, by); ctx.lineTo(bx - 8, by); ctx.lineTo(bx, by + 6); ctx.lineTo(bx + 8, by); ctx.lineTo(bx + 26, by); ctx.stroke();
  ctx.lineWidth = 1.2;
  num(ctx, 396, 690, `${pad(p.knots, 3)} KT`, 16, COL.txt, 'center');
  num(ctx, 664, 690, `${pad(p.feet, 4)} FT`, 16, COL.txt, 'center');

  // Engine / fuel panel.
  panel(ctx, 740, 486, 516, 218);
  label(ctx, 764, 512, 'ENGINE · FUEL · SYSTEMS', 10.5, COL.acc, 'left', 700);
  label(ctx, 764, 548, 'THROTTLE', 10, COL.dim, 'left', 700);
  bar(ctx, 852, 541, 250, p.throttle, COL.acc);
  num(ctx, 1232, 550, `${Math.round(p.throttle * 100)}%`, 14, COL.txt, 'right');
  label(ctx, 764, 582, 'FUEL', 10, COL.dim, 'left', 700);
  bar(ctx, 852, 575, 250, p.fuel, p.fuel < 0.25 ? COL.bad : COL.good);
  num(ctx, 1232, 584, `${Math.round(p.fuel * 100)}%`, 14, COL.txt, 'right');
  label(ctx, 764, 616, 'AIRFRAME', 10, COL.dim, 'left', 700);
  bar(ctx, 852, 609, 250, p.airframe / 100, p.airframe < 40 ? COL.bad : COL.dim);
  num(ctx, 1232, 618, `${Math.round(p.airframe)}%`, 14, COL.txt, 'right');
  chip(ctx, 764, 648, 130, p.gearDown ? 'SKIS DOWN' : 'SKIS UP', p.gearDown);
  chip(ctx, 910, 648, 110, `FLAPS ${p.flaps}°`, p.flaps > 0, COL.amber);
  chip(ctx, 1036, 648, 130, `WIND ${st.windKt} KT`, true, COL.acc);
  label(ctx, 1232, 690, fmtTime(st.time), 12, COL.faint, 'right', 700);
}
