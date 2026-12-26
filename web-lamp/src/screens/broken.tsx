import { useChildsPhone } from '../../../web/src/flows'
import { NotNow } from '../parts/page'
import { ItBroke } from './child-view'

const again = () => {
  window.location.reload()
}

/** Says that something broke, and offers to begin again. A child gets only that: no numbers, and no way out. */
export function BrokenScreen() {
  return useChildsPhone() ? <ItBroke again={again} /> : <NotNow show="failed" again={again} />
}
