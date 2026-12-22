# StatsRace

TLC reached 30 states and 43 steps. The chart draws 30 states and 38 arrows.
The chart does not draw 5 steps that stay in one chart state.

## StatsAtRest breaks
The shortest path has 6 steps:
0. reviews=[r1 |-> FALSE, r2 |-> FALSE] snapA=0 snapB=0 stored=0 pcA="idle" pcB="idle"
1. AddA: reviews=[r1 |-> TRUE, r2 |-> FALSE] snapA=0 snapB=0 stored=0 pcA="read" pcB="idle"
2. ReadA: reviews=[r1 |-> TRUE, r2 |-> FALSE] snapA=1 snapB=0 stored=0 pcA="write" pcB="idle"
3. AddB: reviews=[r1 |-> TRUE, r2 |-> TRUE] snapA=1 snapB=0 stored=0 pcA="write" pcB="read"
4. ReadB: reviews=[r1 |-> TRUE, r2 |-> TRUE] snapA=1 snapB=2 stored=0 pcA="write" pcB="write"
5. WriteB: reviews=[r1 |-> TRUE, r2 |-> TRUE] snapA=1 snapB=2 stored=2 pcA="write" pcB="done"
6. WriteA: reviews=[r1 |-> TRUE, r2 |-> TRUE] snapA=1 snapB=2 stored=1 pcA="done" pcB="done"

## Rules that hold
TypeOK, NoDeadlock
