import { PASSWORD, updateProfile } from './circles'
import type { Someone } from './circles'
import { closeAccount } from './closing'
import { sends } from './media'
import { NameRules, REPORTS } from './names-rules'
import type { Case, Read } from './names-read'
import type { By, Said } from './names-rules'
import { must } from './people'
import { BAD, badPicture, decide, dispute, lookAt, report, seeCase, takeBackReport } from './safety'
import type { World } from './world'

/** What Arjun, three relatives and an admin can do about a name and the picture beside it. */
export type Step =
  | `${By} ${Said}`
  | `${By} takes back`
  | 'lata goes'
  | 'another name'
  | 'another picture'
  | 'a held picture'
  | 'an earlier picture'
  | 'without a picture'
  | 'a held city'
  | 'asks'
  | `${'yes' | 'no'} to ${'the first' | 'the last'}`
const BY: By[] = ['suresh', 'kavya', 'lata']
const NAMES = ['Arjun', 'Bharat'] as const
const CAN_ASK = ['held', 'unsure', 'reported', 'for_admin']

const looks = ({ call }: Someone, { id, why }: Case) => lookAt(call, id, why === 'child' ? { mayShowAChild: true } : {})

/** Where all of them are. */
export interface Stage {
  world: World
  suresh: Someone
  kavya: Someone
  lakshmi: Someone
  /** Somebody else in the same circle, for this owner alone. */
  comes: (name: string) => Promise<Someone>
}

/** One owner, and what was done with their name. */
export class Owner {
  readonly rules = new NameRules()
  readonly done: Step[] = []
  private readonly pictures: string[] = []
  private lata: Someone | null = null
  private hasLataGone = false
  constructor(
    readonly who: Someone,
    private readonly on: Stage,
  ) {
    this.rules.name = NAMES[0]
  }

  /** What can be done now. */
  steps(): Step[] {
    const { rules } = this
    const said = BY.filter((by) => this.isHere(by)).flatMap((by) => [
      ...REPORTS.filter((as) => rules.maySay(by, as)).map((as): Step => `${by} ${as}`),
      ...(rules.lastOf(by) ? [`${by} takes back` as const] : []),
    ])
    const more: [boolean, Step[]][] = [
      [this.lata !== null && !this.hasLataGone, ['lata goes']],
      [this.pictures.length > 1, ['an earlier picture']],
      [CAN_ASK.includes(rules.now?.status ?? ''), ['asks']],
      [rules.cases.length > 0, ['yes to the first', 'no to the first']],
      [rules.cases.length > 1, ['yes to the last', 'no to the last']],
    ]
    const changes: Step[] = ['another name', 'another picture', 'a held picture', 'without a picture', 'a held city']
    return [...said, ...changes, ...more.flatMap(([can, steps]) => (can ? steps : []))]
  }
  /** Suresh comes first, because it is the same the other way round, and then either Kavya or Lata. */
  private isHere(by: By): boolean {
    if (by === 'suresh') return true
    // Kavya speaks as Suresh does, so never first. Lata can, and then go before anybody else has said something.
    if (by === 'kavya') return this.rules.hasSpoken('suresh') && !this.rules.hasSpoken('lata')
    return !this.rules.hasSpoken('kavya') && !this.hasLataGone
  }

  /** Only the city, which is held, may be missing. */
  isStillClosed(): boolean {
    const { now, name, picture, city } = this.rules
    return city === null && (now?.name !== name || (now.picture ?? '') !== picture)
  }

  async takes(step: Step): Promise<void> {
    this.done.push(step)
    this.rules.begins(step)
    const [by, as] = step.split(' ') as [By, Said | 'takes' | 'goes']
    if (step === 'asks') must(await dispute(this.who.call, { kind: 'person', id: this.who.id }))
    else if (step.includes(' to ')) await this.answers(step)
    else if (!BY.includes(by)) await this.changes(step)
    else if (as === 'takes') await this.takesBack(by)
    else if (as === 'goes') await this.goes()
    else await this.says(by, as)
  }

