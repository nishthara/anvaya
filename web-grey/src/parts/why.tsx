import { useLanguage } from '../copy'

/** A parent's child needn't be in it. Whoever runs the circle is asked nothing about a child. */
const REASONS = ['child', 'unsafe', 'uncomfortable', 'rather_not', 'not_said'] as const
export type Reason = (typeof REASONS)[number]

interface WhyProps {
  isParent: boolean
  /** Only the page knows it, and only while it is open. Never send it, keep it, or put it into an address. */
  chosen: Reason | null
  choose: (why: Reason) => void
  /** Whose thing it is, as they call them. */
  name: string
}
/** They needn't say why, and what they choose changes nothing about whether they may take it out. */
export function Why({ isParent, chosen, choose, name }: WhyProps) {
  const [{ words: copy, langs }] = useLanguage()
  const { why } = copy.takenDown.take
  return (
    <div className="col" lang={langs.takenDown.take.why.title}>
      <p>{why.title}</p>
      <div className="chips" role="group" aria-label={why.title}>
        {REASONS.filter((one) => isParent || one !== 'child').map((one) => (
          <button
            key={one}
            className="chip"
            value={one}
            aria-pressed={chosen === one}
            onClick={() => {
              choose(one)
            }}
            data-step="taking.why"
          >
            {why[one]}
          </button>
        ))}
      </div>
      <p className="small soft">{why.staysHere({ name })}</p>
    </div>
  )
}
