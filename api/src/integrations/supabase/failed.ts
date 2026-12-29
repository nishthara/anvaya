/** Postgres repeats whole rows in its errors. So this keeps only its code, and which rule of ours was broken. */
export class DatabaseFailed extends Error {
  override readonly name = 'DatabaseFailed'
  /** Like 23505, or ECONNREFUSED when nobody was there. Or one of our own words, for what comes without a code. */
  readonly code: string

  constructor(error: unknown) {
    const code = wordFrom(error, 'code') ?? withoutCode(error)
    const rule = wordFrom(error, 'constraint')
    super(`The database failed (${rule === undefined ? code : `${code}, ${rule}`})`)
    this.code = code
  }
}

/** What our own side of the connection says. Its text is only compared, and never repeated. */
const SAID = {
  'timeout exceeded when trying to connect': 'none_free',
  'Connection terminated due to connection timeout': 'no_answer',
  'Connection terminated unexpectedly': 'cut_off',
} as const

function withoutCode(error: unknown): string {
  const said = error instanceof Error ? error.message : ''
  return Object.hasOwn(SAID, said) ? SAID[said as keyof typeof SAID] : 'unknown'
}

function wordFrom(error: unknown, name: 'code' | 'constraint'): string | undefined {
  const value = typeof error === 'object' && error !== null && (error as Record<string, unknown>)[name]
  return typeof value === 'string' && /^\w{1,63}$/.test(value) ? value : undefined
}
