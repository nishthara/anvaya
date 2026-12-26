import { useState } from 'react'
import { partsOfChild } from './childs-page'
import type { SeenOfChild } from './childs-page'

/** What there is on the page of a child. Once it was there, a part that loads again leaves the others in their place. */
export function usePartsOfChild(isReady: boolean, seen: Omit<SeenOfChild, 'wasThere'>) {
  const [wasThere, setWasThere] = useState(false)
  const parts = partsOfChild({ ...seen, wasThere })
  const isThere = isReady && parts.is === 'there'
  if (isThere !== wasThere) setWasThere(isThere)
  return parts
}
