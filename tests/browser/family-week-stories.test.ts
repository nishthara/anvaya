import { ownCircle } from './family-week/01-own-circle'
import { theFamilyComesIn } from './family-week/03-the-family-comes-in'
import { aQuestionForPaati } from './family-week/04-a-question-for-paati'
import { aStoryForKuttima } from './family-week/08-a-story-for-kuttima'
import { playsChapters } from './support/family-week-played'

playsChapters([aQuestionForPaati, aStoryForKuttima], { before: [ownCircle, theFamilyComesIn] })
