# Settled never counts a rising rate

A run counts as settled only while the humidity rate is above minus the settled rate and at most 0. This replaces the upper bound of 0.2 %/min in user story 27 of the spec (#3).

With the old bound, a slow climb passed as settled. In #41 a second shower raised the humidity slowly because the fan was already running, and at 78.5% it was still more than the drop from peak below the first shower's peak. The reference was paused, so nothing else held the run, and the fan turned off mid-shower.

## Considered options

- **An upper bound equal to the settled rate (0.15 %/min)**, symmetric around 0: still lets a slower climb pass as settled.
- **A margin below the hard limit in which a run can't settle**: conflicts with the purpose of story 27, stopping the fan on a humid day when the room can't get any drier.

## Consequences

- Any positive rate restarts the "settled for" time, so a run can end a few minutes later when the last movement in the room was a small rise: the rate has to decay to 0 first.
- The back to the reference rule keeps its own bound of 0.2 %/min.
