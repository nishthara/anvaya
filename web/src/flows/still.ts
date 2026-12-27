/** `isOver`: it isn't in the list any more, and only keeps its place. Show it as it was, with its button off. */
export type Still<T> = T & { isOver: boolean }

/**
 * For a list whose lines stay where they were until it is opened again, whatever comes from elsewhere, or the next one
 * would come under a finger. Only for lines that everybody who sees them may go on seeing. Make one with each flow, and
 * give it every answer. What is new comes in where the answer has it.
 */
export function createStill<T extends { id: string }>(): (answer: readonly T[]) => Still<T>[] {
  let shown: Still<T>[] = []
  return (answer) => {
    const isThere = new Set(answer.map(({ id }) => id))
    const left = [...shown]
    const over = (lines: Still<T>[]) =>
      lines.filter(({ id }) => !isThere.has(id)).map((one) => ({ ...one, isOver: true }))
    const lines = answer.flatMap((one) => {
      const at = left.findIndex(({ id }) => id === one.id)
      return [...over(left.splice(0, at + 1)), { ...one, isOver: false }]
    })
    // Whatever is new stands above what follows it, so those that went above it come first.
    shown = [...lines, ...over(left)]
    return shown
  }
}
