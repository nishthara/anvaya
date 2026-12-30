import type { Home } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Link } from '../router'

/** For the two admins alone. No number and no reason, because somebody may stand beside them. */
export function SomethingWaits({ me }: Pick<Home, 'me'>) {
  const [{ words, langs }] = useLanguage()
  if (!me.somethingWaits) return null
  return (
    <Link to="/admin" className="plain" lang={langs.admin.somethingWaits} data-step="home.something-waits">
      {words.admin.somethingWaits}
    </Link>
  )
}
