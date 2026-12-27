import { useHelperThere } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Link } from '../router'
import { Icon } from './icons'

/**
 * The way to talk to Anvaya. Whether there is somebody to talk to may be known last of all, so its place is kept free as
 * large as it will be, and nothing moves under a finger.
 */
export function ToTalking() {
  const copy = useWords()
  const [there] = useHelperThere()
  const isThere = there === 'yes'
  return (
    <Link
      to="/talk"
      className={`big quiet with-icon${isThere ? '' : ' its-place'}`}
      data-step={isThere ? 'talking.open' : undefined}
    >
      <Icon name="microphone" />
      {copy.talking.open}
    </Link>
  )
}

/** Beside the question about AI, or nobody would learn of it. It comes late too, into its own place. */
export function WithAYes() {
  const [{ words: copy, langs }] = useLanguage()
  const [there] = useHelperThere()
  const isTrue = there === 'needs_yes'
  return (
    <p
      className={`small${isTrue ? '' : ' its-place'}`}
      lang={langs.talking.withYes}
      data-step={isTrue ? 'talking.with-a-yes' : undefined}
    >
      {copy.talking.withYes}
    </p>
  )
}
