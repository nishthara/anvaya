import { ownCircle } from './family-week/01-own-circle'
import { theFamilyComesIn } from './family-week/03-the-family-comes-in'
import { aQuestionForPaati } from './family-week/04-a-question-for-paati'
import { readAloud } from './family-week/13-read-aloud'
import { aStoryHidden } from './family-week/14-a-story-hidden'
import { playsChapters } from './support/family-week-played'

playsChapters([readAloud, aStoryHidden], { before: [ownCircle, theFamilyComesIn, aQuestionForPaati] })
