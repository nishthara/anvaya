import { useChildsPhone } from '../../../web/src/flows'
import { useWords } from '../../../web-grey/src/copy'
import { NotNow } from '../../../web-grey/src/parts/page'

const again = () => {
  window.location.reload()
}

/** Says that something broke, and offers to begin again. A child gets only that: no numbers, and no way out. */
export function BrokenScreen() {
  const { trouble, tryAgain } = useWords()
  if (!useChildsPhone()) return <NotNow show="failed" again={again} />
  return (
    <main className="page childs">
      <h1>{trouble.failed.title}</h1>
      <p>{trouble.failed.text}</p>
      <button className="big" onClick={again}>
        {tryAgain}
      </button>
    </main>
  )
}
