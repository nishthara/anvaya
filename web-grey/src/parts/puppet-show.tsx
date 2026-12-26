import type { TurnId } from '@anvaya/shared'
import { useShow } from '../../../web/src/flows'
import type { PlayerState, ShowPage, Watching } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Puppets, StageOf } from './puppets'
import { Sure } from './sure'

type Flow = ReturnType<typeof useShow>[1]
interface Props {
  page: ShowPage
  flow: Flow
}

interface PuppetShowProps {
  storyId: TurnId
  as: Watching
  /** Whoever told the story. */
  name: string
  sound: PlayerState
}

/** Under a story: the puppets while it plays, and choosing them. Nothing at all where there are none to see. */
export function PuppetShow({ storyId, as, name, sound }: PuppetShowProps) {
  const { puppets: words } = useWords()
  const [state, flow] = useShow(storyId, as)
  if (state.show !== 'ready' || state.data.is === 'none') return null
  const page = state.data
  return (
    <>
      {page.playing.length > 0 && (
        <figure className="col tight" data-step="puppets.stage">
          <StageOf scenes={page.playing} sound={sound.is !== 'quiet' && sound.what === storyId ? sound : null} />
          <figcaption className="small soft">{words.early}</figcaption>
        </figure>
      )}
      {page.mayChoose && <ChooseShow page={page} flow={flow} name={name} />}
      {page.mayEnd && (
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
      )}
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
  const { puppets: words } = useWords()
  const { is, scenes, mayApprove, isBusy } = page
  return (
    <details className="help">
      <summary data-step="puppets.open">{is === 'off' ? words.again : words.title}</summary>
      <div className="col roomy">
        {is === 'shown' ? (
          <p role="status" data-step="puppets.shown">
            {words.shown}
          </p>
        ) : (
          <p className="small soft">{name === undefined ? words.early : words.byAi({ name })}</p>
        )}
        <ol className="col roomy">
          {scenes.map((scene, n) => (
            <li key={scene.fromWord} className="card outlined">
              <div className={scene.kept ? undefined : 'faded'}>
                <Puppets scene={scene} />
                <p className="quote">{scene.quote}</p>
              </div>
              <button
                className="plain"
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
        <Trouble page={page} />
        <button
          className="big"
          disabled={isBusy || !mayApprove}
          onClick={() => void flow.approve()}
          data-step="puppets.yes"
        >
          {is === 'off' ? words.again : words.yes}
        </button>
        {is !== 'off' && (
          <button className="plain" disabled={isBusy} onClick={() => void flow.turnOff()} data-step="puppets.no">
            {is === 'shown' ? words.turnOff : words.no}
          </button>
        )}
      </div>
    </details>
  )
}
