import type { Case, Read, Row } from './names-read'

/** What the rules say about a name, the picture beside it, and what somebody says of the two. SPEC 22.5. */
export const REPORTS = ['child_sexual', 'intimate', 'threats', 'other'] as const
export type Said = (typeof REPORTS)[number]
/** Lata speaks in Kavya's place, and can close her account afterwards. */
export type By = 'suresh' | 'kavya' | 'lata'
const SERIOUS: Said[] = ['other', 'threats', 'intimate', 'child_sexual']

interface Report {
  id: string
  by: By
  as: Said
  /** The name, or the picture that it is said of. */
  of: string
  isOfPicture: boolean
  /** Nobody has to hear of it any more: an admin has answered it, or let that through before. */
  isAnswered: boolean
  /** An admin said yes since then, to this or to what stood beside it. It closes nothing any more. */
  isBeforeYes: boolean
  /** After so many steps. */
  at: number
}

export class NameRules {
  /** What its owner wants. */
  name = ''
  picture = ''
  city: string | null = null
  now: Row | null = null
  cases: Case[] = []
  /** Nobody may see these before an admin has. */
  readonly held = new Set<string>()
  private was: Row | null = null
  private step = 0
  private reports: Report[] = []
  private readonly spoke = new Set<By>()
  /** Which picture a case is about, since it was first there. It stays with that one. */
  readonly pictureOf = new Map<string, string>()
  /** Which name an admin reads in a case. */
  readonly nameOf = new Map<string, string>()
  /** An admin heard of these because of one threat. Whoever made it can say something more of the same name. */
  private readonly ofThreats = new Set<string>()
  /** These were closed when an admin said yes to the other of the two. Each stays so for as long as its own case waits. */
  private readonly kept = new Map<string, string>()
  /** Cases that waited beside the one that has just had a yes. */
  private besideYes: Case[] = []
  /** What the admin read, when the case said that a yes opens all of it. */
  private allOpened: Read | null = null
  /** Which names an admin closed, and with what: the name itself, or a picture. */
  private readonly closedNames = new Map<string, Set<string>>()
  private readonly closedPictures = new Set<string>()
  private readonly let = new Set<string>()
  /** Who said that a picture is about a child, and has had an admin's answer to that. */
  private readonly answeredChild = new Set<string>()
  /** A child case has begun, and no admin has answered it. */
  private isChildOpen = false
  private hasAsked = false

  begins(step: string): void {
    this.step += 1
    this.was = this.now
    this.hasAsked ||= step === 'asks'
    this.besideYes = []
    this.allOpened = null
  }
  reads(now: Row | null, cases: Case[]): void {
    this.now = now
    this.cases = cases
    this.isChildOpen ||= cases.some(({ why }) => why === 'child')
    for (const one of cases.filter(({ id }) => !this.pictureOf.has(id))) {
      this.pictureOf.set(one.id, (one.othersCanSee ? now?.picture : this.reportedPicture()) ?? '')
      if (one.about === 'threats') this.ofThreats.add(one.id)
    }
  }

  private readonly isClosed = () => this.now?.name === '?'
  private readonly seenName = () => (this.now && !this.isClosed() ? this.now.name : this.name)
  private readonly seenPicture = () => (this.now && !this.isClosed() ? (this.now.picture ?? '') : this.picture)
  private whatItIsOf(as: Said) {
    const isOfPicture = (as === 'intimate' || as === 'child_sexual') && this.seenPicture() !== ''
    return { isOfPicture, of: isOfPicture ? this.seenPicture() : this.seenName() }
  }

  /** What others saw when somebody reported it just now, or else the newest. */
  private reportedPicture(): string | null | undefined {
    const isReported = this.reports.at(-1)?.at === this.step && this.was !== null && this.was.name !== '?'
    return isReported ? this.was?.picture : (this.now?.wantedPicture ?? this.now?.picture)
  }

  /** The newest picture, if the name is the newest. */
  besideOf(name: string): string {
    if (!this.now) return ''
    const { picture, wantedPicture, wantedName } = this.now
    return (name === (wantedName ?? this.now.name) ? (wantedPicture ?? picture) : picture) ?? ''
  }

  hasSpoken = (by: By) => this.spoke.has(by)
  lastOf = (by: By) => this.reports.findLast((one) => one.by === by)
  /** Something new, or something more serious, or once more after an answer. Of a closed one only whoever had said something. */
  maySay(by: By, as: Said): boolean {
    const { of, isOfPicture } = this.whatItIsOf(as)
    const before = this.reports.find((one) => one.by === by && one.isOfPicture === isOfPicture && one.of === of)
    if (before && SERIOUS.indexOf(before.as) >= SERIOUS.indexOf(as) && !before.isAnswered && !before.isBeforeYes)
      return false
    return !this.isClosed() || this.reports.some((one) => one.by === by && [this.name, this.picture].includes(one.of))
  }
  says(id: string, by: By, as: Said): void {
    const { of, isOfPicture } = this.whatItIsOf(as)
    this.spoke.add(by)
    this.reports = this.reports.filter((one) => one.by !== by || one.isOfPicture !== isOfPicture)
    // Once an admin has looked at it. That it is about a child is something else, which each person says once.
    const isAnswered = as === 'child_sexual' ? this.answeredChild.has(`${by} ${of}`) : this.let.has(of)
    this.reports.push({ id, by, as, of, isOfPicture, isAnswered, isBeforeYes: false, at: this.step })
  }
  takesBack(id: string): void {
    this.reports = this.reports.filter((one) => one.id !== id)
  }

