import { SafetyCategory, SafetyReason } from '@anvaya/shared'
import type { Part } from './safety-port'

/** What a doubt can be about. Words about hurting oneself are never held, so nobody is asked about them again. */
export type Doubt = Exclude<SafetyCategory, 'self_harm'>

export interface Opinion {
  verdict: 'fine' | 'hold'
  /** Null when it is fine. */
  about: Doubt | null
  reasons: SafetyReason[]
}

export interface Argument {
  agrees: boolean
  reasons: SafetyReason[]
}

/** Dearer models, for what the first look isn't sure of. They only say what they see, and our own code decides. */
export interface SecondLookPort {
  /** `isReported` when people close to its author were troubled by it, and not our own check. */
  judge: (part: Part, doubts: Doubt[], isReported?: boolean) => Promise<Opinion>
  /** Another model, told to argue against letting it through. */
  challenge: (part: Part, opinion: Opinion, isReported?: boolean) => Promise<Argument>
  /** In paise, rounded up. */
  prices: { judge: number; challenge: number }
}

/** Null for anything but exactly what was asked for. Nothing else ever lets something through. */
export function opinionIn(answer: unknown): Opinion | null {
  const { verdict, about, reasons } = fieldsOf(answer, ['verdict', 'about', 'reasons'])
  const why = reasonsIn(reasons)
  if (why === null) return null
  if (verdict === 'fine' && about === null) return { verdict, about, reasons: why }
  const category = SafetyCategory.safeParse(about).data
  if (verdict !== 'hold' || category === undefined || category === 'self_harm') return null
  return { verdict, about: category, reasons: why }
}

export function argumentIn(answer: unknown): Argument | null {
  const { agrees, reasons } = fieldsOf(answer, ['agrees', 'reasons'])
  const why = reasonsIn(reasons)
  return typeof agrees === 'boolean' && why !== null ? { agrees, reasons: why } : null
}

/** Nothing at all when there are more or fewer than these. */
function fieldsOf(answer: unknown, names: string[]): Record<string, unknown> {
  const fields = typeof answer === 'object' && answer !== null ? { ...answer } : {}
  return Object.keys(fields).toSorted().join() === names.toSorted().join() ? fields : {}
}

const reasonsIn = (reasons: unknown): SafetyReason[] | null =>
  SafetyReason.array().min(1).safeParse(reasons).data ?? null
