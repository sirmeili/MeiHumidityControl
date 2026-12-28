"""The humidity rate, as Home Assistant's Derivative helper computes it.

Ported from homeassistant/components/derivative/sensor.py (2026.12), set up as
the blueprint used it: a 5-minute time window, %/min, a 1-minute max
sub-interval and 2 decimals.

- Each new reading adds a segment from the previous reading to it, holding the
  slope between the two. The rate is the sum of the segments' slopes, each
  weighted by how much of the 5-minute window it covers (time not covered by
  any segment counts as 0). A segment longer than the window is the rate on
  its own.
- A minute after the last reading, and every minute after that while the rate
  is not 0, the rate is worked out again with the window moved on, so it
  decays to 0 when a sensor that reports only on change stops changing.

Two rules on top, from the spec:

- The rate is unknown until there are 3 samples (readings and ticks) covering
  at least 2 minutes since the first reading.
- A reading at least `SPIKE_SIZE` away from the one before it is held back as a
  possible spike; if the next reading, within `SPIKE_RETURN` seconds, is again
  that far from it, it is dropped as though it never happened. Otherwise it is
  kept, at its own time.
"""

from __future__ import annotations

from dataclasses import dataclass, field

TIME_WINDOW = 300  # seconds
MAX_SUB_INTERVAL = 60  # seconds
UNIT_TIME = 60  # seconds per minute: the rate is in %/min
ROUND_DIGITS = 2
MIN_SAMPLES = 3
MIN_SPAN = 120  # seconds
SPIKE_SIZE = 5.0  # % humidity
SPIKE_RETURN = 60  # seconds


@dataclass
class RateWindow:
    humidity: float | None = None  # the last reading that counts
    held: list | None = None  # [timestamp, value] of a possible spike
    # The Derivative helper's state.
    segments: list[list[float]] = field(default_factory=list)  # [start, end, slope]
    last_reading: list | None = None  # [timestamp, value] last fed to the derivative
    derivative: float = 0.0
    recalc_at: float | None = None  # the next max sub-interval recalculation
    # For the unknown rule.
    first_at: float | None = None
    samples: int = 0
    now: float | None = None

    def add_reading(self, t: float, value: float) -> None:
        self._advance(t)
        if self.held is not None:
            held_t, held_v = self.held
            if t - held_t <= SPIKE_RETURN and abs(value - held_v) >= SPIKE_SIZE:
                self.held = None  # a lone spike: drop it
            else:
                self._keep_held(t)
        if self.humidity is not None and abs(value - self.humidity) >= SPIKE_SIZE:
            self.held = [t, value]
        else:
            self.humidity = value
            self._feed(t, value)
        self._sampled(t)

    def tick(self, t: float) -> None:
        self._advance(t)
        if self.held is not None and t - self.held[0] > SPIKE_RETURN:
            self._keep_held(t)
        if self.first_at is not None:
            self._sampled(t)

    def rate(self) -> float | None:
        """%/min, or None until 3 samples cover 2 minutes."""
        if (
            self.first_at is None
            or self.samples < MIN_SAMPLES
            or self.now - self.first_at < MIN_SPAN
        ):
            return None
        return round(self.derivative, ROUND_DIGITS) + 0.0  # no -0.0

    # -- the Derivative helper ---------------------------------------------------

    def _feed(self, t: float, value: float) -> None:
        """A reading reaches the derivative (HA's state changed / reported)."""
        if self.last_reading is None:
            # The first state: nothing to derive from yet.
            self.last_reading = [t, value]
            self.recalc_at = t + MAX_SUB_INTERVAL
            return
        old_t, old_v = self.last_reading
        self.last_reading = [t, value]
        if value == old_v and self.derivative == 0:
            # Reported again unchanged while the rate is 0: it stays 0.
            self.recalc_at = None
            return
        self.recalc_at = t + MAX_SUB_INTERVAL
        elapsed = t - old_t
        if elapsed <= 0:
            return
        self._prune(t)
        slope = (value - old_v) / elapsed * UNIT_TIME
        self.segments.append([old_t, t, slope])
        self.derivative = slope if elapsed > TIME_WINDOW else self._calc(t)

    def _advance(self, t: float) -> None:
        """Run the max sub-interval recalculations due by `t`."""
        while self.recalc_at is not None and self.recalc_at <= t:
            at = self.recalc_at
            self._prune(at)
            self.derivative = self._calc(at)
            self.recalc_at = at + MAX_SUB_INTERVAL if self.derivative != 0 else None

    def _calc(self, t: float) -> float:
        window_start = t - TIME_WINDOW
        return sum(
            slope * (end - max(start, window_start)) / TIME_WINDOW
            for start, end, slope in self.segments
        )

    def _prune(self, t: float) -> None:
        self.segments = [s for s in self.segments if t - s[1] < TIME_WINDOW]

    # -- the spec's rules ----------------------------------------------------------

    def _keep_held(self, t: float) -> None:
        held_t, held_v = self.held
        self.held = None
        self.humidity = held_v
        self._feed(held_t, held_v)
        self._advance(t)

    def _sampled(self, t: float) -> None:
        if self.first_at is None:
            self.first_at = t
        self.samples += 1
        self.now = t
