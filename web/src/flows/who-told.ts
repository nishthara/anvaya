import type { Turn } from '@anvaya/shared'

interface Asks {
  title: (said: { name: string }) => string
  yes: (said: { name: string }) => string
}

/** What stands under an answer that nobody has said yes to: about a voice only where there is one to hear. */
export const whoTold = ({ typed, ...heard }: Asks & { typed: Asks }, { hasAudio }: Pick<Turn, 'hasAudio'>): Asks =>
  hasAudio ? heard : typed
