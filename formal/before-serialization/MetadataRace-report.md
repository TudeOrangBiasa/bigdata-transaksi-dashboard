# MetadataRace

TLC reached 14 states and 19 steps. The chart draws 14 states and 16 arrows.
The chart does not draw 3 steps that stay in one chart state.

## MetadataConsistent breaks
The shortest path has 3 steps:
0. pcP="idle" productName="A" seenName="A" reviewPresent=FALSE pcC="idle" reviewName="A"
1. CreateRead: pcP="idle" productName="A" seenName="A" reviewPresent=FALSE pcC="insert" reviewName="A"
2. CreateInsert: pcP="idle" productName="A" seenName="A" reviewPresent=TRUE pcC="done" reviewName="A"
3. PatchProduct: pcP="updateReviews" productName="B" seenName="A" reviewPresent=TRUE pcC="done" reviewName="A"

## Rules that hold
TypeOK, NoDeadlock
