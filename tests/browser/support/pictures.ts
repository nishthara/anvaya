/** A real picture, made by the browser itself, and chosen as from the phone. */
export const choosesPicture = (step: string, colour = '#999') => `(async () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 300 })
  const paint = canvas.getContext('2d')
  paint.fillStyle = '${colour}'
  paint.fillRect(0, 0, 400, 300)
  const picture = await new Promise((done) => canvas.toBlob(done, 'image/jpeg'))
  const chosen = new DataTransfer()
  chosen.items.add(new File([picture], 'mango.jpg', { type: 'image/jpeg' }))
  const field = document.querySelector('[data-step="${step}"]')
  field.files = chosen.files
  field.dispatchEvent(new Event('change', { bubbles: true }))
})()`
