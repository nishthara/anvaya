import { useKept } from '../../../web/src/flows'
import type { GatheringPage, Part, useGathering } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { AskAPerson } from './ask-a-person'
import { Field } from './fields'
import { Help } from './help'
import { WrongName } from './something-wrong'

interface TitleProps extends Pick<Part, 'thread'> {
  titled: GatheringPage['titled']
  flow: Pick<ReturnType<typeof useGathering>[1], 'entitle' | 'open'>
}

/** What the conversation is called. The two who talk can say it, and everybody else reads it once there is one. */
export function Title({ thread, titled, flow }: TitleProps) {
  const { id, title, changedAt } = thread
  if (title === undefined && changedAt === undefined && !thread.check) return null
  return (
    <section className="col tight">
      {title !== undefined && <h2 data-step="listen.title">{title}</h2>}
      <NotYet thread={thread} again={() => void flow.open()} />
      {changedAt !== undefined && <Giving {...{ thread, titled, flow }} />}
      {title !== undefined && <WrongName kind="thread" id={id} />}
    </section>
  )
}

/** For whoever gave it, while others still see the one from before. */
function NotYet({ thread: { id, check }, again }: Pick<Part, 'thread'> & { again: () => void }) {
  const [{ words, langs }] = useLanguage()
  if (!check) return null
  const { status, help } = check
  return (
    <>
      {help && <Help forChild={false} />}
      {status !== 'fine' && (
        <p role="status" className="card" lang={langs.titling.check[status]} data-step="title.check">
          {words.titling.check[status]}
        </p>
      )}
      <AskAPerson check={check} what={{ kind: 'thread', id }} again={again} />
    </>
  )
}

function Giving({ thread, titled, flow }: TitleProps) {
  const [{ words, langs }] = useLanguage()
  const [isOpen, setIsOpen] = useKept(`title.${thread.id}.open`, false)
  const [typed, setTyped] = useKept(`title.${thread.id}`, '')
  // The title they saw when they began: the page looks again by itself, and the other one may give it one meanwhile.
  const [seen, setSeen] = useKept<string | null>(`title.${thread.id}.seen`, null)
  const copy = words.titling
  const is = titled?.threadId === thread.id ? titled.is : null
  const turn = () => {
    setTyped(thread.title ?? '')
    setSeen(thread.changedAt ?? null)
    setIsOpen(!isOpen)
  }
  if (!isOpen) {
    return (
      <>
        <button className="plain" onClick={turn} data-step="title.open">
          {thread.title === undefined ? copy.give : copy.change}
        </button>
        {is === 'saved' && (
          <p role="status" data-step="title.saved">
            {copy.is.saved}
          </p>
        )}
      </>
    )
  }
  return (
    <form
      className="col"
      onSubmit={(event) => {
        event.preventDefault()
        void flow.entitle({ id: thread.id, changedAt: seen ?? thread.changedAt }, typed).then((became) => {
          if (became === 'saved') setIsOpen(false)
          // They were told, and what stands there now is what they see. After anything else they weren't.
          if (became === 'look_again') setSeen(null)
        })
      }}
    >
      <Field label={copy.label} maxLength={200} value={typed} change={setTyped} step="title.words" />
      <p className="small soft" lang={langs.titling.hint}>
        {copy.hint}
      </p>
      <p role="alert">{is !== null && is !== 'saved' && is !== 'working' && copy.is[is]}</p>
      <button className="big" type="submit" disabled={is === 'working'} data-step="title.save">
        {is === 'working' ? copy.is.working : copy.save}
      </button>
      <button className="plain" type="button" onClick={turn}>
        {copy.not}
      </button>
    </form>
  )
}
