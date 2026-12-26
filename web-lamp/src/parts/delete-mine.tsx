import type { TurnId } from '@anvaya/shared'
import type { GatheringPage, useGathering } from '../../../web/src/flows'
import { Link } from '../../../web-grey/src/router'
import { useWords } from '../copy'
import { Page } from './page'
import { Sure } from './sure'

interface DeleteMineProps {
  id: TurnId
  /** What somebody was asked for, and not a side or a reply. */
  isStory: boolean
  page: Pick<GatheringPage, 'doing'>
  flow: Pick<ReturnType<typeof useGathering>[1], 'deleteTurn'>
}

/** Only under what they told themselves. */
export function DeleteMine({ id, isStory, page: { doing }, flow }: DeleteMineProps) {
  const { deleteMine: words } = useWords()
  return (
    <Sure
      {...words}
      open={isStory ? words.open : words.openOther}
      lang={undefined}
      isWorking={doing.is === 'working'}
      act={() => void flow.deleteTurn(id)}
      steps={{ open: 'mine.delete', yes: 'mine.yes-delete' }}
    />
  )
}

export function DeletedNote() {
  const { deleteMine } = useWords()
  return (
    <p role="status" className="plainly" data-step="mine.deleted">
      {deleteMine.done}
    </p>
  )
}

/** It was all that this page showed. */
export function DeletedScreen() {
  const { deleteMine, sent } = useWords()
  return (
    <Page title={deleteMine.done} quiet>
      <Link to="/" className="press" data-step="mine.deleted">
        {sent.done}
      </Link>
    </Page>
  )
}
