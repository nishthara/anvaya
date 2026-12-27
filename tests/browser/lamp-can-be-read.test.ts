import { expect, it, vi } from 'vitest'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp can be read')

/**
 * Every word in sight that is too close in colour to what lies behind it, and every such edge of a number to call.
 * A field from edge to edge is painted as a border image, and is what lies behind as well.
 */
const HARD_TO_READ = `(() => {
  const rgb = (text) => (text.match(/rgba?\\([^)]+\\)/) ?? [''])[0].match(/[\\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]
  const light = (colour) => {
    const [r, g, b] = colour.map((one) => (one / 255 <= 0.04045 ? one / 255 / 12.92 : ((one / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (one, other) => {
    const [high, low] = [light(one), light(other)].sort((a, b) => b - a)
    return (high + 0.05) / (low + 0.05)
  }
  const behind = (one) => {
    if (!one) return [255, 255, 255]
    const { backgroundColor, borderImageSource } = getComputedStyle(one)
    const plain = rgb(backgroundColor)
    if ((plain[3] ?? 1) > 0.99) return plain
    if (borderImageSource.includes('gradient')) return rgb(borderImageSource)
    return behind(one.parentElement)
  }
  const found = []
  const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (words.nextNode()) {
    const one = words.currentNode.parentElement
    const text = words.currentNode.data.trim()
    if (!text || !one.checkVisibility() || one.closest('.unseen, svg, script, style')) continue
    const by = ratio(rgb(getComputedStyle(one).color), behind(one))
    if (by < 4.5) found.push(text.slice(0, 40) + ' ' + by.toFixed(1))
  }
  for (const one of document.querySelectorAll('.call')) {
    if (!one.checkVisibility()) continue
    const by = ratio(rgb(getComputedStyle(one).borderTopColor), behind(one.parentElement))
    if (by < 3) found.push('the edge of ' + one.innerText + ' ' + by.toFixed(1))
  }
  return found
})()`

it('every word can be read, also the helplines once "Need help?" is open', async () => {
  const play = played()
  const { origin, arjun, other, told } = play
  await other.open(`${origin}/`)
  await other.taps('help.need')
  expect(await other.says('help.need')).toContain('112')
  expect.soft(await other.tab.run(HARD_TO_READ), 'the first page').toEqual([])
  await told('Kamala', 'can read whom to call on the first page')

  const { circle } = await arjunAndPaati(play)
  const inIt = ['', '/care', '/invite', '/who'].map((page) => `/circles/${circle.id}${page}`)
  for (const path of ['/', '/ask', '/post', '/me', '/me/timeline', '/me/reports', '/children', ...inIt, '/nowhere']) {
    await arjun.open(origin + path)
    await arjun.sees('help.need')
    await new Promise((resolve) => setTimeout(resolve, 700))
    await arjun.taps('help.need')
    expect.soft(await arjun.tab.run(HARD_TO_READ), path).toEqual([])
  }
  await told('Arjun', 'can read whom to call')
}, 120_000)
