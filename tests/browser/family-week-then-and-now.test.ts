import { ownCircle } from './family-week/01-own-circle'
import { theFamilyComesIn } from './family-week/03-the-family-comes-in'
import { yearsAgo } from './family-week/05-years-ago'
import { nowOnADayAndSlowly } from './family-week/06-now-on-a-day-and-slowly'
import { playsChapters } from './support/family-week-played'

playsChapters([theFamilyComesIn, yearsAgo, nowOnADayAndSlowly], { before: [ownCircle] })
