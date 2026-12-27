import type { ComponentProps } from 'react'
import { useWords } from '../../../web-grey/src/copy'
import { NotNow, Page as GreyPage } from '../../../web-grey/src/parts/page'
import { useAddress } from '../../../web-grey/src/router'
import { isQuiet } from '../quiet'

export { NotNow }

export function Page({ className = '', ...rest }: ComponentProps<typeof GreyPage>) {
  const address = useAddress()
  const { title } = useWords().trouble.not_found
  // What isn't there looks the same everywhere. Otherwise a stranger sees that /admin is there.
  const isCalm = isQuiet(address) && rest.title !== title
  return <GreyPage {...rest} className={`${className} ${isCalm ? 'quiet' : ''}`} />
}
