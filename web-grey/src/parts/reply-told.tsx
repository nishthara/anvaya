import type { Turn } from '@anvaya/shared'
import { asRead, nameIn } from '../../../web/src/flows'
import type { GatheringPage, useGathering } from '../../../web/src/flows'
import { useWords } from '../copy'
import { CheckNote } from './check-note'
import { DeleteMine } from './delete-mine'
import { Face } from './face'
import { SeenFiles } from './files'
import { OutHere } from './out-of-gathering'
import { seenAs } from './seen-as'
import { SomethingWrong } from './something-wrong'
import { PlayButton, SoundTrouble } from './sound'
import { ByAi } from './their-words'

interface ReplyProps {
  reply: Turn
  isMine: boolean
  page: GatheringPage
  flow: ReturnType<typeof useGathering>[1]
}
/** What somebody said to one person about a story. */
export function ReplyTold({ reply, isMine, page, flow }: ReplyProps) {
  const copy = useWords()
  const { me, sound, members } = page
  const name = nameIn(members, reply.author) ?? copy.somebody
  const what = { kind: 'turn', id: reply.id } as const
  const { text } = asRead(reply)
  const again = () => void flow.open()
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
      <SeenFiles turn={reply} />
      <SomethingWrong what={what} by={reply.author} me={me} />
      <CheckNote check={reply.check} what={what} again={again} />
      <OutHere turn={reply} page={page} again={again} />
      {isMine && <DeleteMine id={reply.id} isStory={false} page={page} flow={flow} />}
    </div>
  )
}
