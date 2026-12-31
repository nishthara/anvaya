import type { ChildId, CircleId, DownHere, PersonId } from '@anvaya/shared'
import { createElement } from 'react'
import type { FunctionComponent } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { ChildPlace, NewPerson, SomebodyNewPage } from '../../web/src/flows'
import { Opens, StoppedNote } from '../../web-grey/src/parts/calm'
import { ChildsPlaces } from '../../web-grey/src/parts/childs-places'
import { StoryIsHidden } from '../../web-grey/src/parts/hidden-stories'
import { NotYet } from '../../web-grey/src/parts/not-yet'
import { OutOfCircle } from '../../web-grey/src/parts/out-of-circle'
import { ParentRequestsOf } from '../../web-grey/src/parts/parent-requests'
import { SomebodyNew } from '../../web-grey/src/parts/somebody-new'
import { SomebodysTag } from '../../web-grey/src/parts/somebodys-tag'
import { NotToThem, WhoIsIt } from '../../web-grey/src/parts/to-whom'
import { BlockingScreen } from '../../web-grey/src/screens/blocking'
import { ReportsScreen } from '../../web-grey/src/screens/reports'
import { TakenOutScreen } from '../../web-grey/src/screens/taken-out'

/** What the pages find when they open. */
const pages = vi.hoisted(() => ({ blocking: {}, reports: {}, takenDown: {} }))
vi.mock(import('../../web/src/flows'), async (original) => {
  const ready = (data: object) => [{ show: 'ready', data }, {}] as never
  return {
    ...(await original()),
    useBlocking: () => ready(pages.blocking),
    useReports: () => ready(pages.reports),
    useTakenDown: () => ready(pages.takenDown),
    useSounds: () => [{ is: 'quiet' }, { quiet: () => null }] as never,
    useAskingBack: () => [{ doing: 'idle', trouble: 'offline' }, {}] as never,
    useShowingMine: () => [{ doing: 'idle', trouble: { of: 't1', why: 'offline' } }, {}] as never,
  }
})
/** All of it in Tamil, as Paati has it. */
vi.mock(import('../../web-grey/src/copy'), async () => {
  const [{ en }, { wordsFrom }, { default: tamil }] = await Promise.all([
    import('../../web-grey/src/copy/en'),
    import('../../web/src/flows/words'),
    import('../../web-grey/src/copy/languages/ta-IN.json'),
  ])
  const { words, langs } = wordsFrom(en, tamil as never)
  const state = { words, langs, tag: 'ta-IN', language: 'ta-IN', options: [] }
  return { useWords: () => words, useLanguage: () => [state, {}] } as never
})

const TAMIL = /\p{Script=Tamil}/u
/** Names are in no language. */
const NAMES = /Raman|Meera|Suresh|Kuttima/gu

/** Whatever a screen reader would read in the wrong voice, on a page in Tamil. */
function wronglyRead(html: string): string[] {
  const open = ['ta-IN']
  return [...html.matchAll(/<(\/?)(\w+)([^>]*?)(\/?)>|([^<]+)/gu)].flatMap(
    ([, closes, , attributes = '', isEmpty, text]) => {
      const lang = open.at(-1) ?? ''
      if (text === undefined) {
        if (closes) open.pop()
        else if (!isEmpty) open.push(/ lang="([^"]+)"/u.exec(attributes)?.[1] ?? lang)
        return []
      }
      const said = text.replaceAll(/&\w+;|&#x?\w+;/gu, ' ').replaceAll(NAMES, '')
      if (!/\p{L}/u.test(said)) return []
      return TAMIL.test(said) === (lang === 'ta-IN') ? [] : [`${lang}: ${text}`]
    },
  )
}
const shown = <Props extends object>(part: FunctionComponent<Props>, props: Props) =>
  renderToStaticMarkup(createElement(part, props))
/** Only what the part looks at is given. */
const as = (props: object) => props as never

const circleId = 'c1' as CircleId
const childId = 'k1' as ChildId
const meera = { personId: 'p2' as PersonId, name: 'Meera' }
const child = { id: childId, name: 'Kuttima' }

