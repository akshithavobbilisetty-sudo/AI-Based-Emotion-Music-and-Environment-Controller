/**
 * simulation.js — Canvas-based 2D traffic junction renderer
 * Draws the junction, roads, vehicles, and signals.
 */

const canvas = document.getElementById('sim-canvas');
const ctx = canvas.getContext('2d');

// ── Sizing ──
function resizeCanvas() {
  const container = canvas.parentElement;
  const size = Math.min(container.clientWidth, container.clientHeight) - 32;
  canvas.width = size;
  canvas.height = size;
}
resizeCanvas();
window.addEventListener('resize', () => { resizeCanvas(); });

// ── Color palette (matches CSS vars) ──
const C = {
  bg:        '#080a0d',
  road:      '#141820',
  roadLine:  '#1e2530',
  junction:  '#0f1318',
  curb:      '#0d1016',
  sidewalk:  '#0c0f14',
  lane:      '#1a2030',
  accent:    '#00e5a0',
  red:       '#ff3b3b',
  yellow:    '#ffc300',
  green:     '#00e5a0',
  emergency: '#ff006e',
  text:      '#5a6a7a',

  // Vehicle colors by type
  car: {
    body: ['#2563eb', '#7c3aed', '#0891b2', '#0f766e', '#b45309'],
    roof: ['#1d4ed8', '#6d28d9', '#0e7490', '#0f766e', '#92400e'],
  },
  bike: {
    body: ['#dc2626', '#ea580c', '#ca8a04', '#16a34a'],
  },
  auto: {
    body: ['#854d0e', '#713f12', '#78350f'],
  },
  ambulance: { body: ['#f8fafc'], roof: ['#e2e8f0'] },
  police:    { body: ['#1e3a5f'], roof: ['#1e3a5f'] },
};

// Assign consistent color per vehicle ID
const vehicleColors = {};
function getVehicleColor(v) {
  if (!vehicleColors[v.id]) {
    if (v.is_emergency) {
      vehicleColors[v.id] = v.type === 'ambulance' ? '#f8fafc' : '#1e3a5f';
    } else {
      const arr = C[v.type]?.body || ['#666'];
      vehicleColors[v.id] = arr[v.id % arr.length];
    }
  }
  return vehicleColors[v.id];
}

// ── Junction geometry ──
// All coordinates are 0–1 fractions, mapped to canvas at draw time.
function S(n) { return n * canvas.width; }  // scale

const ROAD_W = 0.22;   // road width (fraction of canvas)
const JUNCTION = { x: 0.5, y: 0.5, w: ROAD_W, h: ROAD_W };

// Vehicle dimensions (fraction)
const V_DIMS = {
  car:       { w: 0.038, h: 0.022 },
  bike:      { w: 0.022, h: 0.013 },
  auto:      { w: 0.030, h: 0.020 },
  ambulance: { w: 0.042, h: 0.024 },
  police:    { w: 0.040, h: 0.022 },
};

/** Map a vehicle's position (0–1) along an approach to canvas XY */
function vehicleXY(v) {
  const rw = ROAD_W / 2;
  const LANE_OFFSET = 0.035; // offset from road center for direction of travel

  // position=0: far from junction, position=1: past junction
  const d = 1 - v.position; // distance from junction (inverted)

  switch (v.direction) {
    case 'north': return { x: 0.5 - LANE_OFFSET, y: 0.5 - rw - d * (0.5 - rw) };
    case 'south': return { x: 0.5 + LANE_OFFSET, y: 0.5 + rw + d * (0.5 - rw) };
    case 'east':  return { x: 0.5 + rw + d * (0.5 - rw), y: 0.5 - LANE_OFFSET };
    case 'west':  return { x: 0.5 - rw - d * (0.5 - rw), y: 0.5 + LANE_OFFSET };
  }
}

/** Draw the road network */
function drawRoads() {
  const cx = S(0.5), cy = S(0.5);
  const rw = S(ROAD_W);
  const half = rw / 2;

  // Fill roads
  ctx.fillStyle = C.road;

  // Vertical road
  ctx.fillRect(cx - half, 0, rw, canvas.height);
  // Horizontal road
  ctx.fillRect(0, cy - half, canvas.width, rw);

  // Junction box
  ctx.fillStyle = C.junction;
  ctx.fillRect(cx - half, cy - half, rw, rw);

  // Curb lines (road edges)
  ctx.strokeStyle = C.roadLine;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);

  // Vertical road edges
  ctx.beginPath();
  ctx.moveTo(cx - half, 0); ctx.lineTo(cx - half, cy - half);
  ctx.moveTo(cx + half, 0); ctx.lineTo(cx + half, cy - half);
  ctx.moveTo(cx - half, cy + half); ctx.lineTo(cx - half, canvas.height);
  ctx.moveTo(cx + half, cy + half); ctx.lineTo(cx + half, canvas.height);
  ctx.stroke();

  // Horizontal road edges
  ctx.beginPath();
  ctx.moveTo(0, cy - half); ctx.lineTo(cx - half, cy - half);
  ctx.moveTo(0, cy + half); ctx.lineTo(cx - half, cy + half);
  ctx.moveTo(cx + half, cy - half); ctx.lineTo(canvas.width, cy - half);
  ctx.moveTo(cx + half, cy + half); ctx.lineTo(canvas.width, cy + half);
  ctx.stroke();

  // Center line dashes
  ctx.strokeStyle = '#252d3a';
  ctx.lineWidth = 1;
  ctx.setLineDash([8, 12]);

  // Vertical center
  ctx.beginPath();
  ctx.moveTo(cx, 0); ctx.lineTo(cx, cy - half);
  ctx.moveTo(cx, cy + half); ctx.lineTo(cx, canvas.height);
  ctx.stroke();

  // Horizontal center
  ctx.beginPath();
  ctx.moveTo(0, cy); ctx.lineTo(cx - half, cy);
  ctx.moveTo(cx + half, cy); ctx.lineTo(canvas.width, cy);
  ctx.stroke();

  ctx.setLineDash([]);

  // Stop lines
  drawStopLines();

  // Direction labels
  drawDirectionLabels();
}

