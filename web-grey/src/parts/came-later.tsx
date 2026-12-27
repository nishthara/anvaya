import { useState } from 'react'
import { ParentRequestsOf } from './parent-requests'
import type { Requests } from './parent-requests'
import { WhoseQuestions } from './whose-question'
import type { Whose } from './whose-question'

/** The end of a page: what came while it was open. Whichever kind came first stays above, so the other pushes nothing down. */
export function CameLater({ whose, requests }: { whose: Whose; requests: Requests }) {
  const [above, setAbove] = useState<'whose' | 'requests' | null>(null)
  if (above === null && (whose.hasLate || requests.hasLate)) setAbove(whose.hasLate ? 'whose' : 'requests')
  const parts = [
    <WhoseQuestions key="whose" whose={whose} came="later" />,
    <ParentRequestsOf key="requests" requests={requests} came="later" />,
  ]
  return above === 'requests' ? parts.reverse() : parts
}