const newOne = (isKept: boolean, children: number): NewPerson => ({
  ...{ key: `${String(isKept)}${String(children)}`, circle: { id: circleId, name: 'Raman' }, personId: meera.personId },
  ...{ name: 'Suresh', isKept, children: children > 0 ? [{ name: 'Kuttima', newcomer: as({}) }] : [] },
})
type DidSay = NonNullable<SomebodyNewPage['did']>
const said = (did: Partial<DidSay>): string => {
  const all = { is: 'yes', name: 'Suresh', children: ['Kuttima'], notKnown: [], waitsFor: [], waited: [], ...did }
  const data = { cards: [], isWorking: false, isResting: false, trouble: null, did: all }
  return shown(SomebodyNew, as({ people: [{ show: 'ready', data }, {}] }))
}

const place = (more: Partial<ChildPlace>): ChildPlace => ({
  ...{ circleId, name: 'Raman', is: 'allowed', waitsFor: [], amIn: true, isOtherThere: false },
  ...{ parentIs: null, asked: [], mayBeAsked: [], ...more },
})
const inPlaces = (...places: ChildPlace[]) =>
  shown(
    ChildsPlaces,
    as({ page: { child, other: { name: 'Meera' }, places, mayAsk: [], trouble: 'offline' }, flow: {} }),
  )

const line = (more: Partial<DownHere>) => as([{ id: 'd1', circleId, admins: 'not_asked', hasAsked: false, ...more }])
const out = (more: Partial<DownHere>) =>
  shown(OutOfCircle, { lines: line(more), circles: [{ id: circleId, name: 'Raman' }], media: [], again: () => null })

const onPage = (screen: FunctionComponent, which: keyof typeof pages, data: object) => {
  pages[which] = { trouble: null, isWorking: false, isResting: false, ...data }
  return shown(screen, {})
}
const taken = { id: 't1', author: { name: 'Suresh' }, takenAt: '2026-12-27T10:00:00Z', isOver: false, isAskedFor: true }
const opens = { at: '2026-12-27T10:00:00Z', stop: () => null }

