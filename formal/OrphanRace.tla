---------------------------- MODULE OrphanRace ----------------------------
VARIABLES productPresent, reviewPresent, annotationPresent, pcD, pcA, pcC, seenA, seenC, lock

vars == <<productPresent, reviewPresent, annotationPresent, pcD, pcA, pcC, seenA, seenC, lock>>

TypeOK ==
  /\ productPresent \in BOOLEAN
  /\ reviewPresent \in BOOLEAN
  /\ annotationPresent \in BOOLEAN
  /\ pcD \in {"idle", "deleteReviews", "deleteAnnotations", "deleteProduct", "done"}
  /\ pcA \in {"idle", "insertReview", "done"}
  /\ pcC \in {"idle", "insertAnnotation", "done"}
  /\ seenA \in BOOLEAN
  /\ seenC \in BOOLEAN
  /\ lock \in {"none", "D", "A", "C"}

Init ==
  /\ productPresent = TRUE
  /\ reviewPresent = FALSE
  /\ annotationPresent = FALSE
  /\ pcD = "idle"
  /\ pcA = "idle"
  /\ pcC = "idle"
  /\ seenA = FALSE
  /\ seenC = FALSE
  /\ lock = "none"

DCheck ==
  /\ pcD = "idle"
  /\ lock = "none"
  /\ productPresent
  /\ pcD' = "deleteReviews"
  /\ lock' = "D"
  /\ UNCHANGED <<productPresent, reviewPresent, annotationPresent, pcA, pcC, seenA, seenC>>

DDeleteReviews ==
  /\ pcD = "deleteReviews"
  /\ lock = "D"
  /\ reviewPresent' = FALSE
  /\ pcD' = "deleteAnnotations"
  /\ UNCHANGED <<productPresent, annotationPresent, pcA, pcC, seenA, seenC, lock>>

DDeleteAnnotations ==
  /\ pcD = "deleteAnnotations"
  /\ lock = "D"
  /\ annotationPresent' = FALSE
  /\ pcD' = "deleteProduct"
  /\ UNCHANGED <<productPresent, reviewPresent, pcA, pcC, seenA, seenC, lock>>

DDeleteProduct ==
  /\ pcD = "deleteProduct"
  /\ lock = "D"
  /\ productPresent' = FALSE
  /\ pcD' = "done"
  /\ lock' = "none"
  /\ UNCHANGED <<reviewPresent, annotationPresent, pcA, pcC, seenA, seenC>>

ACheckOk ==
  /\ pcA = "idle"
  /\ lock = "none"
  /\ productPresent
  /\ seenA' = TRUE
  /\ pcA' = "insertReview"
  /\ lock' = "A"
  /\ UNCHANGED <<productPresent, reviewPresent, annotationPresent, pcD, pcC, seenC>>

ACheckFail ==
  /\ pcA = "idle"
  /\ lock = "none"
  /\ ~productPresent
  /\ seenA' = FALSE
  /\ pcA' = "done"
  /\ UNCHANGED <<productPresent, reviewPresent, annotationPresent, pcD, pcC, seenC, lock>>

AInsert ==
  /\ pcA = "insertReview"
  /\ lock = "A"
  /\ reviewPresent' = TRUE
  /\ pcA' = "done"
  /\ lock' = "none"
  /\ UNCHANGED <<productPresent, annotationPresent, pcD, pcC, seenA, seenC>>

CCheckOk ==
  /\ pcC = "idle"
  /\ lock = "none"
  /\ productPresent
  /\ seenC' = TRUE
  /\ pcC' = "insertAnnotation"
  /\ lock' = "C"
  /\ UNCHANGED <<productPresent, reviewPresent, annotationPresent, pcD, pcA, seenA>>

CCheckFail ==
  /\ pcC = "idle"
  /\ lock = "none"
  /\ ~productPresent
  /\ seenC' = FALSE
  /\ pcC' = "done"
  /\ UNCHANGED <<productPresent, reviewPresent, annotationPresent, pcD, pcA, seenA, lock>>

CInsert ==
  /\ pcC = "insertAnnotation"
  /\ lock = "C"
  /\ annotationPresent' = TRUE
  /\ pcC' = "done"
  /\ lock' = "none"
  /\ UNCHANGED <<productPresent, reviewPresent, pcD, pcA, seenA, seenC>>

Done ==
  /\ pcD = "done"
  /\ pcA = "done"
  /\ pcC = "done"
  /\ lock = "none"
  /\ UNCHANGED vars

Next == DCheck \/ DDeleteReviews \/ DDeleteAnnotations \/ DDeleteProduct
     \/ ACheckOk \/ ACheckFail \/ AInsert \/ CCheckOk \/ CCheckFail \/ CInsert \/ Done

NoOrphanReview == reviewPresent => productPresent
NoOrphanAnnotation == annotationPresent => productPresent

=============================================================================
