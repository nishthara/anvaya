import { isClosedFile } from '../../api/src/access/safe'
import { newPerson, relativeIn, startAlone } from './circles'
import { Owner } from './names-owner'
import type { Stage, Step } from './names-owner'
import type { Case, Row } from './names-read'
import { must } from './people'
import { admin, seeCases } from './safety'
import { createWorld } from './world'
import type { World } from './world'

const MANY = 1e7
/** Nobody has a limit for the day. */
const forgetsTries = (world: World) => world.db.query('delete from guess')

async function home(): Promise<Stage> {
  const world = await createWorld({
    ...{ newAccountsDailyMax: MANY, newAccountsNetworkMax: MANY, dailyLimitPaise: MANY },
    ...{ safetyPersonDailyPaise: MANY, safetyDailyLimitPaise: MANY },
  })
  const meera = await newPerson(world, 'Meera')
  const circle = must(await startAlone(meera.call, 'Raman family'))
  const suresh = await relativeIn(world, circle, 'Suresh')
  const kavya = await relativeIn(world, circle, 'Kavya')
  return { world, suresh, kavya, lakshmi: await admin(world), comes: (name) => relativeIn(world, circle, name) }
}

const SEEN = `select person.id, name, wanted_name as "wantedName", picture_id as picture, wanted_picture_id as "wantedPicture",
    city_name as city, status, not exists (
      select 1 from media where media.id = person.picture_id and ${isClosedFile}) as "isPictureOpen" from person join safety_check on person_id = person.id`

/** Reads for all of them at once what others see, and what waits. */
async function reads(on: Stage, owners: Owner[]): Promise<void> {
  await on.world.settle()
  await on.world.tick()
  const { rows } = await on.world.db.query<Row>(SEEN)
  const whose = await on.world.db.query<{ id: string; owner: string }>('select id, thing_id as owner from admin_case')
  const ownerOf = new Map(whose.rows.map(({ id, owner }) => [id, owner]))
  const cases: Case[] = []
  for (let before: string | undefined; ;) {
    const page = must(await seeCases(on.lakshmi.call, { limit: 50, ...(before === undefined ? {} : { before }) }))
    cases.push(...page.items)
    if (page.next === null) break
    before = page.next
  }
  for (const owner of owners) {
    owner.rules.reads(
      rows.find(({ id }) => id === owner.who.id) ?? null,
      cases.filter(({ id }) => ownerOf.get(id) === owner.who.id),
    )
  }
}

export interface Walked {
  steps: Step[]
  /** What could be done next. */
  next: Step[]
  /** Each fault once, with the step after which it was first seen. */
  wrong: string[]
  /** What others saw, and what waited, after each step. */
  stood: string[]
}
/** What somebody does next, or null when that was all. */
export type Chooses = (done: Step[], can: Step[]) => Step | null

/** Many owners in one world, who all do something and only then wait: so the clock ticks once for all of them. */
class Crowd {
  /** One fault can hide another, so a way goes on after it, but not once a step didn't work. */
  readonly wrong = new Map<Owner, Map<string, string>>()
  readonly stuck = new Set<Owner>()
  private constructor(
    private readonly on: Stage,
    readonly owners: Owner[],
  ) {}
  static async of(many: number): Promise<Crowd> {
    const on = await home()
    const crowd = new Crowd(on, [])
    for (let at = 0; at < many; at += 1) {
      crowd.owners.push(new Owner(await on.comes(`Owner${String(at)}`), on))
    }
    await crowd.each((owner) => owner.changes('another picture'))
    return crowd
  }

  async each(work: (owner: Owner, at: number) => Promise<void>): Promise<void> {
    await forgetsTries(this.on.world)
    for (const [at, owner] of this.owners.entries()) {
      if (this.stuck.has(owner)) continue
      await work(owner, at).catch((error: unknown) => {
        this.stuck.add(owner)
        this.isWrong(owner, String(error).slice(0, 300))
      })
      // Of our own code, such as something that is null and shouldn't be. The last one to do something was this one.
      for (const problem of this.on.world.problems.splice(0))
        this.isWrong(owner, `something failed: ${String(problem)}`)
      if (at % 5 === 4) await forgetsTries(this.on.world)
    }
    await reads(this.on, this.owners)
  }
  async checks(): Promise<void> {
    await this.each(async (owner) => {
      for (const fault of await owner.broken()) this.isWrong(owner, fault)
    })
  }
  private isWrong(owner: Owner, fault: string): void {
    const faults = this.wrong.get(owner) ?? new Map<string, string>()
    if (!faults.has(fault)) faults.set(fault, `after ${String(owner.done.length)}: ${fault}`)
    this.wrong.set(owner, faults)
  }

  /** The owner takes a harmless picture and asks, and the admin says yes: then others read the name again. */
  async ends(): Promise<void> {
    await this.each((owner) => {
      owner.rules.begins('another picture')
      return owner.changes('another picture')
    })
    for (let round = 0; round < 4; round += 1) {
      await this.each(async (owner) => {
        if (owner.steps().includes('asks')) await owner.takes('asks')
      })
      await this.each(async (owner) => {
        if (owner.rules.cases.length > 0) await owner.takes('yes to the first')
      })
      await this.checks()
    }
    for (const owner of this.owners) {
      if (!this.stuck.has(owner) && owner.isStillClosed()) {
        this.isWrong(owner, `nobody can ever read a harmless ${owner.rules.name} again`)
      }
    }
  }
}

/** So many owners, each of whom goes their own way. */
async function walksAll(ways: Chooses[]): Promise<Walked[]> {
  const crowd = await Crowd.of(ways.length)
  const next = new Map<Owner, Step[]>()
  const stood = new Map<Owner, string[]>()
  while (crowd.owners.some((owner) => !next.has(owner) && !crowd.stuck.has(owner))) {
    await crowd.each(async (owner, at) => {
      if (next.has(owner)) return
      const step = ways[at]?.(owner.done, owner.steps()) ?? null
      if (step === null) next.set(owner, owner.steps())
      else await owner.takes(step)
    })
    await crowd.checks()
    for (const owner of crowd.owners) stood.set(owner, [...(stood.get(owner) ?? []), owner.rules.stands()])
  }
  const went = crowd.owners.map((owner) => [...owner.done])
  await crowd.ends()
  return crowd.owners.map((owner, at) => ({
    steps: went[at] ?? [],
    next: next.get(owner) ?? [],
    stood: stood.get(owner) ?? [],
    wrong: [...(crowd.wrong.get(owner)?.values() ?? [])],
  }))
}

const AT_ONCE = 150
/** The same for more of them than one world should hold. */
export async function walks(ways: Chooses[]): Promise<Walked[]> {
  const walked = []
  for (let at = 0; at < ways.length; at += AT_ONCE) walked.push(...(await walksAll(ways.slice(at, at + AT_ONCE))))
  return walked
}
export const goes =
  (way: Step[]): Chooses =>
  (done) =>
    way[done.length] ?? null
export const faultsOf = (all: Walked[]): string[] =>
  all.flatMap(({ steps, wrong }) => wrong.map((one) => `${steps.join(', ')}: ${one}`))
