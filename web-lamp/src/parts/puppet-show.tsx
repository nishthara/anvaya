import type { PersonId, Turn } from '@anvaya/shared'
import { useShow } from '../../../web/src/flows'
import type { GatheringPage, Part, ShowPage, Watching } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Stage, StageOf } from './show'
import { Sure } from './sure'

type Flow = ReturnType<typeof useShow>[1]
interface Props {
  page: ShowPage
  flow: Flow
}

interface PuppetShowProps {
  story: Turn
  part: Part
  page: Pick<GatheringPage, 'me' | 'sound'>
  /** Whoever told the story. */
  name: string
}

function watchingAs({ thread: { askedBy, teller } }: Part, me: PersonId): Watching {
  if (askedBy.personId === me) return 'asker'
  return teller.personId === me ? 'teller' : 'other'
}

/** Under a story: the puppets while it plays, and choosing them. Nothing at all where there are none to see. */
export function PuppetShow({ story, part, page: { me, sound }, name }: PuppetShowProps) {
  const { puppets: words } = useWords()
  const [state, flow] = useShow(story.id, watchingAs(part, me.id))
  if (state.show !== 'ready' || state.data.is === 'none') return null
  const page = state.data
  return (
    <>
      {page.playing.length > 0 && (
        <figure className="puppets" data-step="puppets.stage">
          <StageOf scenes={page.playing} sound={sound.is !== 'quiet' && sound.what === story.id ? sound : null} />
          <figcaption className="small soft">{words.early}</figcaption>
        </figure>
      )}
      {page.mayChoose && <ChooseShow page={page} flow={flow} name={name} />}
      {page.mayEnd && <EndShow page={page} flow={flow} />}
    </>
  )
}

/** For good, so it asks once more. */
function EndShow({ page, flow }: Props) {
  const { puppets: words } = useWords()
  return (
    <>
      <Sure
        {...words.end}
        lang={undefined}
        isWorking={page.isBusy}
        act={() => void flow.turnOff()}
        steps={{ open: 'puppets.end', yes: 'puppets.yes-end' }}
      />
      <Trouble page={page} />
    </>
  )
}

function Trouble({ page: { trouble } }: Pick<Props, 'page'>) {
  const { puppets: words } = useWords()
  return (
    <p role="alert" data-step="puppets.trouble">
      {trouble && words.trouble[trouble]}
    </p>
  )
}

/** Every scene with the words it stands for. */
export function ChooseShow({ page, flow, name }: Props & { name?: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const words = copy.puppets
  const { is, mayApprove, isBusy } = page
  return (
    <details className="fold wide">
      <summary data-step="puppets.open">{is === 'off' ? words.again : words.title}</summary>
      <div className="stack roomy">
        {is === 'shown' ? (
          <p role="status" data-step="puppets.shown">
            {words.shown}
          </p>
        ) : (
          <p className="soft" lang={name === undefined ? langs.puppets.early : langs.puppets.byAi}>
            {name === undefined ? words.early : words.byAi({ name })}
          </p>
        )}
        <Scenes page={page} flow={flow} />
        <Trouble page={page} />
        <div className="stack act">
          <button
            className="press"
            disabled={isBusy || !mayApprove}
            onClick={() => void flow.approve()}
            data-step="puppets.yes"
          >
            {is === 'off' ? words.again : words.yes}
          </button>
          {is !== 'off' && (
            <button className="word" disabled={isBusy} onClick={() => void flow.turnOff()} data-step="puppets.no">
              {is === 'shown' ? words.turnOff : words.no}
            </button>
          )}
        </div>
      </div>
    </details>
  )
}

function Scenes({ page: { scenes, isBusy }, flow }: Props) {
  const { puppets: words } = useWords()
  return (
    <ol className="scenes">
      {scenes.map((scene, n) => (
        <li key={scene.fromWord} className="stack tight">
          <figure className={scene.kept ? 'puppets' : 'puppets taken-out'}>
            <div className="theatre">
              <Stage scene={scene} />
            </div>
            <figcaption className="large">{scene.quote}</figcaption>
          </figure>
          <button
            className="word"
            disabled={isBusy}
            onClick={() => {
              flow.turn(n)
            }}
            data-step={scene.kept ? 'puppets.take-out' : 'puppets.put-back'}
          >
            {scene.kept ? words.takeOut : words.putBack}
          </button>
        </li>
      ))}
    </ol>
  )
}
