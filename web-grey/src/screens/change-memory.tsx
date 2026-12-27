import type { MemoryId } from '@anvaya/shared'
import { mayBeSaved, useChangingMemory, useSounds } from '../../../web/src/flows'
import type { ChangingMemory } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Field } from '../parts/fields'
import { Inside } from '../parts/inside'
import { WhoHasIt, WhyNot } from '../parts/memory'
import { NotNow, Page } from '../parts/page'
import { Picker } from '../parts/picker'
import { SignInForm } from '../parts/sign-in-form'
import { WhenHappened } from '../parts/when-happened'
import { goTo, Link } from '../router'

type Flow = ReturnType<typeof useChangingMemory>[1]

/** A memory of one's own: its title, its words, when it was, and what is in it. */
export function ChangeMemoryScreen({ memoryId }: { memoryId: MemoryId }) {
  const copy = useWords()
  const [state, flow] = useChangingMemory(memoryId)
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { title, words, happened, files } = state.data
  const back = `/memories/${memoryId}`
  return (
    <Page title={copy.mine.change} back={back}>
      <Field label={copy.memory.name} maxLength={200} value={title} change={flow.call} step="memory.title" />
      <label className="col tight">
        <span className="small soft">{copy.memory.words}</span>
        <textarea
          className="field"
          value={words}
          onChange={({ target }) => {
            flow.write(target.value)
          }}
          data-step="memory.words"
        />
      </label>
      <WhenHappened was={happened} change={flow.happenedIn} part="memory" label={copy.memory.when} />
      <What page={state.data} flow={flow} />
      <Picker kind="picture" files={files} add={flow.add} remove={flow.remove} />
      <Save page={state.data} flow={flow} back={back} />
    </Page>
  )
}

interface Props {
  page: ChangingMemory
  flow: Flow
}
function What({ page: { things, hasRemoved }, flow }: Props) {
  const copy = useWords()
  const sounds = useSounds()
  if (things.length === 0 && !hasRemoved) return null
  return (
    <section className="col">
      <h2>{copy.memory.inside}</h2>
      <ul className="col roomy">
        {things.map((thing) => (
          <li key={thing.id} className="col tight" data-step="memory.thing">
            <Inside thing={thing} sounds={sounds} />
            <button
              className="plain"
              aria-label={thing.media ? copy.memory.removeFile : copy.memory.remove}
              onClick={() => {
                flow.takeOut(thing.id)
              }}
              data-step="memory.take-out"
            >
              {copy.post.remove}
            </button>
          </li>
        ))}
      </ul>
      {hasRemoved && <p role="status">{copy.memory.removed}</p>}
    </section>
  )
}

/** Who has it now is said before they save. */
function Save({ page, flow, back }: Props & { back: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const { memory, who, saving, trouble } = page
  return (
    <div className="col end">
      <p data-step="memory.who">
        {copy.mine.circles}: <WhoHasIt who={who} />
      </p>
      {memory.waits && memory.waits.length > 0 && <p lang={langs.calm.anew}>{copy.calm.anew}</p>}
      <WhyNot trouble={trouble} />
      {trouble === 'signed_out' && <SignInForm done={() => void flow.save()} />}
      <button
        className="big"
        disabled={!mayBeSaved(page)}
        onClick={() => {
          void flow.save().then((isSaved) => {
            if (isSaved) goTo(back, { instead: true })
          })
        }}
        data-step="memory.save"
      >
        {saving ? copy.mine.saving : copy.mine.save}
      </button>
      <Link to={back} className="plain">
        {copy.mine.cancel}
      </Link>
    </div>
  )
}
