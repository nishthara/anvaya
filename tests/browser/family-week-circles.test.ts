import { ownCircle } from './family-week/01-own-circle'
import { theFamilyComesIn } from './family-week/03-the-family-comes-in'
import { bothParents } from './family-week/09-both-parents'
import { aCircleDeleted } from './family-week/10-a-circle-deleted'
import { theCousins } from './family-week/11-the-cousins'
import { playsChapters } from './support/family-week-played'

playsChapters([bothParents, aCircleDeleted, theCousins], { before: [ownCircle, theFamilyComesIn] })
