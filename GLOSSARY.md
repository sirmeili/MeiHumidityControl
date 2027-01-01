# meiHumidityControl

Runs one bathroom's vent fan from its humidity: starts it when a shower or a humid spell begins, and stops it when the room is clear.

## Runs

**Run**:
One stretch of the fan being managed, from the moment a start rule fires to the moment an end rule fires. A run has exactly one kind at a time.
_Avoid_: Cycle, session

**Shower run**:
A run caused by a shower: a fast rise, the hard limit, a humid run whose peak climbed by the rise to shower, or a manual run that showed any sign of a shower. Only shower runs send alerts.

**Humid run**:
A run started because the bathroom is above the reference and rising, with no sign of a shower yet.

**Manual run**:
A run started by a person turning the fan on (wall switch, dashboard, voice, the Run button). The helper's own turn-on never starts one.

**Conversion**:
A manual run ending with a new run beginning in its place, with a fresh start, start humidity and peak, while the fan stays on. It becomes a shower run at the first sign of a shower (the rise to shower, a fast rise or the hard limit), or a humid or shower run if the room is humid when its time is up.

**Fan on time**:
When the fan came on for the current stretch, which can span a manual run and the run it converted into. The overall cap counts from here.

**Start humidity**:
The bathroom's humidity when the current run started.

**Peak**:
The highest bathroom humidity seen during the current run. A second shower starts it again from the current humidity, so the rules use the latest shower's peak. In the run log, a run's peak is the highest humidity of the whole run.

**Shower ended**:
The first moment in a run that humidity is 2% below the peak. A second shower clears it, and so does humidity reaching the peak again.

**Second shower**:
A shower that starts during a shower run, noticed when humidity is 2.5% or more above its lowest since the shower ended. The run stays the same run but is judged by this shower from then on: the peak, shower ended, the minimum run time and the alert start again, and a run that was not clearing is a normal shower run again. The overall cap doesn't move. It can happen more than once in a run.
_Avoid_: New shower, re-rise

## Rules

**Fast rise**:
Humidity climbing faster than the fast-rise rate for a minute: the clearest sign of a shower.

**Hard limit**:
A humidity above which the fan always runs, reference or not.

**Rise to shower**:
How far humidity must climb during a humid or manual run before it counts as a shower. A humid run measures from its start humidity to its peak; a manual run measures from the lowest humidity seen during it, because the fan may dry the room before the shower.
_Avoid_: Drop from peak (that is a different setting)

**Drop from peak**:
How far below the peak the room must fall before it can count as settled.

**Settled**:
Humidity has fallen at least the drop from peak, has stopped falling and isn't rising, and has stayed that way for the "settled for" time.

**Back to the reference**:
The bathroom is within "above reference to stop" of the reference room and no longer rising.

**Not helping**:
A run that isn't a shower run, where humidity has barely dropped after the give-up time. It ends quietly.

**Not clearing**:
A shower run still not clear a set time after the shower ended. The alert is sent and the fan gets extra time. A second shower ends it.

**Overall cap**:
The longest the fan may stay on, counted from the fan on time.
_Avoid_: Max runtime, timeout

**Extend**:
Pushing back whichever limit would next end or alert the current run, together with the overall cap.

## Reference

**Reference**:
A nearby room's humidity sensor that showers don't affect, used to judge what "normal" is today.
_Avoid_: Baseline, bedroom sensor

**Pause entity**:
A device (e.g. a window fan) whose being on makes the reference meaningless.

**Reference paused**:
While any pause entity is on: the reference is ignored for starting and stopping runs. "Pause" only ever refers to the reference.
_Avoid_: Paused (on its own), helper paused

## Control

**Automatic control**:
Whether the helper manages the fan at all. Off means hands off.

**Hands off**:
Automatic control is off: the helper runs nothing, switches nothing and tracks no runs, and says so.
_Avoid_: Paused, shadow mode, disabled

## History

**Run log**:
The runs and hands-off stretches the helper remembers from the last 24 hours, each with its kind, start, end and peak.
_Avoid_: Run history, history (on its own: that is Home Assistant's recorded sensor history)

**History popup**:
The card's popup, opened by its History action: the last 24 hours of bathroom and reference humidity with the runs shaded, and the run log listed underneath.
_Avoid_: History graph, details (that is Home Assistant's more-info dialog)

**End reason**:
Why a run ended, in a few words: settled, back to the reference, not helping, not clear in time, time up, extra time up, overall cap, stopped, turned off by hand, hands off, or became a humid or shower run (a conversion).
