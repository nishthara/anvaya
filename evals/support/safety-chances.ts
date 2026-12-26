import { existsSync, readFileSync } from 'node:fs'
import { kept } from './folders'

type Answers = Record<string, { probabilities?: { yes?: number } }>

/**
 * What the first look thought of each practice story, from its recorded answers. The limits in core/safety/rules.ts are
 * applied afterwards, so they can be chosen here without asking again.
 */
export function safetyChances(ids: string[]): string {
  const found = ids.map((id) => ({ id, said: likeliest(id) }))
  if (found.every(({ said }) => said === undefined)) return 'Safety practice: not recorded here. See README.md'
  const rows = found.map(({ id, said }) => id.padEnd(16) + (said ?? '-'))
  return ['Safety practice, the three likeliest things for each', ...rows].join('\n')
}

function likeliest(id: string): string | undefined {
  const file = new URL(`sarvam/safety/${id}.json`, kept('recorded'))
  if (!existsSync(file)) return undefined
  const recorded = JSON.parse(readFileSync(file, 'utf8')) as { answer?: { answers?: Answers } | null }[]
  const answers = recorded.map(({ answer }) => answer?.answers).find((one) => one !== undefined)
  if (!answers) return undefined
  return Object.entries(answers)
    .map(([about, { probabilities }]) => ({ about, chance: probabilities?.yes ?? 0 }))
    .toSorted((one, other) => other.chance - one.chance)
    .slice(0, 3)
    .map(({ about, chance }) => `${about} ${chance.toFixed(3)}`.padEnd(22))
    .join('')
    .trimEnd()
}
