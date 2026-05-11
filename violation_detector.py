"""
Violation Detector - Simulated computer vision for traffic rule enforcement.

Detects:
  1. Signal jump (vehicle crosses stop line on red/yellow)
  2. No helmet (bike without helmet)
  3. Unauthorized crossing

Each violation generates a fine record.
"""

import time
from typing import Dict, List
from datetime import datetime

FINE_AMOUNTS = {
    "signal_jump": 1000,
    "no_helmet": 500,
    "unauthorized_crossing": 800,
}

# Track which vehicle IDs have already been cited to avoid duplicates
_cited_vehicles = set()


class ViolationDetector:
    def __init__(self):
        self.violations: List[dict] = []
        self._cited: set = set()  # vehicle IDs already penalized

    def detect(self, state: dict) -> List[dict]:
        """
        Scan current state for violations.
        Returns list of NEW violations detected this tick.
        """
        new_violations = []
        signals = state["signals"]
        vehicles_by_lane = state["vehicles"]

        for direction, vehicles in vehicles_by_lane.items():
            signal_state = signals[direction]["state"]

            for v in vehicles:
                vid = v["id"]
                if vid in self._cited:
                    continue

                violations_for_vehicle = []

                # --- SIGNAL JUMP ---
                # Vehicle position > 0.85 (past stop line) while signal is red
                if signal_state == "red" and v["position"] > 0.85 and v["is_moving"]:
                    violations_for_vehicle.append("signal_jump")

                # --- NO HELMET (bikes only) ---
                if v["type"] == "bike" and not v["has_helmet"]:
                    violations_for_vehicle.append("no_helmet")

                # --- UNAUTHORIZED CROSSING ---
                # Non-emergency vehicle moves at red AND past stop line
                if (signal_state == "red"
                        and v["position"] > 0.9
                        and not v.get("is_emergency", False)
                        and v["is_moving"]):
                    if "signal_jump" not in violations_for_vehicle:
                        violations_for_vehicle.append("unauthorized_crossing")

                # Record violations
                for vtype in violations_for_vehicle:
                    record = {
                        "vehicle_id": vid,
                        "plate": v["plate"],
                        "vehicle_type": v["type"],
                        "violation_type": vtype,
                        "direction": direction,
                        "fine_amount": FINE_AMOUNTS[vtype],
                        "timestamp": datetime.now().strftime("%I:%M:%S %p"),
                        "timestamp_epoch": time.time(),
                    }
                    self.violations.append(record)
                    new_violations.append(record)
                    self._cited.add(vid)  # cite once per vehicle

        # Keep log bounded to 200 entries
        if len(self.violations) > 200:
            self.violations = self.violations[-200:]

        return new_violations

    def get_all_violations(self) -> List[dict]:
        return list(reversed(self.violations[-50:]))  # Most recent first
