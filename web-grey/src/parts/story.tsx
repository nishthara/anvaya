import type { PersonId, Turn, TurnId } from '@anvaya/shared'
import { nameIn, whoTold } from '../../../web/src/flows'
import type { GatheringPage, Part, useGathering, Watching } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Link } from '../router'
import { BesideStory } from './beside-story'
import { Captions } from './captions'
import { CheckNote } from './check-note'
import { DeleteMine } from './delete-mine'
import { Face } from './face'
import { SeenFiles } from './files'
import { HiddenAtFirst } from './hidden-stories'
import { ToJustMe } from './just-me'
import { PutIntoAMemory } from './memory'
import { isPlayed } from './opens-with'
import { NotForMyChild, OutHere } from './out-of-gathering'
import { PuppetShow } from './puppet-show'
import { Question } from './question'
import { ReplyTold } from './reply-told'
import { seenAs } from './seen-as'
import { OntoAShelf } from './shelf'
import { PlayButton, SoundTrouble } from './sound'
import { StoryAloud } from './story-aloud'
import type { StoriesAloud } from './story-aloud'
import type { Out } from './taking-out'

type Flow = ReturnType<typeof useGathering>[1]
interface Props {
  part: Part
  page: GatheringPage
  flow: Flow
  aloud: StoriesAloud
  /** The one that everything here began with. */
  isMain: boolean
  /** Those of their stories that were hidden here when the page opened. */
  hiddenAtFirst: TurnId[]
  /** Somebody who runs the circle has just hidden this story there, or a parent has taken something out. */
  isOut: (how: Out) => void
  /** The question stands above already. */
  isRepeated?: boolean
}

/** One question or story. The first has everything open, and what was added to it is smaller. */
export function Story(props: Props) {
  const copy = useWords()
  const { part, page, flow, isMain, isOut, isRepeated = false } = props
  return (
    <>
      {!isRepeated && <Question part={part} page={page} flow={flow} isOut={isOut} />}
      {part.story && <Told {...props} story={part.story} />}
      {part.replies.length > 0 && (
        <section className="col">
          <h2>{copy.listen.replies}</h2>
          {part.replies.map((reply) => (
            <ReplyTold key={reply.id} reply={reply} isMine={part.mine.includes(reply.id)} page={page} flow={flow} />
          ))}
        </section>
      )}
      {!isMain && part.mayLeave && (
        <button
          className="plain"
          disabled={page.doing.is === 'working'}
          onClick={() => void flow.leave(part.thread.id)}
          data-step="gathering.leave"
        >
          {page.doing.is === 'working' ? copy.gathering.leaving : copy.gathering.leave}
        </button>
      )}
    </>
  )
}

const playsAt = (sound: GatheringPage['sound'], { id }: Turn) =>
  sound.is === 'playing' && sound.what === id ? sound.atMs : null

type ToldProps = Props & { story: Turn }

function Told(props: ToldProps) {
  const copy = useWords()
  const { story, part, page, flow, aloud, isMain, isOut, hiddenAtFirst } = props
  const isHidden = story.isHiddenHere === true
  const again = () => void flow.open()
  const name = nameIn(page.members, part.thread.teller) ?? copy.somebody
  return (
    <>
      <section className="card">
        <Teller {...props} name={name} />
        <SoundTrouble sound={page.sound} what={story.id} />
        {story.text !== null && <p className="quote">{story.text}</p>}
        {story.text === null && story.hasAudio && (
          <Captions
            key={story.id}
            story={story}
            circleId={page.circleId}
            words={part.words}
            atMs={playsAt(page.sound, story)}
            isPlayed={isPlayed(page.sound, story.id)}
            isMain={isMain}
            quiet={flow.quiet}
          />
        )}
        <SeenFiles turn={story} />
      </section>
      <PutIntoAMemory what={{ kind: 'turn', id: story.id }} />
      <ToJustMe key={`just me ${story.id}`} what={{ kind: 'turn', id: story.id }} isIn={story.inJustMe === true} />
      <Show story={story} part={part} page={page} name={name} />
      <StoryAloud key={`aloud ${story.id}`} part={part} page={page} aloud={aloud} />
      <BesideStory
        key={story.id}
        story={story}
        page={page}
        name={name}
        isOut={() => {
          isOut({ isStory: true })
        }}
      />
      <NotForMyChild turn={story} page={page} isOut={isOut} />
      <CheckNote
        check={story.check}
        about="story"
        forChild={part.question?.forChild !== undefined}
        what={{ kind: 'turn', id: story.id }}
        again={again}
      />
      <OutHere turn={story} page={page} again={again} />
      {part.mayConfirm && <Confirm story={story} name={name} page={page} flow={flow} />}
      {hiddenAtFirst.includes(story.id) && <HiddenAtFirst id={story.id} page={page} again={again} isBack={!isHidden} />}
      <Confirmed story={story} part={part} isMain={isMain} isMine={part.thread.askedBy.personId === page.me.id} />
      <SayTo part={part} page={page} />
      {part.mine.includes(story.id) && <DeleteMine id={story.id} isStory={isMain} page={page} flow={flow} />}
    </>
  )
}