it.each<[string, () => string[]]>([
  [
    'something that opens later, and "Stop it"',
    () => [
      shown(Opens, { ...opens, isStopping: false }),
      shown(Opens, { ...opens, circle: 'Raman', isStopping: true }),
      ...(['unseen', 'taken_back', 'gone'] as const).flatMap((how) => [
        shown(StoppedNote, as({ how })),
        shown(StoppedNote, as({ how, circle: 'Raman' })),
      ]),
    ],
  ],
  [
    'somebody new, and what is said after an answer',
    () => [
      shown(
        SomebodyNew,
        as({ people: [{ show: 'loading' }, {}], first: [newOne(true, 1), newOne(true, 0), newOne(false, 1)] }),
      ),
      said({ is: 'not_them' }),
      said({ is: 'sent' }),
      said({ waitsFor: ['Meera'], waited: ['Meera'] }),
      said({ notKnown: ['Kuttima'] }),
    ],
  ],
  [
    'where a child may be seen',
    () => [
      inPlaces(
        place({ amIn: false }),
        place({ is: 'without_children', amIn: false }),
        place({ is: 'waits_for_me' }),
        place({ is: 'waits_for_other', waitsFor: [as({ name: 'Meera' })] }),
        place({ parentIs: 'nobody_to_ask' }),
        place({ parentIs: 'to_ask' }),
      ),
    ],
  ],
  [
    'a circle that is closed, among those that a parent is asked about',
    () => {
      const circles = [
        { circleId, name: null, isClosed: true },
        { circleId, name: 'Raman', isClosed: false },
      ]
      const requests = [{ childId, name: 'Kuttima', askedBy: meera, circles }]
      const data = { requests, did: null, trouble: null, isWorking: false, isResting: false, ticks: new Map() }
      const asked = [{ show: 'ready', data }, {}]
      const at = { atFirst: [], answeredIn: null, answers: () => null }
      return (['first', 'later'] as const).map((came) =>
        shown(ParentRequestsOf, as({ requests: { asked, ...at }, came })),
      )
    },
  ],
  [
    'something for a child that has to wait',
    () => [
      shown(
        NotYet,
        as({
          ...{ children: [child], forChild: childId, sending: false, step: 'post.allow-child' },
          ...{ circleName: () => 'Raman', callOf: () => 'Meera' },
          notAllowed: [{ circleId, needsMyYes: true, waitsFor: [meera], isNew: null, isUnconfirmed: true }],
        }),
      ),
    ],
  ],
  ['something that was taken out', () => [out({}), out({ hasAsked: true }), out({ mayReturn: true })]],
  [
    'what somebody is called, and taking it off',
    () =>
      (['done', 'offline', 'not_found', 'working'] as const).map((is) =>
        shown(
          SomebodysTag,
          as({ one: { id: 'p2', name: 'Meera' }, isCore: true, runsItNow: true, tagOff: { personId: 'p2', is } }),
        ),
      ),
  ],
  [
    'a story that is hidden',
    () =>
      ['Raman', null].map((circleName) =>
        shown(
          StoryIsHidden,
          as({ id: 't1', page: { me: { id: 'p1' }, members: [{ id: 'p1', role: 'core' }], circleId, circleName } }),
        ),
      ),
  ],
  [
    'whom to write to about a hidden story',
    () => {
      const members = [
        { id: 'p1', role: 'member', joined: true, name: 'Suresh' },
        { id: 'p2', role: 'core', joined: true, name: 'Meera' },
      ]
      return [
        shown(StoryIsHidden, as({ id: 't1', page: { me: { id: 'p1' }, members, circleId, circleName: 'Raman' } })),
      ]
    },
  ],
  [
    'whether it is really them, when that could not be saved',
    () => [
      shown(WhoIsIt, as({ state: { reader: { name: 'Suresh', may: 'ask' }, answering: false, notAnswered: true } })),
      shown(
        NotToThem,
        as({ state: { reader: { name: 'Suresh', may: 'no', wasNoHere: true }, answering: false, notAnswered: true } }),
      ),
    ],
  ],
  [
    'the pages of what they took out, reported and blocked',
    () => [
      onPage(TakenOutScreen, 'takenDown', { things: [] }),
      onPage(TakenOutScreen, 'takenDown', {
        things: [
          { ...taken, kind: 'post' },
          { ...taken, id: 't2', kind: 'memory', adminsLetItBack: true },
          { ...taken, id: 't3', kind: 'post', isReply: true, isAskedFor: true },
          { ...taken, id: 't4', kind: 'post', isReply: true, adminsLetItBack: true },
          { ...taken, id: 't5', kind: 'post', mayOpen: true },
          { ...taken, id: 't6', kind: 'memory', mayOpen: true },
        ],
        opened: { id: 't6', text: null, media: [] },
      }),
      onPage(ReportsScreen, 'reports', { reports: [], didTakeBack: true }),
      onPage(ReportsScreen, 'reports', { reports: [{ id: 'r1', what: { kind: 'tag' }, reportedAt: taken.takenAt }] }),
      onPage(BlockingScreen, 'blocking', { blocked: [], members: [], did: 'blocked' }),
      onPage(BlockingScreen, 'blocking', { blocked: [meera], members: [], did: 'unblocked' }),
    ],
  ],
])('on a page in Tamil, each sentence says its own language: %s', (_what, drawn) => {
  const all = drawn()
  // Nothing that was drawn is empty, or this would prove nothing.
  expect(all.join('')).toMatch(/lang="en-IN"|\p{Script=Tamil}/u)
  expect(all.flatMap(wronglyRead)).toEqual([])
})

it('finds a sentence in the wrong language', () => {
  expect(wronglyRead('<p>Stop it</p><p lang="en-IN">Stop it <b lang="ta-IN">வட்டம்</b></p>')).toEqual(['ta-IN: Stop it'])
  expect(wronglyRead('<p lang="en-IN"><b>வட்டம்</b></p>')).toEqual(['en-IN: வட்டம்'])
})
