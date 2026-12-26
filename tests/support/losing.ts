import type { EndpointName, RequestInput } from '@anvaya/shared'
import { expect } from 'vitest'
import type { Call } from '../../web/src/api/client'

/** Everything arrives, but of these the answer is lost, as often as it says. */
export function losing(call: Call, name: EndpointName, times = 1) {
  let left = times
  const lossy: Call = async <K extends EndpointName>(asked: K, input: RequestInput<K>) => {
    const answer = await call(asked, input)
    if (asked !== name || left === 0) return answer
    expect(answer).toMatchObject({ ok: true })
    left -= 1
    return { ok: false, error: 'offline' }
  }
  return lossy
}
