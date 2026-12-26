import type { Row } from './marks'

/**
 * Jobs in which Sarvam is below the mark today. Each still shows as "BELOW THE MARK".
 * Its score may not drop under `floor`, which is what it scored when it was written down here.
 * Raise a floor when a job improves, and remove the job once it reaches its mark. Never lower one for a prompt.
 * Recording more stories changes the score for a fair reason, so write the new score here in that same commit.
 */
export const KNOWN_GAPS: Partial<Record<Row, { floor: number; why: string }>> = {
  letterWarmth: { floor: 0.846, why: 'a Hindi letter to a grandmother slips from आप to तुम once' },
  heard: { floor: 0.84, why: 'spells spoken Tamil as it is written, and English words in Tamil letters' },
}

/** Their answers show how sure the models were of each text, and this repository is public. So they are kept elsewhere. */
export const NOT_PUBLISHED: ReadonlySet<string> = new Set(['safety', 'safety-doubts', 'safety-pictures'])
