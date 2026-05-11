# Junction AI — Traffic Control System

A real-time 4-way traffic junction simulation with multi-agent decision logic,
emergency vehicle handling, and traffic violation detection.

---

## ▶ Quickstart (Standalone — No Backend Needed)

Open `frontend/standalone.html` directly in your browser. No installation required.

This runs the complete simulation engine in pure JavaScript, including:
- Multi-agent priority scoring
- Vehicle spawning & movement
- Signal control & switching
- Emergency vehicle dispatch
- Violation detection & fine generation

---

## ▶ Full Stack (Python Backend + WebSocket)

### 1. Install Python dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 2. Start the server

```bash
python server.py
```

### 3. Open the frontend

Visit http://localhost:8000 in your browser.

---

## 🧠 System Architecture

```
frontend/
  standalone.html    ← Self-contained simulation (open directly!)
  index.html         ← Frontend for full-stack mode
  app.js             ← WebSocket client
  simulation.js      ← Canvas renderer
  ui.js              ← DOM update handlers

backend/
  server.py          ← FastAPI app + WebSocket broadcaster
  environment.py     ← Traffic state: vehicles, signals, queues
  agent.py           ← Multi-agent decision controller
  violation_detector.py ← Rule enforcement & fine generation
```

---

## 🤖 Agent Decision Logic

Each of the 4 lane agents computes a priority score:

```
priority = (vehicle_count × 2.0) + (max_waiting_time × 1.5) + starvation_bonus
```

**Starvation prevention:** If a lane hasn't had green for >30s, it receives a +50 bonus.

**Emergency override:** Any emergency vehicle adds +10,000 to the score, guaranteeing immediate green.

**Dynamic green time:** `8s + (vehicle_count × 1.2s)`, capped at 30s.

---

## 🚨 Emergency Vehicle Handling

Click **Dispatch Emergency** in the sidebar to inject an ambulance or police car.
The agent immediately overrides the signal for that lane, granting 20s green.
Normal priority logic resumes once the emergency vehicle clears.

---

## 🚫 Violation Detection

| Violation | Trigger | Fine |
|-----------|---------|------|
| Signal Jump | Vehicle crosses stop line on red | ₹1,000 |
| No Helmet | Bike spawned without helmet attribute | ₹500 |
| Unauthorized Crossing | Vehicle passes stop line on red | ₹800 |

Each vehicle is cited once. Violations appear live in the right panel.

---

## 🔧 Optional: Real Computer Vision Extension

To add real YOLO-based detection:
1. Install: `pip install ultralytics pytesseract`
2. Replace `violation_detector.py`'s `detect()` with YOLO inference on video frames
3. Use `pytesseract.image_to_string()` for OCR on number plate crops

The simulation mode is designed to be a drop-in replacement for this.

---

## 📐 Design Decisions

- **Cooperative agents**: All 4 agents see the same shared state and vote implicitly via priority scores
- **Starvation prevention**: Ensures no lane waits indefinitely regardless of queue sizes
- **Lightweight rendering**: Pure Canvas 2D — no WebGL, no Three.js overhead
- **Modular backend**: `environment.py` is framework-agnostic; swap FastAPI for Flask/Django easily