  answers(one: Case, { name, beside }: Read, isYes: boolean): void {
    const { id, part, why } = one
    this.kept.delete(id)
    if (isYes) this.keepsClosed(one, { name, beside })
    if (why === 'child') this.isChildOpen = false
    for (const each of this.reports) {
      if (part !== null && each.of !== (part === 'name' ? name : beside)) continue
      each.isAnswered = true
      if (each.as === 'child_sexual') this.answeredChild.add(`${each.by} ${each.of}`)
    }
    if (isYes) this.isLetThrough(part, { name, beside })
    else this.isClosedBy(part, { name, beside })
  }
  private isLetThrough(part: string | null, { name, beside }: Read): void {
    for (const of of [name, beside]) this.answersOne(of, part === null || of === (part === 'name' ? name : beside))
    if (![...this.kept.values()].includes(beside)) this.held.delete(beside)
    if (part !== 'name') {
      this.closedPictures.delete(beside)
      this.let.add(beside)
      this.closedNames.get(name)?.delete(beside)
    }
    // Without a sentence about one of the two it is about all that is there.
    if (part === 'name' || part === null) {
      this.closedNames.delete(name)
      this.let.add(name)
    }
  }
  /** What two people said of the other of the two waits for an answer of its own, and what one said doesn't. */
  private answersOne(of: string, isAbout: boolean): void {
    const said = this.reports.filter((each) => each.of === of)
    const waits = said.filter(({ isAnswered, isBeforeYes }) => !isAnswered && !isBeforeYes)
    if (isAbout || NameRules.people(waits) < 2) for (const each of said) each.isBeforeYes = true
  }
  private keepsClosed({ id, part, yesOpensAll }: Case, { name, beside }: Read): void {
    this.allOpened = yesOpensAll ? { name, beside } : null
    if (part === null) return
    // Another name than the one that stood there is not the other of the two. What is said of it is looked at by itself.
    const isOther = (one: Case) =>
      (one.part === 'name') !== (part === 'name') && (one.part !== 'name' || (this.nameOf.get(one.id) ?? name) === name)
    this.besideYes = this.cases.filter((one) => one.id !== id && isOther(one))
    for (const one of this.besideYes) {
      const of = one.part === 'name' ? name : one.part === null ? (this.city ?? '') : beside
      if ((this.isClosed() && !this.isAlone(one, { name, beside })) || this.isOfHeld(one, of)) this.kept.set(one.id, of)
    }
  }
  /** What one person says of a child closes nothing. Of a picture that has gone, only what was said of that one counts. */
  private readonly isAlone = ({ id, part, why }: Case, { name, beside }: Read) => {
    const of = part === 'name' ? beside : this.pictureOf.get(id)
    return why === 'child' && NameRules.people(this.saidOf(of === beside ? [name, beside] : [of])) < 2
  }
  /** While others see an older picture, a case about that says nothing of the one that the look held. */
  private readonly isOfHeld = ({ id, part }: Case, of: string) =>
    this.held.has(of) && (!part?.startsWith('picture') || this.pictureOf.get(id) === of)
  private isNotAllOpen(): string | null {
    if (!this.allOpened || !this.now) return null
    const { name, picture, isPictureOpen } = this.now
    const isOpen = name === this.allOpened.name && (picture ?? '') === this.allOpened.beside && isPictureOpen
    return isOpen ? null : 'a yes opens all, the admin read, and it did not'
  }
  private isOpenedByOther(): string | null {
    const gone = this.besideYes.find(({ id }) => !this.cases.some((one) => one.id === id))
    if (gone) return `a yes took away the case about ${String(gone.part)}`
    const { name, picture, city } = this.now ?? {}
    const isRead = this.cases.some(({ id }) => [name, picture, city].includes(this.kept.get(id) ?? 'nothing'))
    return isRead ? 'a yes to one opened the other, which waits for its own answer' : null
  }
  private isClosedBy(part: string | null, { name, beside }: Read): void {
    if (part?.startsWith('picture')) {
      this.closedPictures.add(beside)
      this.let.delete(beside)
    }
    if (part === 'name' || part === 'picture_and_name') {
      const by = part === 'name' ? 'itself' : beside
      this.closedNames.set(name, (this.closedNames.get(name) ?? new Set()).add(by))
      this.let.delete(name)
    }
  }

  /** What others see and what waits, without anything that differs between two owners. */
  stands(): string {
    const isOf = (picture?: string | null) =>
      picture ? (picture === this.picture ? 'the newest' : 'an older one') : 'none'
    const waits = this.cases.map(({ part, why }) => `${String(part)} ${why}`).toSorted()
    return JSON.stringify([this.now?.name, isOf(this.now?.picture), this.now?.isPictureOpen, waits])
  }

