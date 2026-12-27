import { useEverythingNew } from '../../../web/src/flows'
import type { EverythingNew } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { HasCome } from '../parts/has-come'
import { useInPlace } from '../parts/keeps-shape'
import { NewLines } from '../parts/new-lines'
import { Older } from '../parts/older'
import { NotNow, Page } from '../parts/page'
import { cameFrom } from '../way-back'
import { newLine } from '../whats-new'

/** All that is new, by when it came. What was written stays unsaid here too. */
export function EverythingNewScreen() {
  const [state, flow] = useEverythingNew()
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  return <List {...state.data} older={() => void flow.more()} />
}

/** While it is open, nothing in it moves. */
function List({ me, members, things: now, more, older }: EverythingNew & { older: () => void }) {
  const [{ words: copy, langs }] = useLanguage()
  const { title } = copy.everythingNew
  const { things, isGone, hasCome, showsAll } = useInPlace(now)
  const lines = things.map((one) => {
    const line = newLine(one, { me: me.id, members }, copy)
    return { ...line, to: cameFrom(line.to, '/new'), key: one.key, isGone: isGone(one) }
  })
  const show = () => {
    showsAll()
    window.scrollTo(0, 0)
    // The button goes, and the keyboard with it. What is new begins right below.
    document.querySelector('h1')?.focus({ preventScroll: true })
  }
  return (
    <Page
      title={title}
      heading={<span lang={langs.everythingNew.title}>{title}</span>}
      back="/"
      className="keeps-shape everything-new"
      aboveBar={<HasCome isTrue={hasCome} show={show} />}
      bar
    >
      {lines.length === 0 && more === 'none' && !hasCome && (
        <p className="soft" data-step="new.none">
          {copy.home.nothingNew}
        </p>
      )}
      <NewLines lines={lines} />
      <Older more={more} show={older} />
    </Page>
  )
}
