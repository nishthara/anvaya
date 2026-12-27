/** @typedef {{ steps: string[], hooks: string[], requests: Set<string> }} About what a screen has to do with */

/** Tables line by line without their head, lists by their lines, and everything else in paragraphs. @param {string} part */
function piecesOf(part) {
  return part.split(/\n{2,}/).flatMap((piece) => {
    const lines = piece.split('\n')
    if (piece.startsWith('|')) return lines.slice(2)
    return piece.startsWith('- ') ? lines : [piece]
  })
}

/**
 * What a long document says about one screen: whole parts that count for all, and elsewhere only what names a step, a
 * hook or a request of it.
 * @param {string} text
 * @param {{ whole: string[], about: About, letters: number }} needs
 */
export function guideFor(text, { whole, about, letters }) {
  const names = [...about.steps, ...about.hooks, ...about.requests].map((name) => `\`${name}\``)
  const parts = text.split(/^(?=#{1,6} )/m).map((part) => ({ part, title: part.split('\n')[0] ?? '' }))
  const isWhole = (/** @type {{ title: string }} */ { title }) => whole.includes(title)
  const wanted = parts.filter(isWhole).map(({ part }) => part.trim())
  let left = letters - wanted.join('').length
  const others = parts
    .filter((one) => !isWhole(one))
    .flatMap(({ part, title }) => {
      const pieces = piecesOf(part)
        .filter((piece) => names.some((name) => piece.includes(name)))
        // Tables are drawn with many spaces.
        .map((piece) => piece.replaceAll(/ {2,}/g, ' '))
        .filter((piece) => {
          if (piece.length > left) return false
          left -= piece.length
          return true
        })
      return pieces.length === 0 ? [] : [`${title}\n\n${pieces.join('\n')}`]
    })
  return [...wanted, ...others].join('\n\n')
}
