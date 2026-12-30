/** What the phone can be asked and may never answer. After this long it counts as `otherwise`, and we go on. */
const LONG_ENOUGH_MS = 2000

export async function atMost<T>(said: Promise<T>, otherwise: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const longEnough = new Promise<T>((done) => {
    timer = setTimeout(() => {
      done(otherwise)
    }, LONG_ENOUGH_MS)
  })
  const is = await Promise.race([said, longEnough])
  clearTimeout(timer)
  return is
}
