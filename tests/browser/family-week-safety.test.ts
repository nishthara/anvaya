import { ownCircle } from './family-week/01-own-circle'
import { theFamilyComesIn } from './family-week/03-the-family-comes-in'
import { somethingIsWrong } from './family-week/12-something-is-wrong'
import { playsChapters } from './support/family-week-played'

playsChapters([somethingIsWrong], { before: [ownCircle, theFamilyComesIn] })