function drawStopLines() {
  const cx = S(0.5), cy = S(0.5);
  const half = S(ROAD_W / 2);
  const stopOffset = half + S(0.005);
  ctx.strokeStyle = '#ffffff22';
  ctx.lineWidth = 2;
  ctx.setLineDash([]);

  // North stop line
  ctx.beginPath();
  ctx.moveTo(cx - half, cy - stopOffset); ctx.lineTo(cx, cy - stopOffset);
  ctx.stroke();
  // South stop line
  ctx.beginPath();
  ctx.moveTo(cx, cy + stopOffset); ctx.lineTo(cx + half, cy + stopOffset);
  ctx.stroke();
  // East stop line
  ctx.beginPath();
  ctx.moveTo(cx + stopOffset, cy - half); ctx.lineTo(cx + stopOffset, cy);
  ctx.stroke();
  // West stop line
  ctx.beginPath();
  ctx.moveTo(cx - stopOffset, cy); ctx.lineTo(cx - stopOffset, cy + half);
  ctx.stroke();
}

function drawDirectionLabels() {
  ctx.font = `bold ${S(0.018)}px 'JetBrains Mono', monospace`;
  ctx.fillStyle = C.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx = S(0.5), cy = S(0.5);
  const half = S(ROAD_W / 2);

  ctx.fillText('N', cx - S(0.055), S(0.06));
  ctx.fillText('S', cx + S(0.055), S(0.94));
  ctx.fillText('E', S(0.94), cy - S(0.055));
  ctx.fillText('W', S(0.06), cy + S(0.055));
}

