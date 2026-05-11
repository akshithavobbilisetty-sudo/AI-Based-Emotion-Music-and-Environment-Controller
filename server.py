"""
Traffic Junction Simulation - FastAPI Backend
Real-time WebSocket server for multi-agent traffic control
"""

import asyncio
import json
import random
import time
from datetime import datetime
from typing import Dict, List, Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import uvicorn

from environment import TrafficEnvironment
from agent import MultiAgentController
from violation_detector import ViolationDetector

app = FastAPI(title="Traffic Junction Simulation")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global state
env = TrafficEnvironment()
agent_controller = MultiAgentController(env)
violation_detector = ViolationDetector()

connected_clients: List[WebSocket] = []

async def broadcast(data: dict):
    """Broadcast state to all connected WebSocket clients."""
    msg = json.dumps(data)
    disconnected = []
    for ws in connected_clients:
        try:
            await ws.send_text(msg)
        except Exception:
            disconnected.append(ws)
    for ws in disconnected:
        connected_clients.remove(ws)

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    connected_clients.append(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            msg = json.loads(data)
            # Handle client commands (e.g., spawn emergency vehicle)
            if msg.get("type") == "spawn_emergency":
                lane = msg.get("lane", "north")
                env.spawn_emergency_vehicle(lane)
            elif msg.get("type") == "reset":
                env.reset()
    except WebSocketDisconnect:
        connected_clients.remove(websocket)

@app.get("/api/state")
def get_state():
    return env.get_state()

@app.get("/api/violations")
def get_violations():
    return violation_detector.get_all_violations()

@app.get("/api/stats")
def get_stats():
    return env.get_stats()

# Main simulation loop
async def simulation_loop():
    """Core simulation tick - runs every 500ms."""
    while True:
        # 1. Step environment (move vehicles, update timers)
        env.step()

        # 2. Agent decision making
        decision = agent_controller.decide()

        # 3. Detect violations
        new_violations = violation_detector.detect(env.get_state())

        # 4. Broadcast to clients
        state = env.get_state()
        state["agent_decision"] = decision
        state["new_violations"] = new_violations
        state["all_violations"] = violation_detector.get_all_violations()
        await broadcast(state)

        await asyncio.sleep(0.5)

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(simulation_loop())

# Serve frontend static files
app.mount("/static", StaticFiles(directory="../frontend"), name="static")

@app.get("/")
def serve_index():
    return FileResponse("../frontend/index.html")

if __name__ == "__main__":
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=False)