interface ConfirmedProps extends Pick<ToldProps, 'story' | 'part' | 'isMain'> {
  /** They asked for it, so they said themselves whose voice it is. */
  isMine: boolean
}

/** The line for all has its room before it is true and while the story is hidden, so nothing below it moves. */
function Confirmed({ story, part, isMain, isMine }: ConfirmedProps) {
  const [{ words: copy, langs }] = useLanguage()
  const isHidden = story.isHiddenHere === true
  const isSaid = part.isHeardByAll && !isHidden
  return (
    <>
      {isMain && (!isMine || (isHeard(story) && isHidden)) && (
        <p className={`small soft ${isSaid ? '' : 'only-room'}`} lang={langs.listen.confirm.done}>
          {copy.listen.confirm.done}
        </p>
      )}
      {isHeard(story) && story.hasAudio && <OntoAShelf storyId={story.id} />}
    </>
  )
}

function Show({
  story,
  part,
  page: { me, sound },
  name,
}: Pick<ToldProps, 'story' | 'part' | 'page'> & { name: string }) {
  if (!story.hasAudio || !isHeard(story)) return null
  return <PuppetShow key={story.id} storyId={story.id} as={watchingAs(part, me.id)} name={name} sound={sound} />
}

function watchingAs({ thread: { askedBy, teller } }: Part, me: PersonId): Watching {
  if (askedBy.personId === me) return 'asker'
  return teller.personId === me ? 'teller' : 'other'
}

function Teller({
  story,
  part: { thread },
  page: { sound, me, members },
  flow,
  isMain,
  name,
}: ToldProps & { name: string }) {
  const copy = useWords()
  const side = thread.teller.personId === me.id ? copy.gathering.yourSide : copy.gathering.side({ name })
  return (
    <div className="row teller">
      <Face {...seenAs(members, thread.teller)} name={name} size={isMain ? undefined : 'small-face'} />
      <span className="grow">
        <b>{thread.sideOf === undefined ? name : side}</b>
        <br />
        {isMain && story.hasAudio && <span className="small soft">{copy.listen.story}</span>}
      </span>
      {story.hasAudio && (
        <PlayButton
          sound={sound}
          what={story.id}
          label={copy.listen.play({ name })}
          play={() => void flow.play(story.id)}
          stop={flow.quiet}
          step="listen.play"
        />
      )}
    </div>
  )
}

const isHeard = ({ speakerConfirmed, check }: Turn) => speakerConfirmed && (!check || check.status === 'fine')

/** Away from "Add your side", which everybody hears. */
function SayTo({ part: { thread, maySayTo }, page: { members } }: Pick<Props, 'part' | 'page'>) {
  const copy = useWords()
  if (!maySayTo) return null
  return (
    <Link to={`/threads/${thread.id}/say`} className="plain" data-step="say-to.open">
      {copy.sayTo.open({ name: nameIn(members, maySayTo) ?? copy.somebody })}
    </Link>
  )
}

interface ConfirmProps extends Pick<Props, 'page' | 'flow'> {
  story: Turn
  name: string
}
function Confirm({ story, name, page: { doing }, flow }: ConfirmProps) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const { text, saving, title, yes } = { ...copy.listen.confirm, ...whoTold(copy.listen.confirm, story) }
  const isSaving = doing.is === 'working'
  return (
    <section className="card outlined" lang={langs.listen.confirm.text}>
      <h2>{title({ name })}</h2>
      <p className="soft">{text}</p>
      <button
        className="big"
        disabled={isSaving}
        onClick={() => void flow.confirm(story.id)}
        lang={isSaving ? (langs.listen.confirm.saving ?? tag) : undefined}
        data-step="listen.yes-its-them"
      >
        {isSaving ? saving : yes({ name })}
      </button>
    </section>
  )
}
