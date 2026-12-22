---------------------------- MODULE MetadataRace ----------------------------
VARIABLES productName, reviewPresent, reviewName, seenName, pcP, pcC

vars == <<productName, reviewPresent, reviewName, seenName, pcP, pcC>>

TypeOK ==
  /\ productName \in {"A", "B"}
  /\ reviewPresent \in BOOLEAN
  /\ reviewName \in {"A", "B"}
  /\ seenName \in {"A", "B"}
  /\ pcP \in {"idle", "updateReviews", "done"}
  /\ pcC \in {"idle", "insert", "done"}

Init ==
  /\ productName = "A"
  /\ reviewPresent = FALSE
  /\ reviewName = "A"
  /\ seenName = "A"
  /\ pcP = "idle"
  /\ pcC = "idle"

PatchProduct ==
  /\ pcP = "idle"
  /\ productName' = "B"
  /\ pcP' = "updateReviews"
  /\ UNCHANGED <<reviewPresent, reviewName, seenName, pcC>>

PatchReviews ==
  /\ pcP = "updateReviews"
  /\ IF reviewPresent THEN reviewName' = "B" ELSE UNCHANGED reviewName
  /\ pcP' = "done"
  /\ UNCHANGED <<productName, reviewPresent, seenName, pcC>>

CreateRead ==
  /\ pcC = "idle"
  /\ seenName' = productName
  /\ pcC' = "insert"
  /\ UNCHANGED <<productName, reviewPresent, reviewName, pcP>>

CreateInsert ==
  /\ pcC = "insert"
  /\ reviewPresent' = TRUE
  /\ reviewName' = seenName
  /\ pcC' = "done"
  /\ UNCHANGED <<productName, seenName, pcP>>

Done ==
  /\ pcP = "done"
  /\ pcC = "done"
  /\ UNCHANGED vars

Next == PatchProduct \/ PatchReviews \/ CreateRead \/ CreateInsert \/ Done

MetadataConsistent == reviewPresent => reviewName = productName

=============================================================================
