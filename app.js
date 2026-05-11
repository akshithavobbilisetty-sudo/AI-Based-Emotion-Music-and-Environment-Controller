/**
 * app.js — WebSocket client + command handlers
 * Connects to the FastAPI backend and drives UI updates.
 */

let ws = null;
let reconnectTimer = null;

const WS_URL = `ws://${window.location.host}/ws`;

function connect() {
  ws = new WebSocket(WS_URL);

  ws.onopen = () => {
    console.log('[WS] Connected');
    setConnectionStatus(true);
    clearTimeout(reconnectTimer);
  };

  ws.onmessage = (event) => {
    try {
      const state = JSON.parse(event.data);
      updateUI(state);
    } catch (err) {
      console.error('[WS] Parse error:', err);
    }
  };

  ws.onclose = () => {
    console.warn('[WS] Disconnected — retrying in 2s');
    setConnectionStatus(false);
    reconnectTimer = setTimeout(connect, 2000);
  };

  ws.onerror = (err) => {
    console.error('[WS] Error:', err);
    ws.close();
  };
}

function send(msg) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

/** Dispatch an emergency vehicle — called by button in HTML */
function spawnEmergency() {
  const lane = document.getElementById('emergency-lane').value;
  send({ type: 'spawn_emergency', lane });
  console.log(`[CMD] Emergency dispatched to ${lane}`);
}

/** Reset the simulation */
function resetSim() {
  send({ type: 'reset' });
  // Clear violation log
  const list = document.getElementById('violations-list');
  list.innerHTML = '<div class="empty-state">No violations detected</div>';
  document.getElementById('total-passed').textContent = '0';
  document.getElementById('tick-count').textContent = '0';
  console.log('[CMD] Simulation reset');
}

// Start connection
connect();
