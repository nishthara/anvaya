import type { TurnId } from '@anvaya/shared'
import { useState } from 'react'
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

/**
 * Under a story, behind one line that has its place before anybody knows of a show: the puppets, and choosing them.
 * Playing the story opens it.
 */
export function PuppetShow({ storyId, as, name, sound }: PuppetShowProps) {
  const { puppets: words } = useWords()
  const [state, flow] = useShow(storyId, as)
  const page = state.show === 'ready' && state.data.is !== 'none' ? state.data : null
  const ofThis = sound.is !== 'quiet' && sound.what === storyId ? sound : null
  const fold = useOpensWith(ofThis !== null, hasPuppets(page))
  return (
    <details className={`help ${page ? '' : 'only-room'}`} {...fold}>
      <summary data-step="puppets.open">{page?.is === 'off' ? words.again : words.title}</summary>
      {page && (
        <div className="col roomy">
          {hasPuppets(page) && (
            <figure className="col tight" data-step="puppets.stage">
              <StageOf scenes={page.playing} sound={ofThis} />
              <figcaption className="small soft">{words.early}</figcaption>
            </figure>
          )}
          <ForThem page={page} flow={flow} name={name} />
        </div>
      )}
    </details>
  )
}

const hasPuppets = (page: ShowPage | null) => page !== null && page.playing.length > 0

/** What turns up after they have tapped waits for the next tap. */
function useOpensWith(isPlaying: boolean, isThere: boolean) {
  const [isOpen, setIsOpen] = useState(false)
  const [wasPlaying, setWasPlaying] = useState(isPlaying)
  if (isPlaying !== wasPlaying) {
    setWasPlaying(isPlaying)
    if (isPlaying && isThere) setIsOpen(true)
  }
  return {
    open: isOpen,
    onToggle: ({ currentTarget }: { currentTarget: HTMLDetailsElement }) => {
      setIsOpen(currentTarget.open)
    },
  }
}

function ForThem({ page, flow, name }: Props & { name: string }) {
  return (
    <>
      {page.mayChoose && <Scenes page={page} flow={flow} name={name} />}
      {page.mayEnd && <End page={page} flow={flow} />}
    </>
  )
}

function End({ page, flow }: Props) {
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

/** By itself, where no story plays. */
export function ChooseShow({ page, flow }: Props) {
  const { puppets: words } = useWords()
  return (
    <details className="help">
      <summary data-step="puppets.open">{page.is === 'off' ? words.again : words.title}</summary>
      <div className="col roomy">
        <Scenes page={page} flow={flow} />
      </div>
    </details>
  )
}

/** Every scene with the words it stands for. */
function Scenes({ page, flow, name }: Props & { name?: string }) {
  const { puppets: words } = useWords()
  const { is, scenes, mayApprove, isBusy } = page
  return (
    <>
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
    </>
  )
}
