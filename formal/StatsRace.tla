---------------------------- MODULE StatsRace ----------------------------
EXTENDS Naturals, FiniteSets

VARIABLES reviews, pcA, pcB, snapA, snapB, stored, lock

vars == <<reviews, pcA, pcB, snapA, snapB, stored, lock>>
ReviewIds == {"r1", "r2"}

Actual == Cardinality({r \in ReviewIds : reviews[r]})

TypeOK ==
  /\ reviews \in [ReviewIds -> BOOLEAN]
  /\ pcA \in {"idle", "read", "write", "done"}
  /\ pcB \in {"idle", "read", "write", "done"}
  /\ snapA \in 0..2
  /\ snapB \in 0..2
  /\ stored \in 0..2
  /\ lock \in {"none", "A", "B"}

Init ==
  /\ reviews = [r \in ReviewIds |-> FALSE]
  /\ pcA = "idle"
  /\ pcB = "idle"
  /\ snapA = 0
  /\ snapB = 0
  /\ stored = 0
  /\ lock = "none"

AddA ==
  /\ pcA = "idle"
  /\ lock = "none"
  /\ ~reviews["r1"]
  /\ reviews' = [reviews EXCEPT !["r1"] = TRUE]
  /\ pcA' = "read"
  /\ lock' = "A"
  /\ UNCHANGED <<pcB, snapA, snapB, stored>>

ReadA ==
  /\ pcA = "read"
  /\ lock = "A"
  /\ snapA' = Actual
  /\ pcA' = "write"
  /\ UNCHANGED <<reviews, pcB, snapB, stored, lock>>

WriteA ==
  /\ pcA = "write"
  /\ lock = "A"
  /\ stored' = snapA
  /\ pcA' = "done"
  /\ lock' = "none"
  /\ UNCHANGED <<reviews, pcB, snapA, snapB>>

AddB ==
  /\ pcB = "idle"
  /\ lock = "none"
  /\ ~reviews["r2"]
  /\ reviews' = [reviews EXCEPT !["r2"] = TRUE]
  /\ pcB' = "read"
  /\ lock' = "B"
  /\ UNCHANGED <<pcA, snapA, snapB, stored>>

ReadB ==
  /\ pcB = "read"
  /\ lock = "B"
  /\ snapB' = Actual
  /\ pcB' = "write"
  /\ UNCHANGED <<reviews, pcA, snapA, stored, lock>>

WriteB ==
  /\ pcB = "write"
  /\ lock = "B"
  /\ stored' = snapB
  /\ pcB' = "done"
  /\ lock' = "none"
  /\ UNCHANGED <<reviews, pcA, snapA, snapB>>

Done ==
  /\ pcA = "done"
  /\ pcB = "done"
  /\ lock = "none"
  /\ UNCHANGED vars

Next == AddA \/ ReadA \/ WriteA \/ AddB \/ ReadB \/ WriteB \/ Done

AtRest ==
  /\ pcA \in {"idle", "done"}
  /\ pcB \in {"idle", "done"}

StatsAtRest == AtRest => stored = Actual

=============================================================================
