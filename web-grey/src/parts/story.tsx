import type { PersonId, Turn, TurnId } from '@anvaya/shared'
import { asRead, nameIn, pictureIn, whoTold } from '../../../web/src/flows'
import type { GatheringPage, Part, useGathering, Watching } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Link } from '../router'
import { BesideStory } from './beside-story'
import { Opens } from './calm'
import { Captions } from './captions'
import { CheckNote } from './check-note'
import { DeleteMine } from './delete-mine'
import { Face, whoJoined } from './face'
import { HiddenAtFirst } from './hidden-stories'
import { ToJustMe } from './just-me'
import { PutIntoAMemory } from './memory'
import { isPlayed } from './opens-with'
import { PuppetShow } from './puppet-show'
import { OntoAShelf } from './shelf'
import { SomethingWrong } from './something-wrong'
import { PlayButton, SoundTrouble } from './sound'
import { StoryAloud } from './story-aloud'
import type { StoriesAloud } from './story-aloud'
import { ByAi } from './their-words'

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
  /** Somebody who runs the circle has just hidden this story there. */
  isOut: () => void
  /** The question stands above already. */
  isRepeated?: boolean
}

/** One question or story. The first has everything open, and what was added to it is smaller. */
export function Story(props: Props) {
  const copy = useWords()
  const { part, page, flow, isMain, isRepeated = false } = props
  return (
    <>
      {!isRepeated && <Question part={part} page={page} flow={flow} />}
      {part.story && <Told {...props} story={part.story} />}
      {part.replies.length > 0 && (
        <section className="col">
          <h2>{copy.listen.replies}</h2>
          {part.replies.map((reply) => (
            <Reply key={reply.id} reply={reply} isMine={part.mine.includes(reply.id)} page={page} flow={flow} />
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

function Question({ part: { question }, page: { me, sound, doing }, flow }: Pick<Props, 'part' | 'page' | 'flow'>) {
  const copy = useWords()
  if (!question) return null
  const { id, hasAudio, forChild, check, opensAt } = question
  const { text } = asRead(question)
  const what = { kind: 'turn', id } as const
  return (
    <>
      <div className="card">
        <div className="row">
          {hasAudio && (
            <PlayButton
              sound={sound}
              what={id}
              label={copy.listen.hearQuestion}
              play={() => void flow.play(id)}
              stop={flow.quiet}
            />
          )}
          <p className={`grow ${text ? 'quote' : ''}`}>{text ?? copy.listen.spoken}</p>
        </div>
        <ByAi turn={question} />
        {forChild && <p className="small soft">{copy.forChild({ name: forChild.name })}</p>}
        <SoundTrouble sound={sound} what={id} />
      </div>
      <SomethingWrong what={what} by={question.author} me={me} says="openQuestion" />
      <CheckNote check={check} forChild={forChild !== undefined} what={what} again={() => void flow.open()} />
      {opensAt !== undefined && (
        <Opens at={opensAt} isStopping={doing.is === 'working'} stop={() => void flow.stopQuestion(id)} />
      )}
    </>
  )
}

const playsAt = (sound: GatheringPage['sound'], { id }: Turn) =>
  sound.is === 'playing' && sound.what === id ? sound.atMs : null

const seenAs = (members: GatheringPage['members'], { personId }: Turn['author']) => ({
  who: whoJoined(members, personId),
  picture: pictureIn(members, personId),
})

type ToldProps = Props & { story: Turn }

function Told(props: ToldProps) {
  const copy = useWords()
  const { story, part, page, flow, aloud, isMain, isOut, hiddenAtFirst } = props
  const isHidden = story.isHiddenHere === true
  const name = nameIn(page.members, part.thread.teller) ?? copy.somebody
  return (
    <>
      <section className="card">
        <Teller {...props} name={name} />
        <SoundTrouble sound={page.sound} what={story.id} />
        {story.text === null ? (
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
        ) : (
          <p className="quote">{story.text}</p>
        )}
      </section>
      <PutIntoAMemory what={{ kind: 'turn', id: story.id }} />
      <ToJustMe key={`just me ${story.id}`} what={{ kind: 'turn', id: story.id }} isIn={story.inJustMe === true} />
      <Show story={story} part={part} page={page} name={name} />
      <StoryAloud key={`aloud ${story.id}`} part={part} page={page} aloud={aloud} />
      <BesideStory key={story.id} story={story} page={page} name={name} isOut={isOut} />
      <CheckNote
        check={story.check}
        about="story"
        forChild={part.question?.forChild !== undefined}
        what={{ kind: 'turn', id: story.id }}
        again={() => void flow.open()}
      />
      {part.mayConfirm && <Confirm story={story} name={name} page={page} flow={flow} />}
      {hiddenAtFirst.includes(story.id) && (
        <HiddenAtFirst id={story.id} page={page} again={() => void flow.open()} isBack={!isHidden} />
      )}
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

function Reply({ reply, isMine, page, flow }: { reply: Turn; isMine: boolean } & Pick<Props, 'page' | 'flow'>) {
  const copy = useWords()
  const { me, sound, members } = page
  const name = nameIn(members, reply.author) ?? copy.somebody
  const what = { kind: 'turn', id: reply.id } as const
  const { text } = asRead(reply)
  return (
    <div className="card">
      <div className="row">
        <Face {...seenAs(members, reply.author)} name={name} size="small-face" />
        <span className="grow">
          <b>{name}</b>
          {text !== null && <p>{text}</p>}
        </span>
        {reply.hasAudio && (
          <PlayButton
            sound={sound}
            what={reply.id}
            label={copy.listen.reply({ name })}
            play={() => void flow.play(reply.id)}
            stop={flow.quiet}
          />
        )}
      </div>
      <ByAi turn={reply} />
      <SoundTrouble sound={sound} what={reply.id} />
      <SomethingWrong what={what} by={reply.author} me={me} />
      <CheckNote check={reply.check} what={what} again={() => void flow.open()} />
      {isMine && <DeleteMine id={reply.id} isStory={false} page={page} flow={flow} />}
    </div>
  )
}
