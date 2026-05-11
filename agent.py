"""
Multi-Agent Traffic Controller
Each direction has an agent. They cooperate to decide the next green lane.

Priority formula:
  priority = (vehicle_count * W_COUNT) + (waiting_time * W_WAIT) + (starvation_bonus)

Starvation prevention: bonus points if a lane hasn't had green in > STARVATION_THRESHOLD seconds.
"""

import time
from typing import Dict, Optional
from environment import TrafficEnvironment, DIRECTIONS

# Tunable weights
W_COUNT = 2.0          # weight per vehicle
W_WAIT = 1.5           # weight per second of waiting
STARVATION_THRESHOLD = 30.0   # seconds before starvation bonus kicks in
STARVATION_BONUS = 50.0       # flat bonus for starved lane
MIN_GREEN_TIME = 8.0          # minimum green seconds
MAX_GREEN_TIME = 30.0         # maximum green seconds
BASE_GREEN_TIME = 10.0
GREEN_TIME_PER_VEHICLE = 1.2  # extra seconds per queued vehicle


class LaneAgent:
    """
    Agent for a single traffic lane.
    Computes its own priority score and proposes green time.
    """

    def __init__(self, direction: str):
        self.direction = direction

    def compute_priority(self, stats: dict, current_time: float) -> float:
        """
        Cooperative priority score. Higher = more urgent.
        """
        lane = stats[self.direction]
        count = lane["vehicle_count"]
        wait = lane["max_waiting_time"]
        last_green = lane["last_green"]

        score = (count * W_COUNT) + (wait * W_WAIT)

        # Starvation prevention
        time_since_green = current_time - last_green if last_green > 0 else STARVATION_THRESHOLD + 1
        if time_since_green > STARVATION_THRESHOLD:
            score += STARVATION_BONUS

        # Emergency vehicle → override with massive score
        if lane["has_emergency"]:
            score += 10000

        return score

    def propose_green_time(self, stats: dict) -> float:
        """
        Propose how long green should last based on queue depth.
        """
        count = stats[self.direction]["vehicle_count"]
        t = BASE_GREEN_TIME + (count * GREEN_TIME_PER_VEHICLE)
        return max(MIN_GREEN_TIME, min(MAX_GREEN_TIME, t))


class MultiAgentController:
    """
    Coordinates all four lane agents.
    Called each tick; decides if/when to switch signal.
    """

    def __init__(self, env: TrafficEnvironment):
        self.env = env
        self.agents: Dict[str, LaneAgent] = {d: LaneAgent(d) for d in DIRECTIONS}
        self.last_decision: dict = {}

    def decide(self) -> dict:
        """
        Main decision function.
        Returns decision metadata for UI display.
        """
        # Only switch when green has expired
        if self.env.green_time_remaining > 0:
            return self.last_decision

        stats = self.env.get_lane_stats()
        now = time.time()

        # Check for emergency first
        for d in DIRECTIONS:
            if stats[d]["has_emergency"]:
                green_time = 20.0
                self.env._set_green(d, green_time)
                decision = {
                    "selected_lane": d,
                    "reason": f"🚨 Emergency vehicle detected in {d.upper()} lane",
                    "emergency": True,
                    "scores": {},
                    "green_time": green_time,
                }
                self.last_decision = decision
                return decision

        # Compute scores from all agents
        scores = {
            d: self.agents[d].compute_priority(stats, now)
            for d in DIRECTIONS
        }

        # Select lane with highest score
        selected = max(scores, key=lambda d: scores[d])
        green_time = self.agents[selected].propose_green_time(stats)

        # Build human-readable reason
        lane_stats = stats[selected]
        reasons = []
        if lane_stats["has_emergency"]:
            reasons.append("Emergency vehicle present")
        if lane_stats["vehicle_count"] >= max(stats[d]["vehicle_count"] for d in DIRECTIONS):
            reasons.append(f"highest queue ({lane_stats['vehicle_count']} vehicles)")
        if lane_stats["max_waiting_time"] >= max(stats[d]["max_waiting_time"] for d in DIRECTIONS):
            reasons.append(f"longest wait ({lane_stats['max_waiting_time']:.0f}s)")
        time_since = now - lane_stats["last_green"] if lane_stats["last_green"] > 0 else 999
        if time_since > STARVATION_THRESHOLD:
            reasons.append(f"starvation prevention ({time_since:.0f}s since last green)")
        reason_str = ", ".join(reasons) if reasons else "highest combined priority score"

        self.env._set_green(selected, green_time)

        decision = {
            "selected_lane": selected,
            "reason": f"Selected {selected.upper()}: {reason_str}",
            "emergency": False,
            "scores": {d: round(scores[d], 1) for d in DIRECTIONS},
            "green_time": round(green_time, 1),
        }
        self.last_decision = decision
        return decision
