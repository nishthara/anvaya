import type { ThreadId } from '@anvaya/shared'
import { usePrivateLink } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Sure } from './sure'

/** Under a question that waits for somebody without an account. */
export function StopLink({ threadId, name }: { threadId: ThreadId; name: string }) {
  const { privateLink: copy } = useWords()
  const [state, flow] = usePrivateLink(threadId)
  if (state.is === 'stopped') {
    return (
      <p role="status" data-step="link.stopped">
        {copy.done}
      </p>
    )
  }
  return (
    <>
      <Sure
        {...{ open: copy.open, title: copy.title, text: copy.text({ name }), yes: copy.yes, no: copy.no }}
        lang={undefined}
        isWorking={state.is === 'working'}
        act={() => void flow.stop()}
        steps={{ open: 'link.stop', yes: 'link.yes-stop' }}
      />
      <p role="alert">{state.is === 'refused' && copy.trouble[state.why]}</p>
    </>
  )
}