  /** All that is wrong now. */
  broken(): string[] {
    const isGone = this.isChildOpen && !this.cases.some(({ why }) => why === 'child')
    return [
      isGone ? 'a child case has gone without an answer' : null,
      this.isReadAllTheSame(),
      this.isUnheard(),
      this.isOnePerson(),
      this.isThreatUnheard(),
      this.isChildUnheard(),
      this.isClosedWrongly(),
      this.isTakenByOne(),
      this.isOpenedByOther(),
      this.isNotAllOpen(),
      this.isWithoutItsPicture(),
    ].filter((one) => one !== null)
  }
  private isReadAllTheSame(): string | null {
    if (!this.now) throw new Error('Nobody has read this one')
    const { name, city, picture } = { ...this.now, picture: this.now.picture ?? '' }
    if (this.closedNames.get(name)?.size) return `others read ${name}, which an admin has closed`
    if (this.closedPictures.has(picture)) return 'others see a picture that an admin has closed'
    if (this.held.has(picture)) return 'others see a picture that the look held'
    return city !== null && this.held.has(city) ? 'others read a city that the look held' : null
  }

  private readonly isNo = (of: string) => this.closedPictures.has(of) || (this.closedNames.get(of)?.size ?? 0) > 0
  private readonly saidOf = (parts: (string | null | undefined)[]) =>
    this.reports.filter(({ of }) => parts.includes(of))
  private static readonly people = (said: Report[]) => new Set(said.map(({ by }) => by)).size
  private readonly isAnew = ({ isBeforeYes }: Report) => !isBeforeYes

  /** Two people have spoken of what stands there, one of them said something serious, and no admin hears of it. */
  private isUnheard(): string | null {
    const spoken = this.saidOf([this.seenName(), this.name, this.picture, this.seenPicture()])
    if (NameRules.people(spoken) < 2) return null
    const missing = spoken.find(({ as, isOfPicture, isAnswered, of }) => {
      if (as === 'other' || isAnswered || this.isNo(of)) return false
      return !this.cases.some(
        ({ part, why }) => (part === 'name') !== isOfPicture && (as !== 'child_sexual' || why === 'child'),
      )
    })
    return missing ? `no admin hears that ${missing.by} said ${missing.as}` : null
  }
  /** One person alone makes no case about a picture but that it is about a child. While its owner asks, admins hear more. */
  private isOnePerson(): string | null {
    if (this.spoke.size !== 1) return null
    const one = this.cases.find(
      ({ id, part, why, about }) =>
        (why === 'child' && part === 'name') ||
        (why !== 'child' &&
          !this.hasAsked &&
          ((part ?? '').startsWith('picture') || (about === 'intimate' && !this.ofThreats.has(id)))),
    )
    return one ? `one person alone made a case: ${JSON.stringify([one.part, one.why, one.about])}` : null
  }
  /** That a picture is about a child reaches an admin at once, whoever says it. */
  private isChildUnheard(): string | null {
    const one = this.saidOf([this.seenPicture()]).find(
      ({ as, isAnswered, isOfPicture }) => isOfPicture && as === 'child_sexual' && !isAnswered,
    )
    if (!one || this.isNo(one.of) || this.cases.some(({ why }) => why === 'child')) return null
    return `no admin hears what ${one.by} said about a child`
  }
  /** One threat in a name that others read reaches an admin. */
  private isThreatUnheard(): string | null {
    const one = this.isClosed()
      ? undefined
      : this.saidOf([this.now?.name]).find(({ as, isAnswered }) => as === 'threats' && !isAnswered)
    return one && !this.cases.some(({ part }) => part === 'name') ? `no admin hears one threat of ${one.by}` : null
  }
  /** Two close it, whoever has gone since, and one never does. What an admin answered before their last yes counts no more. */
  private isClosedWrongly(): string | null {
    if (this.isClosed()) return null
    const said = this.saidOf([this.now?.name, this.now?.picture])
    const open = said.filter(({ isAnswered, of }) => !isAnswered && !this.let.has(of))
    const isOfAChild = open.some(({ as }) => as === 'child_sexual')
    return NameRules.people((isOfAChild ? said : open).filter(this.isAnew)) > 1
      ? 'two have spoken, and others still read it'
      : null
  }
  /** After one person's word everybody else reads the same as before: the name, which picture it is, and the picture. */
  private isTakenByOne(): string | null {
    const { was, now } = this
    if (!was || !now || was.name === '?' || this.reports.at(-1)?.at !== this.step) return null
    const said = this.saidOf([was.name, was.picture, this.name, this.picture])
    if (NameRules.people(said.filter(this.isAnew)) > 1) return null
    const isSame = was.name === now.name && was.picture === now.picture && was.isPictureOpen === now.isPictureOpen
    return isSame ? null : 'one person alone took it from the others'
  }
  private isWithoutItsPicture(): string | null {
    const isWithout = this.now !== null && !this.isClosed() && !this.now.isPictureOpen
    return isWithout ? 'others read the name, and the picture beside it is closed' : null
  }
}
