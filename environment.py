"""
Traffic Environment - State management for the junction simulation.
Manages vehicles, signals, queues, and timing.
"""

import random
import time
from typing import Dict, List, Optional
from datetime import datetime

DIRECTIONS = ["north", "south", "east", "west"]

VEHICLE_TYPES = ["car", "bike", "auto"]

PLATE_PREFIXES = ["AP09", "TS08", "KA05", "MH12", "DL01"]

FINE_AMOUNTS = {
    "signal_jump": 1000,
    "no_helmet": 500,
    "unauthorized_crossing": 800,
}

def generate_plate():
    prefix = random.choice(PLATE_PREFIXES)
    letters = "".join(random.choices("ABCDEFGHJKLMNPQRSTUVWXYZ", k=2))
    numbers = str(random.randint(1000, 9999))
    return f"{prefix}{letters}{numbers}"

class Vehicle:
    """Represents a single vehicle in the simulation."""
    _id_counter = 0

    def __init__(self, direction: str):
        Vehicle._id_counter += 1
        self.id = Vehicle._id_counter
        self.direction = direction
        self.type = random.choice(VEHICLE_TYPES)
        self.plate = generate_plate()
        self.spawn_time = time.time()
        self.wait_start = time.time()
        self.is_moving = False
        self.has_helmet = random.random() > 0.3  # 30% chance no helmet for bikes
        self.is_emergency = False
        self.passed = False
        # Position along approach lane: 0 = far, 1 = at stop line
        self.position = random.uniform(0.1, 0.6)
        self.speed = random.uniform(0.008, 0.015)

    def waiting_time(self) -> float:
        return time.time() - self.wait_start

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "direction": self.direction,
            "type": self.type,
            "plate": self.plate,
            "has_helmet": self.has_helmet,
            "is_emergency": self.is_emergency,
            "is_moving": self.is_moving,
            "position": self.position,
            "waiting_time": round(self.waiting_time(), 1),
            "passed": self.passed,
        }


class TrafficSignal:
    """Traffic signal for one direction."""

    def __init__(self, direction: str):
        self.direction = direction
        self.state = "red"  # red | yellow | green
        self.time_remaining = 0
        self.last_green = 0  # timestamp when this lane last got green

    def to_dict(self) -> dict:
        return {
            "direction": self.direction,
            "state": self.state,
            "time_remaining": round(self.time_remaining, 1),
        }


