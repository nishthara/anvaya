import { usePuttingIn } from '../../../web/src/flows'
import type { CanBePutIn, PuttingInPage } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Field } from '../parts/fields'
import { WhoHasIt, WhyNot } from '../parts/memory'
import { NotNow, Page } from '../parts/page'
import { SignInForm } from '../parts/sign-in-form'
import { Link } from '../router'

type Flow = ReturnType<typeof usePuttingIn>[1]

/** A story, a post or a letter goes into one of their own memories, or a new one. */
export function PutInMemoryScreen({ what }: { what: CanBePutIn }) {
  const copy = useWords()
  const [state, flow] = usePuttingIn(what)
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { isIn, trouble } = state.data
  if (isIn) return <IsIn memory={isIn} />
  return (
    <Page title={copy.memory.put} back={backTo(what)}>
      <WhyNot trouble={trouble} />
      {trouble === 'signed_out' && <SignInForm done={() => void flow.open()} />}
      <Mine page={state.data} flow={flow} />
      <NewOne page={state.data} flow={flow} />
    </Page>
  )
}

/** A story's own page is its conversation, which its id doesn't say. */
const backTo = ({ kind, id }: CanBePutIn) => (kind === 'turn' ? '/' : `/${kind}s/${id}`)

function IsIn({ memory: { id, title } }: { memory: NonNullable<PuttingInPage['isIn']> }) {
  const copy = useWords()
  return (
    <Page title={copy.memory.isIn({ title })}>
      <Link to={`/memories/${id}`} className="big end" data-step="memory.see">
        {copy.memory.see}
      </Link>
      <Link to="/" className="plain" data-step="go.home">
        {copy.sent.done}
      </Link>
    </Page>
  )
}

interface Props {
  page: PuttingInPage
  flow: Flow
}
function Mine({ page: { memories, doing }, flow }: Props) {
  if (memories.length === 0) return null
  return (
    <ul className="col">
      {memories.map(({ id, title, who }) => (
        <li key={id}>
          <button
            className="card outlined col tight"
            disabled={doing === 'working'}
            onClick={() => void flow.into(id)}
            data-step="memory.into"
          >
            <b>{title}</b>
            <WhoHasIt who={who} />
          </button>
        </li>
      ))}
    </ul>
  )
}

function NewOne({ page: { title, doing }, flow }: Props) {
  const copy = useWords()
  return (
    <form
      className="card outlined col"
      onSubmit={(event) => {
        event.preventDefault()
        void flow.asNew()
      }}
    >
      <h2>{copy.memory.title}</h2>
      <Field
        label={copy.memory.name}
        placeholder={copy.memory.example}
        maxLength={200}
        value={title}
        change={flow.call}
        step="memory.title"
      />
      <button
        className="big quiet"
        type="submit"
        disabled={title.trim() === '' || doing === 'working'}
        data-step="memory.keep"
      >
        {copy.memory.keep}
      </button>
    </form>
  )
}
