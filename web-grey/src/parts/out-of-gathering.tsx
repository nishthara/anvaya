import type { Turn } from '@anvaya/shared'
import { nameIn, useTakingDown } from '../../../web/src/flows'
import type { GatheringPage } from '../../../web/src/flows'
import { useWords } from '../copy'
import { OutOfCircle } from './out-of-circle'
import { TakingOut } from './taking-out'
import type { Out } from './taking-out'

type Page = Pick<GatheringPage, 'me' | 'members' | 'circleId' | 'circleName'>
interface TurnProps {
  turn: Turn
  page: Page
}
type Leaving = TurnProps & { isOut: (how: Out) => void }

/** For a parent, beside somebody else's question, story or side that photos, films or pages came with. */
export function NotForMyChild(props: Leaving) {
  const { turn, page } = props
  if (!turn.media || turn.author.personId === page.me.id) return null
  return <Offered key={turn.id} {...props} />
}

/** Whether they may is known a little later, so there is room for it from the start. */
function Offered({ turn, page: { circleId, members }, isOut }: Leaving) {
  const copy = useWords()
  const what = { kind: 'turn', id: turn.id } as const
  const [state, flow] = useTakingDown(what, [circleId])
  return (
    <div className="col kept-free">
      {state.show === 'ready' && (
        <TakingOut
          page={state.data}
          take={(from, since, isUnsafe) => {
            void flow.take(from, since).then((isDone) => {
              if (isDone) isOut({ unsafe: isUnsafe ? what : null })
            })
          }}
          name={nameIn(members, turn.author) ?? copy.somebody}
          allOf={turn.kind === 'question' ? 'question' : 'answer'}
        />
      )}
    </div>
  )
}

/** Why something they asked or told isn't in the circle any more. It stands here again by itself after a yes. */
export function OutHere({ turn, page: { circleId, circleName }, again }: TurnProps & { again: () => void }) {
  return (
    <OutOfCircle
      lines={turn.takenDown}
      circles={circleName === null ? [] : [{ id: circleId, name: circleName }]}
      media={turn.media ?? []}
      again={again}
      isReply
    />
  )
}
