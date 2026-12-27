import type { CircleId, Turn } from '@anvaya/shared'
import { useTakingDown } from '../../../web/src/flows'
import type { GatheringPage } from '../../../web/src/flows'
import { SomethingWrong } from './something-wrong'
import { TakingOut } from './taking-out'

interface Props {
  story: Turn
  page: Pick<GatheringPage, 'me' | 'members' | 'circleId'>
  /** Whoever told it, as they call them. */
  name: string
  /** It is gone for them now, so the page has to say so. */
  isOut: () => void
}

/** Below somebody else's story: that something is wrong with it, and for whoever runs the circle that it can be hidden. */
export function BesideStory(props: Props) {
  const { story, page } = props
  const { me, members } = page
  const runsIt = members.some(({ id, role }) => id === me.id && role === 'core')
  if (runsIt && story.author.personId !== me.id && story.speakerConfirmed) return <ForWhoRunsIt {...props} />
  return <Wrong {...props} />
}

const Wrong = ({ story, page: { me } }: Props) => (
  <SomethingWrong what={{ kind: 'turn', id: story.id }} by={story.author} me={me} says="openStory" />
)

/** Both at once, so that nothing moves under a finger. */
function ForWhoRunsIt(props: Props) {
  const { story, page, name, isOut } = props
  const [state, flow] = useTakingDown({ kind: 'story', id: story.id }, [page.circleId])
  if (state.show === 'loading') return null
  const take = (circleId: CircleId) => {
    void flow.take(circleId).then((isGone) => {
      if (isGone) isOut()
    })
  }
  return (
    <>
      {state.show === 'ready' && <TakingOut page={state.data} take={take} name={name} isStory />}
      <Wrong {...props} />
    </>
  )
}
