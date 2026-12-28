"""The humidity rate: the least-squares slope over the last 5 minutes.

The window is sampled on every humidity reading and on every tick, so a flat
room reads 0 even from a sensor that only reports on change. A reading at least
`SPIKE_SIZE` away from the one before it is held back as a possible spike; if
the next reading, within `SPIKE_RETURN` seconds, is again that far from it, it
is dropped as though it never happened.
"""

from __future__ import annotations

from dataclasses import dataclass, field

WINDOW = 300  # seconds
MIN_SAMPLES = 3
MIN_SPAN = 120  # seconds
SPIKE_SIZE = 5.0  # % humidity
SPIKE_RETURN = 60  # seconds


@dataclass
class RateWindow:
    # [timestamp, value, held]: `held` marks samples of a possible spike.
    samples: list[list] = field(default_factory=list)
    humidity: float | None = None  # the last reading that counts
    held: list | None = None  # [timestamp, value] of a possible spike

    def add_reading(self, t: float, value: float) -> None:
        if self.held is not None:
            held_t, held_v = self.held
            if t - held_t <= SPIKE_RETURN and abs(value - held_v) >= SPIKE_SIZE:
                self._drop_held()
            else:
                self._keep_held()
        if self.humidity is not None and abs(value - self.humidity) >= SPIKE_SIZE:
            self.held = [t, value]
            self.samples.append([t, value, True])
        else:
            self.humidity = value
            self.samples.append([t, value, False])
        self._trim(t)

    def tick(self, t: float) -> None:
        if self.held is not None and t - self.held[0] > SPIKE_RETURN:
            self._keep_held()
        if self.held is not None:
            self.samples.append([t, self.held[1], True])
        elif self.humidity is not None:
            self.samples.append([t, self.humidity, False])
        self._trim(t)

    def rate(self) -> float | None:
        """%/min, or None with fewer than 3 samples or under 2 minutes covered."""
        points = [(t, v) for t, v, held in self.samples if not held]
        if len(points) < MIN_SAMPLES or points[-1][0] - points[0][0] < MIN_SPAN:
            return None
        n = len(points)
        mean_t = sum(t for t, _ in points) / n
        mean_v = sum(v for _, v in points) / n
        num = sum((t - mean_t) * (v - mean_v) for t, v in points)
        den = sum((t - mean_t) ** 2 for t, _ in points)
        return num / den * 60

    def _keep_held(self) -> None:
        self.humidity = self.held[1]
        for sample in self.samples:
            sample[2] = False
        self.held = None

    def _drop_held(self) -> None:
        for sample in self.samples:
            if sample[2]:
                sample[1] = self.humidity
                sample[2] = False
        self.held = None

    def _trim(self, t: float) -> None:
        self.samples = [s for s in self.samples if s[0] >= t - WINDOW]
