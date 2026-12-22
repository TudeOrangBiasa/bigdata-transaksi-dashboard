# OrphanRace

TLC reached 71 states and 129 steps. The chart draws 71 states and 120 arrows.
The chart does not draw 9 steps that stay in one chart state.

## NoOrphanReview breaks
The shortest path has 6 steps:
0. annotationPresent=FALSE productPresent=TRUE seenA=FALSE seenC=FALSE reviewPresent=FALSE pcA="idle" pcC="idle" pcD="idle"
1. ACheck: annotationPresent=FALSE productPresent=TRUE seenA=TRUE seenC=FALSE reviewPresent=FALSE pcA="insertReview" pcC="idle" pcD="idle"
2. DCheck: annotationPresent=FALSE productPresent=TRUE seenA=TRUE seenC=FALSE reviewPresent=FALSE pcA="insertReview" pcC="idle" pcD="deleteReviews"
3. DDeleteReviews: annotationPresent=FALSE productPresent=TRUE seenA=TRUE seenC=FALSE reviewPresent=FALSE pcA="insertReview" pcC="idle" pcD="deleteAnnotations"
4. AInsert: annotationPresent=FALSE productPresent=TRUE seenA=TRUE seenC=FALSE reviewPresent=TRUE pcA="done" pcC="idle" pcD="deleteAnnotations"
5. DDeleteAnnotations: annotationPresent=FALSE productPresent=TRUE seenA=TRUE seenC=FALSE reviewPresent=TRUE pcA="done" pcC="idle" pcD="deleteProduct"
6. DDeleteProduct: annotationPresent=FALSE productPresent=FALSE seenA=TRUE seenC=FALSE reviewPresent=TRUE pcA="done" pcC="idle" pcD="done"

## NoOrphanAnnotation breaks
The shortest path has 6 steps:
0. annotationPresent=FALSE productPresent=TRUE seenA=FALSE seenC=FALSE reviewPresent=FALSE pcA="idle" pcC="idle" pcD="idle"
1. CCheck: annotationPresent=FALSE productPresent=TRUE seenA=FALSE seenC=TRUE reviewPresent=FALSE pcA="idle" pcC="insertAnnotation" pcD="idle"
2. DCheck: annotationPresent=FALSE productPresent=TRUE seenA=FALSE seenC=TRUE reviewPresent=FALSE pcA="idle" pcC="insertAnnotation" pcD="deleteReviews"
3. DDeleteReviews: annotationPresent=FALSE productPresent=TRUE seenA=FALSE seenC=TRUE reviewPresent=FALSE pcA="idle" pcC="insertAnnotation" pcD="deleteAnnotations"
4. DDeleteAnnotations: annotationPresent=FALSE productPresent=TRUE seenA=FALSE seenC=TRUE reviewPresent=FALSE pcA="idle" pcC="insertAnnotation" pcD="deleteProduct"
5. CInsert: annotationPresent=TRUE productPresent=TRUE seenA=FALSE seenC=TRUE reviewPresent=FALSE pcA="idle" pcC="done" pcD="deleteProduct"
6. DDeleteProduct: annotationPresent=TRUE productPresent=FALSE seenA=FALSE seenC=TRUE reviewPresent=FALSE pcA="idle" pcC="done" pcD="done"

## Rules that hold
TypeOK, NoDeadlock
