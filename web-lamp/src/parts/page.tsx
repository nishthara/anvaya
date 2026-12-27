import type { ComponentProps } from 'react'
import { NotNow, Page as GreyPage } from '../../../web-grey/src/parts/page'
import { useAddress } from '../../../web-grey/src/router'
import { isQuiet } from '../quiet'

export { NotNow }

export function Page({ className = '', ...rest }: ComponentProps<typeof GreyPage>) {
  const address = useAddress()
  return <GreyPage {...rest} className={`${className} ${isQuiet(address) ? 'quiet' : ''}`} />
}
