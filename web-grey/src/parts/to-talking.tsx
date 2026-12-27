import { useHelperThere } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Link } from '../router'
import { Icon } from './icons'

/** The way to talk to Anvaya. Nothing at all where there is nobody to talk to. */
export function ToTalking() {
  const copy = useWords()
  const [there] = useHelperThere()
  if (there !== 'yes') return null
  return (
    <Link to="/talk" className="big quiet with-icon" data-step="talking.open">
      <Icon name="microphone" />
      {copy.talking.open}
    </Link>
  )
}

/** Beside the question about AI, or nobody would learn of it. */
export function WithAYes() {
  const [{ words: copy, langs }] = useLanguage()
  const [there] = useHelperThere()
  if (there !== 'needs_yes') return null
  return (
    <p className="small" lang={langs.talking.withYes} data-step="talking.with-a-yes">
      {copy.talking.withYes}
    </p>
  )
}
