/** A made-up page with writing on it, chosen as from the phone. */
export const photographs = (lines: string[]) => `(async () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 900, height: 600 })
  const paint = canvas.getContext('2d')
  paint.fillStyle = '#f6f1e4'
  paint.fillRect(0, 0, 900, 600)
  paint.fillStyle = '#24324f'
  paint.font = 'italic 52px cursive'
  const lines = ${JSON.stringify(lines)}
  lines.forEach((line, n) => paint.fillText(line, 60, 130 + n * 100))
  const picture = await new Promise((done) => canvas.toBlob(done, 'image/jpeg'))
  const chosen = new DataTransfer()
  chosen.items.add(new File([picture], 'page.jpg', { type: 'image/jpeg' }))
  const field = document.querySelector('[data-step="post.choose-page"]')
  field.files = chosen.files
  field.dispatchEvent(new Event('change', { bubbles: true }))
})()`
