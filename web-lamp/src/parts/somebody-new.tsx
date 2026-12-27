import { useState } from 'react'
import { offWhile, useSomebodyNew } from '../../../web/src/flows'
import type { NewPerson, NewPersonAnswer, SomebodyNewPage } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'

interface Props {
  /** From the page around it, which waits for the first answer, so that nothing moves away from under a finger. */
  newPeople: ReturnType<typeof useSomebodyNew>
  /** What stands there until then. */
  first?: NewPerson[]
  /** The others come with one more tap. */
  most?: number
}

/** Until its own answer is there, nothing can be said. */
const NOT_YET = { isWorking: true, isResting: false }

/** One card for each new person, with everything that is asked about them. */
export function SomebodyNew({ newPeople: [state, flow], first = [], most = Infinity }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  const [showsAll, setShowsAll] = useState(false)
  const cards = state.show === 'ready' ? state.data.cards : state.show === 'loading' ? first : []
  const shown = showsAll ? cards : cards.slice(0, most)
  const { isWorking, isResting } = state.show === 'ready' ? state.data : NOT_YET
  return (
    <>
      {shown.map((card) => (
        <Card
          key={card.key}
          card={card}
          isWorking={isWorking}
          isResting={isResting}
          answer={(what) => void flow.answer(card.key, what)}
        />
      ))}
      {shown.length < cards.length && (
        <button
          className="word"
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

/** The others are one tap away. */
const CARDS = 3

/** On home, where the paper is only there with something on it. */
export function NewPeople({ first }: { first: NewPerson[] }) {
  const newPeople = useSomebodyNew()
  const [state] = newPeople
  const isEmpty =
    state.show === 'ready'
      ? state.data.cards.length === 0 && !state.data.did && !state.data.trouble
      : state.show !== 'loading' || first.length === 0
  if (isEmpty) return null
  return (
    <div className="on-paper">
      <SomebodyNew newPeople={newPeople} first={first} most={CARDS} />
    </div>
  )
}

function HowItWent({ trouble, did }: Pick<SomebodyNewPage, 'trouble' | 'did'>) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <>
      <p role="alert" lang={trouble ? langs.newHere.trouble[trouble] : undefined}>
        {trouble && copy.newHere.trouble[trouble]}
      </p>
      <p role="status" lang={langs.newHere.thanks}>
        {did && <Said did={did} />}
      </p>
    </>
  )
}

interface CardProps {
  card: NewPerson
  isWorking: boolean
  isResting: boolean
  answer: (what: NewPersonAnswer) => void
}
function Card({ card: { name: who, circle, isKept, children }, isWorking, isResting, answer }: CardProps) {
  const [{ words: copy, langs }] = useLanguage()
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
    <section className="plainly" lang={langs.newHere.title} data-step="somebody-new.card">
      <h2>{words.title({ who, circle: circle.name })}</h2>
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
          className="press other"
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

function Said({ did }: { did: NonNullable<SomebodyNewPage['did']> }) {
  const { is, name: who, children, notKnown, waitsFor } = did
  const copy = useWords()
  const words = copy.newHere
  if (is === 'not_them') return words.closed
  if (is !== 'yes' || children.length === 0) return words.thanks
  if (waitsFor.length > 0) return words.waits({ others: waitsFor.map((one) => one ?? copy.somebody) })
  const seen = children.filter((one) => !notKnown.includes(one))
  return [
    seen.length > 0 && words.done({ who, name: seen }),
    notKnown.length > 0 && words.doneOnceKnown({ who, name: notKnown }),
  ]
    .filter((one) => one !== false)
    .join(' ')
}
