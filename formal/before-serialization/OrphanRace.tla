---------------------------- MODULE OrphanRace ----------------------------
VARIABLES productPresent, reviewPresent, annotationPresent, pcD, pcA, pcC, seenA, seenC

vars == <<productPresent, reviewPresent, annotationPresent, pcD, pcA, pcC, seenA, seenC>>

TypeOK ==
  /\ productPresent \in BOOLEAN
  /\ reviewPresent \in BOOLEAN
  /\ annotationPresent \in BOOLEAN
  /\ pcD \in {"idle", "deleteReviews", "deleteAnnotations", "deleteProduct", "done"}
  /\ pcA \in {"idle", "insertReview", "done"}
  /\ pcC \in {"idle", "insertAnnotation", "done"}
  /\ seenA \in BOOLEAN
  /\ seenC \in BOOLEAN

Init ==
  /\ productPresent = TRUE
  /\ reviewPresent = FALSE
  /\ annotationPresent = FALSE
  /\ pcD = "idle"
  /\ pcA = "idle"
  /\ pcC = "idle"
  /\ seenA = FALSE
  /\ seenC = FALSE

DCheck ==
  /\ pcD = "idle"
  /\ productPresent
  /\ pcD' = "deleteReviews"
  /\ UNCHANGED <<productPresent, reviewPresent, annotationPresent, pcA, pcC, seenA, seenC>>

DDeleteReviews ==
  /\ pcD = "deleteReviews"
  /\ reviewPresent' = FALSE
  /\ pcD' = "deleteAnnotations"
  /\ UNCHANGED <<productPresent, annotationPresent, pcA, pcC, seenA, seenC>>

DDeleteAnnotations ==
  /\ pcD = "deleteAnnotations"
  /\ annotationPresent' = FALSE
  /\ pcD' = "deleteProduct"
  /\ UNCHANGED <<productPresent, reviewPresent, pcA, pcC, seenA, seenC>>

DDeleteProduct ==
  /\ pcD = "deleteProduct"
  /\ productPresent' = FALSE
  /\ pcD' = "done"
  /\ UNCHANGED <<reviewPresent, annotationPresent, pcA, pcC, seenA, seenC>>

ACheck ==
  /\ pcA = "idle"
  /\ seenA' = productPresent
  /\ pcA' = IF productPresent THEN "insertReview" ELSE "done"
  /\ UNCHANGED <<productPresent, reviewPresent, annotationPresent, pcD, pcC, seenC>>

AInsert ==
  /\ pcA = "insertReview"
  /\ reviewPresent' = TRUE
  /\ pcA' = "done"
  /\ UNCHANGED <<productPresent, annotationPresent, pcD, pcC, seenA, seenC>>

CCheck ==
  /\ pcC = "idle"
  /\ seenC' = productPresent
  /\ pcC' = IF productPresent THEN "insertAnnotation" ELSE "done"
  /\ UNCHANGED <<productPresent, reviewPresent, annotationPresent, pcD, pcA, seenA>>

CInsert ==
  /\ pcC = "insertAnnotation"
  /\ annotationPresent' = TRUE
  /\ pcC' = "done"
  /\ UNCHANGED <<productPresent, reviewPresent, pcD, pcA, seenA, seenC>>

Done ==
  /\ pcD = "done"
  /\ pcA = "done"
  /\ pcC = "done"
  /\ UNCHANGED vars

Next == DCheck \/ DDeleteReviews \/ DDeleteAnnotations \/ DDeleteProduct
     \/ ACheck \/ AInsert \/ CCheck \/ CInsert \/ Done

NoOrphanReview == reviewPresent => productPresent
NoOrphanAnnotation == annotationPresent => productPresent

=============================================================================
