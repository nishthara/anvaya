import { createServer } from 'node:net'
import { expect, it } from 'vitest'
import { freePort, startDesign } from '../browser/support/design'

it('nobody else gets the port of a website while it is built, and then the website is there', async () => {
  const port = await freePort()
  const other = createServer()
  const why = await new Promise((resolve) => {
    other.once('error', resolve).listen(port, '127.0.0.1', () => {
      resolve('It has the port')
    })
  })
  other.close()
  expect(why).toMatchObject({ code: 'EADDRINUSE' })

  await startDesign('web-grey', port, 'http://127.0.0.1:9')
  const page = await fetch(`http://localhost:${String(port)}/sign-up`)
  expect(page.status).toBe(200)
  expect(await page.text()).toContain('<div id="root">')
}, 60_000)