  async changes(step: string): Promise<void> {
    const { rules } = this
    if (step === 'an earlier picture') return this.goesBack()
    if (step === 'another name') rules.name = NAMES.find((one) => one !== rules.name) ?? NAMES[0]
    if (step === 'without a picture') rules.picture = ''
    else if (step.endsWith('picture')) {
      const isHeld = step.includes('held')
      const file = badPicture(`${crypto.randomUUID()} ${isHeld ? BAD : ''}`)
      rules.picture = await sends(this.on.world, this.who.call, file, { contentType: 'image/jpeg' })
      this.pictures.push(rules.picture)
      if (isHeld) rules.held.add(rules.picture)
    }
    if (step === 'a held city') {
      rules.city = `Town ${crypto.randomUUID().slice(0, 4)} ${BAD}`
      rules.held.add(rules.city)
    }
    must(await this.is(rules.picture))
  }
  private is(picture: string) {
    const { name, city } = this.rules
    return updateProfile(this.who.call, {
      ...{ name, pictureId: picture === '' ? null : picture, timeZone: null, language: 'en-IN' },
      city: city === null ? null : { name: city, country: 'IN' },
    })
  }
  /** One that was replaced is gone for good, unless others see it while a newer one waits. Then it is as it was. */
  private async goesBack(): Promise<void> {
    const earlier = this.pictures.findLast((one) => one !== this.rules.picture) ?? ''
    if ((await this.is(earlier)).ok) this.rules.picture = earlier
  }

  private async speaker(by: By): Promise<Someone> {
    if (by !== 'lata') return this.on[by]
    this.lata ??= await this.on.comes(`Lata${this.who.id}`)
    return this.lata
  }
  private async says(by: By, as: Said): Promise<void> {
    const { call } = await this.speaker(by)
    this.rules.says(must(await report(call, { kind: 'person', id: this.who.id }, as)).id, by, as)
  }
  private async takesBack(by: By): Promise<void> {
    const last = this.rules.lastOf(by)
    if (!last) throw new Error('Nothing to take back')
    must(await takeBackReport((await this.speaker(by)).call, last.id))
    this.rules.takesBack(last.id)
  }
  private async goes(): Promise<void> {
    must(await closeAccount((await this.speaker('lata')).call, { password: PASSWORD }))
    this.hasLataGone = true
  }

  /** The admin reads it first, and answers what they have read. */
  private async answers(step: Step): Promise<void> {
    const { cases, city, held } = this.rules
    const listed = step.endsWith('first') ? cases[0] : cases.at(-1)
    if (!listed) throw new Error('Nothing to answer')
    const { call } = this.on.lakshmi
    // The list can be behind what stands there now, and the page of a case isn't.
    const one = must(await seeCase(call, listed.id))
    const words = must(await looks(this.on.lakshmi, one)).words ?? ''
    const isYes = step.startsWith('yes')
    must(await decide(call, one.id, isYes ? 'open' : 'closed'))
    const isAskedOfAll = one.part !== null && cases.some(({ id, part }) => id !== one.id && part === null)
    if (isYes && city !== null && words.includes(city) && !isAskedOfAll) held.delete(city)
    this.rules.answers(one, this.whatIsRead(one, words), isYes)
  }
  /** A yes to a name is for all that the admin read, so also for a newer picture beside it. */
  private whatIsRead({ id, part }: Case, words: string): Read {
    const { pictureOf } = this.rules
    const name = NAMES.find((each) => words.startsWith(each)) ?? ''
    if (part?.startsWith('picture')) return { name, beside: pictureOf.get(id) ?? '' }
    return { name, beside: this.rules.besideOf(name) }
  }

  /** All that is wrong now. */
  async broken(): Promise<string[]> {
    const unread = []
    for (const one of this.rules.cases) {
      const looked = await looks(this.on.lakshmi, one)
      if (!looked.ok) unread.push(`an admin can't read the case about ${String(one.part)}: ${looked.error}`)
      const name = looked.ok && NAMES.find((each) => looked.data.words?.startsWith(each))
      if (name) this.rules.nameOf.set(one.id, name)
    }
    return [...unread, ...this.rules.broken()]
  }
}
