---------------------------- MODULE StatsRace ----------------------------
EXTENDS Naturals, FiniteSets

VARIABLES reviews, pcA, pcB, snapA, snapB, stored

vars == <<reviews, pcA, pcB, snapA, snapB, stored>>
ReviewIds == {"r1", "r2"}

Actual == Cardinality({r \in ReviewIds : reviews[r]})

TypeOK ==
  /\ reviews \in [ReviewIds -> BOOLEAN]
  /\ pcA \in {"idle", "read", "write", "done"}
  /\ pcB \in {"idle", "read", "write", "done"}
  /\ snapA \in 0..2
  /\ snapB \in 0..2
  /\ stored \in 0..2

Init ==
  /\ reviews = [r \in ReviewIds |-> FALSE]
  /\ pcA = "idle"
  /\ pcB = "idle"
  /\ snapA = 0
  /\ snapB = 0
  /\ stored = 0

AddA ==
  /\ pcA = "idle"
  /\ ~reviews["r1"]
  /\ reviews' = [reviews EXCEPT !["r1"] = TRUE]
  /\ pcA' = "read"
  /\ UNCHANGED <<pcB, snapA, snapB, stored>>

ReadA ==
  /\ pcA = "read"
  /\ snapA' = Actual
  /\ pcA' = "write"
  /\ UNCHANGED <<reviews, pcB, snapB, stored>>

WriteA ==
  /\ pcA = "write"
  /\ stored' = snapA
  /\ pcA' = "done"
  /\ UNCHANGED <<reviews, pcB, snapA, snapB>>

AddB ==
  /\ pcB = "idle"
  /\ ~reviews["r2"]
  /\ reviews' = [reviews EXCEPT !["r2"] = TRUE]
  /\ pcB' = "read"
  /\ UNCHANGED <<pcA, snapA, snapB, stored>>

ReadB ==
  /\ pcB = "read"
  /\ snapB' = Actual
  /\ pcB' = "write"
  /\ UNCHANGED <<reviews, pcA, snapA, stored>>

WriteB ==
  /\ pcB = "write"
  /\ stored' = snapB
  /\ pcB' = "done"
  /\ UNCHANGED <<reviews, pcA, snapA, snapB>>

Done ==
  /\ pcA = "done"
  /\ pcB = "done"
  /\ UNCHANGED vars

Next == AddA \/ ReadA \/ WriteA \/ AddB \/ ReadB \/ WriteB \/ Done

AtRest ==
  /\ pcA \in {"idle", "done"}
  /\ pcB \in {"idle", "done"}

StatsAtRest == AtRest => stored = Actual

=============================================================================