/** Draw traffic signal box for a direction */
function drawSignal(direction, state) {
  const cx = S(0.5), cy = S(0.5);
  const half = S(ROAD_W / 2) + S(0.01);
  const bw = S(0.024), bh = S(0.052);

  let bx, by, rot = 0;
  switch (direction) {
    case 'north': bx = cx - half - bw - S(0.004); by = cy - half - bh/2; break;
    case 'south': bx = cx + half + S(0.004);       by = cy + half - bh/2; break;
    case 'east':  bx = cx + half - bh/2;            by = cy - half - bw - S(0.004); rot = Math.PI/2; break;
    case 'west':  bx = cx - half - bh/2;            by = cy + half + S(0.004);      rot = Math.PI/2; break;
  }

  ctx.save();
  if (rot) {
    ctx.translate(bx + bh/2, by + bw/2);
    ctx.rotate(rot);
    bx = -bh/2; by = -bw/2;
    // swap dims
    [bw, bh] = [bh, bw];
  }

  // Housing
  ctx.fillStyle = '#0d1218';
  ctx.strokeStyle = '#1e2530';
  ctx.lineWidth = 1;
  roundRect(ctx, bx, by, bw, bh, 3);
  ctx.fill(); ctx.stroke();

  // Lights (top=red, mid=yellow, bot=green)
  const r = bw * 0.35;
  const lx = bx + bw / 2;
  const colors = [
    { y: by + bh * 0.2,  active: state === 'red',    on: C.red,    off: '#3a1515' },
    { y: by + bh * 0.5,  active: state === 'yellow',  on: C.yellow,  off: '#3a2f00' },
    { y: by + bh * 0.8,  active: state === 'green',   on: C.green,   off: '#003322' },
  ];

  for (const light of colors) {
    ctx.beginPath();
    ctx.arc(lx, light.y, r, 0, Math.PI * 2);
    ctx.fillStyle = light.active ? light.on : light.off;
    ctx.fill();
    if (light.active) {
      ctx.shadowColor = light.on;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/** Draw a vehicle shape */
function drawVehicle(v) {
  const pos = vehicleXY(v);
  if (!pos) return;

  const type = v.type === 'ambulance' || v.type === 'police' ? v.type : v.type;
  const dims = V_DIMS[type] || V_DIMS.car;
  const vw = S(dims.w), vh = S(dims.h);

  const px = S(pos.x), py = S(pos.y);
  const color = getVehicleColor(v);

  ctx.save();

  // Rotate based on direction
  let angle = 0;
  switch (v.direction) {
    case 'north': angle = -Math.PI/2; break;
    case 'south': angle = Math.PI/2; break;
    case 'east':  angle = 0; break;
    case 'west':  angle = Math.PI; break;
  }
  ctx.translate(px, py);
  ctx.rotate(angle);

  if (v.type === 'car' || v.type === 'ambulance' || v.type === 'police') {
    drawCar(ctx, 0, 0, vw, vh, color, v);
  } else if (v.type === 'bike') {
    drawBike(ctx, 0, 0, vw, vh, color, v);
  } else if (v.type === 'auto') {
    drawAuto(ctx, 0, 0, vw, vh, color, v);
  }

  ctx.restore();

  // Violation flash
  if (v._violation) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = C.red;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, S(0.035), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawCar(ctx, x, y, w, h, color, v) {
  // Body
  ctx.fillStyle = color;
  roundRect(ctx, x - w/2, y - h/2, w, h, h * 0.3);
  ctx.fill();

  // Roof (smaller, centered, lighter)
  if (v.is_emergency) {
    // Emergency light bar
    ctx.fillStyle = v.type === 'ambulance' ? '#ef4444' : '#3b82f6';
    roundRect(ctx, x - w*0.35, y - h*0.55, w*0.7, h*0.18, 2);
    ctx.fill();
    // Siren flash
    if (Math.floor(Date.now() / 300) % 2 === 0) {
      ctx.fillStyle = v.type === 'ambulance' ? '#ff0000' : '#0000ff';
      ctx.globalAlpha = 0.8;
      roundRect(ctx, x - w*0.35, y - h*0.55, w*0.35, h*0.18, 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Cross / badge
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${h * 0.9}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(v.type === 'ambulance' ? '+' : '★', x, y + h*0.05);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(ctx, x - w*0.28, y - h*0.52, w*0.56, h*0.45, 2);
    ctx.fill();
  }

  // Windows (windshield glow)
  if (!v.is_emergency) {
    ctx.fillStyle = 'rgba(100,180,255,0.2)';
    roundRect(ctx, x - w*0.24, y - h*0.46, w*0.48, h*0.38, 2);
    ctx.fill();
  }
}

function drawBike(ctx, x, y, w, h, color, v) {
  // Wheels
  ctx.fillStyle = '#333';
  ctx.beginPath(); ctx.ellipse(x - w*0.3, y, w*0.12, h*0.48, 0, 0, Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + w*0.3, y, w*0.12, h*0.48, 0, 0, Math.PI*2); ctx.fill();

  // Frame
  ctx.strokeStyle = color;
  ctx.lineWidth = h * 0.35;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - w*0.25, y); ctx.lineTo(x + w*0.25, y);
  ctx.stroke();

  // Rider
  ctx.fillStyle = '#aabbcc';
  ctx.beginPath(); ctx.ellipse(x + w*0.1, y - h*0.55, h*0.26, h*0.26, 0, 0, Math.PI*2); ctx.fill();

  // Helmet or no helmet indicator
  if (v.has_helmet) {
    ctx.fillStyle = '#1e3a5f';
    ctx.beginPath(); ctx.ellipse(x + w*0.1, y - h*0.72, h*0.28, h*0.2, 0, 0, Math.PI*2); ctx.fill();
  }
}

function drawAuto(ctx, x, y, w, h, color, v) {
  // Three-wheeler body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w*0.5, y + h*0.5);
  ctx.lineTo(x + w*0.5, y + h*0.5);
  ctx.lineTo(x + w*0.4, y - h*0.4);
  ctx.lineTo(x - w*0.15, y - h*0.5);
  ctx.lineTo(x - w*0.5, y - h*0.1);
  ctx.closePath();
  ctx.fill();

  // Canopy
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(x - w*0.1, y - h*0.45);
  ctx.lineTo(x + w*0.35, y - h*0.38);
  ctx.lineTo(x + w*0.25, y);
  ctx.lineTo(x - w*0.1, y);
  ctx.closePath();
  ctx.fill();

  // Wheels (2 rear, 1 front)
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.ellipse(x - w*0.35, y + h*0.52, w*0.1, h*0.15, 0, 0, Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + w*0.35, y + h*0.52, w*0.1, h*0.15, 0, 0, Math.PI*2); ctx.fill();
}

// ── Main render function ──
let _state = null;

function renderFrame(state) {
  _state = state;
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Background
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawRoads();

  if (!_state) {
    requestAnimationFrame(draw);
    return;
  }

  // Signals
  for (const [dir, sig] of Object.entries(_state.signals)) {
    drawSignal(dir, sig.state);
  }

  // Vehicles (all lanes)
  for (const [dir, vehicles] of Object.entries(_state.vehicles)) {
    for (const v of vehicles) {
      drawVehicle(v);
    }
  }

  requestAnimationFrame(draw);
}

// Start render loop
draw();
