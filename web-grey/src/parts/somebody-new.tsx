import { useState } from 'react'
import { offWhile } from '../../../web/src/flows'
import type { useSomebodyNew } from '../../../web/src/flows'
import type { NewPerson, NewPersonAnswer, SomebodyNewPage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import type { Said as Words } from '../copy'

interface Props {
  /** The page around it asks for them, and waits, so that no card pushes in where another button just was. */
  people: ReturnType<typeof useSomebodyNew>
  /** What the page knows already, when it doesn't wait. */
  first?: NewPerson[]
  /** Only these, each in its place until it is answered here. Others wait until the page asks for them. */
  only?: NewPerson[]
  /** The others come with one more tap. */
  most?: number
}

/** Until its own answer is there, nothing can be said. */
const NOT_YET = { isWorking: true, isResting: false }

/** One card for each new person, with everything that is asked about them. */
export function SomebodyNew({ people: [state, flow], first = [], only, most = Infinity }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  const [showsAll, setShowsAll] = useState(false)
  const [answered, setAnswered] = useState<string[]>([])
  const there = state.show === 'ready' ? state.data.cards : state.show === 'loading' ? first : []
  const cards = only ? inPlace(only, there, answered) : there
  // Also when nobody could say: a card may name a child. It comes back into its place with the next answer.
  const isGone = (key: string) => !there.some((card) => card.key === key)
  const shown = showsAll ? cards : cards.slice(0, most)
  const { isWorking, isResting } = state.show === 'ready' ? state.data : NOT_YET
  return (
    <>
      {shown.map((card) => (
        <Card
          key={card.key}
          card={card}
          isGone={isGone(card.key)}
          isWorking={isWorking}
          isResting={isResting}
          answer={(what) => {
            setAnswered([...answered, card.key])
            void flow.answer(card.key, what)
          }}
        />
      ))}
      {shown.length < cards.length && (
        <button
          className="plain"
          onClick={() => {
            setShowsAll(true)
          }}
          lang={langs.newHere.more}
          data-step="somebody-new.more"
        >
          {copy.newHere.more}
        </button>
      )}
      {state.show === 'ready' && <HowItWent {...state.data} />}
    </>
  )
}

/** As they are now. One that somebody else has answered leaves its place, and one that was answered here goes. */
const inPlace = (only: NewPerson[], there: NewPerson[], answered: string[]) =>
  only.flatMap((one) => {
    const now = there.find(({ key }) => key === one.key)
    return now ?? (answered.includes(one.key) ? [] : one)
  })

function HowItWent({ trouble, did }: Pick<SomebodyNewPage, 'trouble' | 'did'>) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <>
      <p role="alert" lang={trouble ? langs.newHere.trouble[trouble] : undefined}>
        {trouble && copy.newHere.trouble[trouble]}
      </p>
      <p role="status">{did && <Said did={did} />}</p>
    </>
  )
}

interface CardProps {
  card: NewPerson
  isGone: boolean
  isWorking: boolean
  isResting: boolean
  answer: (what: NewPersonAnswer) => void
}
function Card({ card: { name: who, circle, isKept, children }, isGone, isWorking, isResting, answer }: CardProps) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const words = copy.newHere
  const name = children.map((child) => child.name)
  const says = saysOf(isKept, name.length > 0)
  const text: Record<NewPersonAnswer, string> = {
    yes: isKept ? (name.length > 0 ? words.isThem({ who, name }) : words.is({ who })) : words.yes({ who, name }),
    only_them: words.isThemOnly({ name }),
    not_them: words.isNot({ who }),
    not_now: words.no,
  }
  return (
    <section
      className={`card outlined${isGone ? ' its-place' : ''}`}
      lang={langs.newHere.not}
      data-step={isGone ? undefined : 'somebody-new.card'}
    >
      <h2 lang={langs.newHere.title ?? tag}>{words.title({ who, circle: circle.name })}</h2>
      {isKept && <p>{words.kept({ who })}</p>}
      {name.length > 0 && (
        <>
          <p>{words.not({ who, name })}</p>
          <p className="small soft">{words.means({ who, name })}</p>
        </>
      )}
      {says.map((what) => (
        <button
          key={what}
          className="big quiet"
          {...offWhile({ isWorking, isResting })}
          onClick={() => {
            answer(what)
          }}
          data-step={`somebody-new.${what}`}
        >
          {text[what]}
        </button>
      ))}
    </section>
  )
}

/** All look the same, because none of them is recommended. */
function saysOf(isKept: boolean, hasChildren: boolean): NewPersonAnswer[] {
  if (!isKept) return ['yes', 'not_now']
  return hasChildren ? ['yes', 'only_them', 'not_them'] : ['yes', 'not_them']
}

type Did = NonNullable<SomebodyNewPage['did']>
type Langs = ReturnType<typeof useLanguage>[0]['langs']['newHere']

/** While it waits for somebody, there is room for what it may say next, so that nothing below it moves then. */
function Said({ did }: { did: Did }) {
  const [{ words, langs }] = useLanguage()
  const says = (one: Did) => whatItSays(one, words, langs.newHere)
  const now = says(did)
  if (did.waited.length === 0) return <span lang={now.lang}>{now.text}</span>
  const { waited } = did
  const others = [
    says({ ...did, is: 'yes', waitsFor: waited }),
    says({ ...did, is: 'yes', waitsFor: [] }),
    says({ ...did, is: 'sent' }),
  ].filter(({ text }) => text !== now.text)
  return (
    <span className="one-place">
      <span lang={now.lang}>{now.text}</span>
      {others.map(({ text, lang }) => (
        <span key={text} className="only-room" lang={lang}>
          {text}
        </span>
      ))}
    </span>
  )
}

function whatItSays(
  did: Did,
  { newHere: words, somebody }: Words,
  langs: Langs,
): { text: string; lang: string | undefined } {
  const { is, name: who, children, notKnown, waitsFor } = did
  if (is === 'not_them') return { text: words.closed, lang: langs.closed }
  if (is !== 'yes' || children.length === 0) return { text: words.thanks, lang: langs.thanks }
  if (waitsFor.length > 0)
    return { text: words.waits({ others: waitsFor.map((one) => one ?? somebody) }), lang: langs.waits }
  const seen = children.filter((one) => !notKnown.includes(one))
  const text = [
    seen.length > 0 && words.done({ who, name: seen }),
    notKnown.length > 0 && words.doneOnceKnown({ who, name: notKnown }),
  ]
    .filter((one) => one !== false)
    .join(' ')
  return { text, lang: langs.done }
}
