import { ownCircle } from './family-week/01-own-circle'
import { theFamilyComesIn } from './family-week/03-the-family-comes-in'
import { aQuestionForPaati } from './family-week/04-a-question-for-paati'
import { paatiTalksToAnvaya } from './family-week/15-paati-talks-to-anvaya'
import { playsChapters } from './support/family-week-played'

playsChapters([paatiTalksToAnvaya], { before: [ownCircle, theFamilyComesIn, aQuestionForPaati] })
