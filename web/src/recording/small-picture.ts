/** Enough for the largest face on a sharp screen. */
const MOST_PIXELS = 512
const QUALITY = 0.85

/**
 * A photo as a small square, cut from its middle. It is drawn anew, so nothing goes along of where and when it was taken.
 * An <img> turns it the right way up on every phone we work on, and `createImageBitmap` doesn't on older iPhones. Null
 * when this phone can't do it.
 */
export async function makeSmallPicture(photo: Blob): Promise<Blob | null> {
  const url = URL.createObjectURL(photo)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth: width, naturalHeight: height } = image
    const side = Math.min(width, height)
    const size = Math.min(side, MOST_PIXELS)
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
    const paint = canvas.getContext('2d')
    if (!paint || size === 0) return null
    // A JPEG shows as black what one can see through.
    paint.fillStyle = 'white'
    paint.fillRect(0, 0, size, size)
    paint.imageSmoothingQuality = 'high'
    paint.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size)
    const small = await new Promise<Blob | null>((done) => {
      canvas.toBlob(done, 'image/jpeg', QUALITY)
    })
    return small?.type === 'image/jpeg' ? small : null
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}
