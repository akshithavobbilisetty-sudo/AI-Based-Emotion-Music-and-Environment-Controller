/**
 * ui.js — DOM updates for sidebar panels, violation log, agent decisions
 */

const DIRECTIONS = ['north', 'south', 'east', 'west'];

const VIOLATION_LABELS = {
  signal_jump: 'Signal Jump',
  no_helmet: 'No Helmet',
  unauthorized_crossing: 'Unauth. Crossing',
};

let _lastDecision = null;
let _violationCount = 0;

/** Update the lane stat cards on the left sidebar */
function updateLaneCards(state) {
  const { signals, lane_stats, active_lane } = state;
  const scores = _lastDecision?.scores || {};
  const maxScore = Math.max(1, ...Object.values(scores));

  DIRECTIONS.forEach(dir => {
    const sig = signals[dir];
    const stats = lane_stats[dir];
    const card = document.getElementById(`lane-${dir}`);

    // Signal dot
    const dot = document.getElementById(`sig-${dir}`);
    dot.className = `signal-dot ${sig.state}`;

    // Stats
    document.getElementById(`count-${dir}`).textContent = stats.vehicle_count;
    document.getElementById(`wait-${dir}`).textContent = `${stats.max_waiting_time}s`;

    // Priority score bar
    const score = scores[dir] || 0;
    const pct = Math.min(100, (score / maxScore) * 100);
    document.getElementById(`score-bar-${dir}`).style.width = `${pct}%`;

    // Card highlight
    card.className = 'lane-card';
    if (dir === active_lane) card.classList.add('active');
    if (stats.has_emergency) card.classList.add('emergency');

    // Emergency badge
    let badge = card.querySelector('.emergency-badge');
    if (stats.has_emergency) {
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'emergency-badge';
        badge.textContent = '🚨 EMERGENCY VEHICLE';
        card.appendChild(badge);
      }
    } else {
      if (badge) badge.remove();
    }
  });
}

/** Update agent priority score bars on the right panel */
function updateAgentScores(decision) {
  if (!decision?.scores) return;
  _lastDecision = decision;

  const scores = decision.scores;
  const maxScore = Math.max(1, ...Object.values(scores));
  const colors = {
    north: 'var(--blue)',
    south: 'var(--accent2)',
    east: 'var(--green)',
    west: 'var(--yellow)',
  };

  DIRECTIONS.forEach(dir => {
    const score = scores[dir] || 0;
    const pct = Math.min(100, (score / maxScore) * 100);
    const bar = document.getElementById(`ascore-${dir}`);
    const val = document.getElementById(`ascore-val-${dir}`);
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.style.background = colors[dir];
    }
    if (val) val.textContent = Math.round(score);
  });
}

/** Update agent decision overlay */
function updateDecisionOverlay(decision) {
  if (!decision?.selected_lane) return;

  const overlay = document.getElementById('decision-overlay');
  const text = document.getElementById('decision-text');

  text.textContent = decision.reason || '—';
  overlay.className = `decision-overlay${decision.emergency ? ' emergency' : ''}`;
}

/** Update header stats */
function updateHeader(state) {
  document.getElementById('total-passed').textContent = state.total_passed;
  document.getElementById('tick-count').textContent = state.tick;
}

/** Update active signal display */
function updateActiveSignal(state) {
  const activeEl = document.getElementById('active-lane-display');
  const timeEl = document.getElementById('time-remaining');

  if (state.active_lane) {
    const dir = state.active_lane.toUpperCase();
    const arrows = { NORTH: '↑', SOUTH: '↓', EAST: '→', WEST: '←' };
    activeEl.textContent = `${arrows[dir] || ''} ${dir}`;
    activeEl.style.color = state.in_yellow ? 'var(--yellow)' : 'var(--accent)';
  } else {
    activeEl.textContent = '—';
  }
  timeEl.textContent = state.green_time_remaining?.toFixed(1) || '—';
}

/** Append new violations to the log panel */
function updateViolations(newViolations) {
  if (!newViolations || newViolations.length === 0) return;

  const list = document.getElementById('violations-list');

  // Remove empty state message
  const empty = list.querySelector('.empty-state');
  if (empty) empty.remove();

  newViolations.forEach(v => {
    _violationCount++;
    const item = document.createElement('div');
    item.className = 'violation-item';
    const label = VIOLATION_LABELS[v.violation_type] || v.violation_type;

    item.innerHTML = `
      <div class="violation-plate">${v.plate}</div>
      <div><span class="violation-type ${v.violation_type}">${label}</span></div>
      <div class="violation-meta">
        <span>${v.direction?.toUpperCase()} · ${v.vehicle_type}</span>
        <span class="fine-amount">₹${v.fine_amount.toLocaleString()}</span>
      </div>
      <div class="violation-meta">
        <span style="color:var(--text-dim)">${v.timestamp}</span>
        <span style="color:var(--text-dim)">#${_violationCount}</span>
      </div>
    `;

    // Insert at top
    list.insertBefore(item, list.firstChild);

    // Keep list bounded
    while (list.children.length > 30) {
      list.removeChild(list.lastChild);
    }
  });
}

/** Master update: called with each WebSocket message */
function updateUI(state) {
  updateLaneCards(state);
  updateAgentScores(state.agent_decision);
  updateDecisionOverlay(state.agent_decision);
  updateHeader(state);
  updateActiveSignal(state);
  updateViolations(state.new_violations);

  // Pass state to renderer
  renderFrame(state);
}

/** Connection status indicator */
function setConnectionStatus(online) {
  const el = document.getElementById('conn-status');
  el.textContent = online ? 'Live' : 'Offline';
  el.className = `status-pill ${online ? 'live' : 'offline'}`;
}
