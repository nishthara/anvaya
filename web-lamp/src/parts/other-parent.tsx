import { offWhile, useKept } from '../../../web/src/flows'
import type { ChildCirclesPage, useChildCircles } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Sure } from './sure'

interface Props {
  page: ChildCirclesPage
  flow: ReturnType<typeof useChildCircles>[1]
}

/** The second parent or guardian: nobody yet, asked, or there. Only where `usePartsOfChild` says so. */
export function OtherParent({ page, flow }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <section className="stack">
      <h2 lang={langs.parents.title}>{copy.parents.title}</h2>
      {page.other ? <Other page={page} other={page.other} flow={flow} /> : <Nobody page={page} flow={flow} />}
    </section>
  )
}

function Nobody({ page, flow }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <>
      <p className="soft" lang={langs.parents.alone}>
        {copy.parents.alone}
      </p>
      <details className="fold">
        <summary lang={langs.parents.open} data-step="parent.open">
          {copy.parents.open}
        </summary>
        <div className="stack">
          <AskParent page={page} flow={flow} />
        </div>
      </details>
    </>
  )
}

/** Whom to ask to look after the child too, and once more before they are. */
export function AskParent({ page, flow }: Props) {
  const [chosen, setChosen] = useKept<string | null>('parent.ask', null)
  const who = page.mayAsk.find(({ personId }) => personId === chosen)
  return (
    <>
      <div className="choices">
        {page.mayAsk.map(({ personId, name }) => (
          <button
            key={personId}
            className="choice"
            aria-pressed={personId === chosen}
            onClick={() => {
              setChosen(personId)
            }}
            data-step="parent.ask"
          >
            {name}
          </button>
        ))}
      </div>
      {who && (
        <Asking
          page={page}
          flow={flow}
          who={who}
          close={() => {
            setChosen(null)
          }}
        />
      )}
    </>
  )
}

interface AskingProps extends Props {
  who: ChildCirclesPage['mayAsk'][number]
  close: () => void
}
function Asking({ page: { child, isWorking, isResting }, flow, who: { personId, name: who }, close }: AskingProps) {
  const [{ words: copy, langs }] = useLanguage()
  const { title, asMuch, circles, yes, no } = copy.parents.sure
  return (
    <div className="plainly" lang={langs.parents.sure.asMuch}>
      <b>{title({ who, name: child.name })}</b>
      <p>{asMuch}</p>
      <p>{circles({ name: child.name })}</p>
      <button
        className="press"
        {...offWhile({ isWorking, isResting })}
        onClick={() => {
          void flow.askParent(personId).then((worked) => {
            if (worked) close()
          })
        }}
        data-step="parent.yes-ask"
      >
        {yes({ who })}
      </button>
      <button className="word" onClick={close}>
        {no}
      </button>
    </div>
  )
}

type Second = NonNullable<ChildCirclesPage['other']>
function Other({ page: { child, isWorking, isResting }, other, flow }: Props & { other: Second }) {
  const [{ words: copy, langs }] = useLanguage()
  const { asked, takeBack, both, stepBack, stepSure } = copy.parents
  const who = other.name ?? copy.somebody
  if (!other.hasAgreed) {
    return (
      <>
        <p lang={langs.parents.asked}>{asked({ who })}</p>
        <button
          className="word"
          {...offWhile({ isWorking, isResting })}
          onClick={() => void flow.takeBackAsking()}
          lang={langs.parents.takeBack}
          data-step="parent.take-back"
        >
          {takeBack}
        </button>
      </>
    )
  }
  return (
    <>
      <p lang={langs.parents.both}>{both({ who })}</p>
      <Sure
        open={stepBack}
        title={stepSure.title({ name: child.name })}
        text={stepSure.goes({ name: child.name, who })}
        yes={stepSure.yes}
        no={stepSure.no}
        lang={langs.parents.stepBack}
        isWorking={isWorking}
        isResting={isResting}
        act={() => void flow.stepBack()}
        steps={{ open: 'parent.step-back', yes: 'parent.yes-step-back' }}
      />
    </>
  )
}
