---------------------------- MODULE MetadataRace ----------------------------
VARIABLES productName, reviewPresent, reviewName, seenName, pcP, pcC, lock

vars == <<productName, reviewPresent, reviewName, seenName, pcP, pcC, lock>>

TypeOK ==
  /\ productName \in {"A", "B"}
  /\ reviewPresent \in BOOLEAN
  /\ reviewName \in {"A", "B"}
  /\ seenName \in {"A", "B"}
  /\ pcP \in {"idle", "updateReviews", "done"}
  /\ pcC \in {"idle", "insert", "done"}
  /\ lock \in {"none", "P", "C"}

Init ==
  /\ productName = "A"
  /\ reviewPresent = FALSE
  /\ reviewName = "A"
  /\ seenName = "A"
  /\ pcP = "idle"
  /\ pcC = "idle"
  /\ lock = "none"

PatchProduct ==
  /\ pcP = "idle"
  /\ lock = "none"
  /\ productName' = "B"
  /\ pcP' = "updateReviews"
  /\ lock' = "P"
  /\ UNCHANGED <<reviewPresent, reviewName, seenName, pcC>>

PatchReviews ==
  /\ pcP = "updateReviews"
  /\ lock = "P"
  /\ IF reviewPresent THEN reviewName' = "B" ELSE UNCHANGED reviewName
  /\ pcP' = "done"
  /\ lock' = "none"
  /\ UNCHANGED <<productName, reviewPresent, seenName, pcC>>

CreateRead ==
  /\ pcC = "idle"
  /\ lock = "none"
  /\ seenName' = productName
  /\ pcC' = "insert"
  /\ lock' = "C"
  /\ UNCHANGED <<productName, reviewPresent, reviewName, pcP>>

CreateInsert ==
  /\ pcC = "insert"
  /\ lock = "C"
  /\ reviewPresent' = TRUE
  /\ reviewName' = seenName
  /\ pcC' = "done"
  /\ lock' = "none"
  /\ UNCHANGED <<productName, seenName, pcP>>

Done ==
  /\ pcP = "done"
  /\ pcC = "done"
  /\ lock = "none"
  /\ UNCHANGED vars

Next == PatchProduct \/ PatchReviews \/ CreateRead \/ CreateInsert \/ Done

AtRest ==
  /\ lock = "none"
  /\ pcP \in {"idle", "done"}
  /\ pcC \in {"idle", "done"}

MetadataConsistent == AtRest => (reviewPresent => reviewName = productName)

=============================================================================