class TrafficEnvironment:
    """
    Manages the full 4-way junction state.
    Called every tick by the simulation loop.
    """

    def __init__(self):
        self.reset()

    def reset(self):
        self.vehicles: Dict[str, List[Vehicle]] = {d: [] for d in DIRECTIONS}
        self.signals: Dict[str, TrafficSignal] = {d: TrafficSignal(d) for d in DIRECTIONS}
        self.active_lane: Optional[str] = None
        self.green_time_remaining: float = 0
        self.yellow_duration: float = 2.0
        self.in_yellow: bool = False
        self.tick_count: int = 0
        self.total_passed: int = 0
        self.spawn_timers: Dict[str, float] = {d: random.uniform(1, 3) for d in DIRECTIONS}
        self.emergency_lane: Optional[str] = None
        # Initialize - give north green to start
        self._set_green("north", 10)

    def spawn_emergency_vehicle(self, direction: str):
        """Inject an emergency vehicle into a lane."""
        v = Vehicle(direction)
        v.is_emergency = True
        v.type = random.choice(["ambulance", "police"])
        v.has_helmet = True
        v.position = 0.2
        self.vehicles[direction].insert(0, v)
        self.emergency_lane = direction

    def _set_green(self, direction: str, duration: float):
        """Switch signals: given direction → green, others → red."""
        for d, sig in self.signals.items():
            if d == direction:
                sig.state = "green"
                sig.time_remaining = duration
                sig.last_green = time.time()
            else:
                sig.state = "red"
                sig.time_remaining = 0
        self.active_lane = direction
        self.green_time_remaining = duration
        self.in_yellow = False

    def _set_yellow(self, direction: str, duration: float):
        self.signals[direction].state = "yellow"
        self.signals[direction].time_remaining = duration
        self.in_yellow = True
        self.green_time_remaining = duration

    def _spawn_vehicles(self, dt: float = 0.5):
        """Probabilistically spawn vehicles in each lane."""
        for d in DIRECTIONS:
            self.spawn_timers[d] -= dt
            if self.spawn_timers[d] <= 0:
                # Cap queue at 12 vehicles per lane
                if len(self.vehicles[d]) < 12:
                    v = Vehicle(d)
                    self.vehicles[d].append(v)
                # Next spawn in 1.5–5s
                self.spawn_timers[d] = random.uniform(1.5, 5.0)

    def _move_vehicles(self, dt: float = 0.5):
        """Advance vehicle positions based on signal state."""
        for d in DIRECTIONS:
            signal = self.signals[d]
            lane_vehicles = self.vehicles[d]

            for i, v in enumerate(lane_vehicles):
                if v.passed:
                    continue

                if signal.state == "green" or (signal.state == "yellow" and v.position < 0.7):
                    # Move forward
                    gap = 0.08 if i == 0 else 0  # lead car moves freely
                    if i > 0:
                        # Follow the car ahead
                        leader = lane_vehicles[i - 1]
                        if leader.passed:
                            gap = 0
                        else:
                            gap = max(0, leader.position - v.position - 0.09)
                    advance = min(v.speed, gap) if i > 0 else v.speed
                    v.position = min(v.position + advance, 1.1)
                    v.is_moving = True
                    if v.position >= 1.0:
                        v.passed = True
                        self.total_passed += 1
                else:
                    # Stop at queue position
                    target = 0.9 - i * 0.09
                    if v.position < target:
                        v.position += min(v.speed * 0.5, target - v.position)
                    v.is_moving = False

            # Remove passed vehicles
            self.vehicles[d] = [v for v in lane_vehicles if not v.passed]

    def step(self):
        """Advance simulation by one tick (0.5s)."""
        dt = 0.5
        self.tick_count += 1

        # --- Emergency vehicle override ---
        if self.emergency_lane:
            lane = self.emergency_lane
            # Check if emergency vehicle still in lane
            has_emergency = any(v.is_emergency for v in self.vehicles[lane])
            if has_emergency:
                if self.signals[lane].state != "green":
                    self._set_green(lane, 20)
            else:
                self.emergency_lane = None  # Resume normal

        # --- Normal signal timing ---
        if not self.emergency_lane:
            if self.green_time_remaining > 0:
                self.green_time_remaining -= dt
                if self.active_lane:
                    self.signals[self.active_lane].time_remaining = max(0, self.green_time_remaining)

                # Transition to yellow 2s before end
                if self.green_time_remaining <= self.yellow_duration and not self.in_yellow:
                    if self.active_lane:
                        self._set_yellow(self.active_lane, self.yellow_duration)

            # Green expired → agent will decide next lane (called externally)

        self._spawn_vehicles(dt)
        self._move_vehicles(dt)

    def get_lane_stats(self) -> Dict[str, dict]:
        """Return per-lane statistics for agent and UI."""
        stats = {}
        for d in DIRECTIONS:
            vehicles = self.vehicles[d]
            waiting = [v for v in vehicles if not v.is_moving and not v.passed]
            max_wait = max((v.waiting_time() for v in waiting), default=0)
            stats[d] = {
                "vehicle_count": len(vehicles),
                "waiting_count": len(waiting),
                "max_waiting_time": round(max_wait, 1),
                "has_emergency": any(v.is_emergency for v in vehicles),
                "last_green": self.signals[d].last_green,
            }
        return stats

    def get_state(self) -> dict:
        return {
            "tick": self.tick_count,
            "timestamp": datetime.now().isoformat(),
            "active_lane": self.active_lane,
            "green_time_remaining": round(self.green_time_remaining, 1),
            "in_yellow": self.in_yellow,
            "emergency_lane": self.emergency_lane,
            "signals": {d: s.to_dict() for d, s in self.signals.items()},
            "vehicles": {d: [v.to_dict() for v in self.vehicles[d]] for d in DIRECTIONS},
            "lane_stats": self.get_lane_stats(),
            "total_passed": self.total_passed,
        }

    def get_stats(self) -> dict:
        return {
            "total_passed": self.total_passed,
            "tick_count": self.tick_count,
            "current_queues": {d: len(v) for d, v in self.vehicles.items()},
        }
