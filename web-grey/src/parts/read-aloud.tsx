import type { Reading } from '@anvaya/shared'
import { nameIn, offWhile } from '../../../web/src/flows'
import type { AloudFlow, AloudItem, AloudPage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import type { Said } from '../copy'
import { languagesIn } from '../languages'
import { PlayButton, SoundTrouble } from './sound'

const titleOf = ({ what }: Reading, { aloud }: Said) =>
  what.kind === 'story' ? aloud.story : (what.title ?? aloud.noTitle)

interface ReadAloudProps {
  item: AloudItem
  page: Pick<AloudPage, 'me' | 'sound' | 'isResting'> & {
    circle: Pick<AloudPage['circle'], 'members'>
    doing: { is: string }
  }
  flow: Pick<AloudFlow, 'play' | 'quiet' | 'remove'>
  /** Where the page itself says already what it is. */
  name?: string
}

/** One reading. Who made it stands in it all the time, also while it plays. */
export function ReadAloud({ item, page, flow, name }: ReadAloudProps) {
  const [{ words: copy, tag }] = useLanguage()
  const { reading, mayDelete } = item
  const { id, status, language } = reading
  const title = name ?? titleOf(reading, copy)
  const isTitled = reading.what.kind === 'tale' && reading.what.title !== undefined
  return (
    <li className="card made" data-step="aloud.reading">
      <div className="row">
        {status === 'ready' && (
          <PlayButton
            sound={page.sound}
            what={id}
            label={copy.aloud.play({ title })}
            play={() => void flow.play(id)}
            stop={flow.quiet}
            step="aloud.play"
          />
        )}
        <div className="grow">
          <b lang={isTitled ? language : undefined}>{title}</b>
          <p className="small soft">{languagesIn(tag).find(({ value }) => value === language)?.name}</p>
        </div>
      </div>
      <MadeBy reading={reading} page={page} />
      {status !== 'ready' && <p role="status">{copy.aloud.status[status]}</p>}
      <SoundTrouble sound={page.sound} what={id} />
      {mayDelete && (
        <button
          className="plain"
          {...offWhile({ isWorking: page.doing.is === 'working', isResting: page.isResting })}
          onClick={() => void flow.remove(id)}
          data-step="aloud.delete"
        >
          {copy.aloud.delete}
        </button>
      )}
    </li>
  )
}

function MadeBy({ reading: { voice }, page: { circle, me } }: { reading: Reading; page: ReadAloudProps['page'] }) {
  const [{ words: copy, langs }] = useLanguage()
  const { copied, yours, standard } = copy.aloud.made
  const isMine = voice.kind === 'copied' && voice.person.personId === me.id
  const said =
    voice.kind === 'standard' ? standard : copied({ name: nameIn(circle.members, voice.person) ?? copy.somebody })
  return (
    <p className="made-by small" lang={langs.aloud.made.standard} data-step="aloud.made-voice">
      {isMine ? yours : said}
    </p>
  )
}
