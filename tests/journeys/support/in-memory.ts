import { writeFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect } from 'vitest'
import { API_VERSION, LIVE } from '@anvaya/shared'
import { WEB_ORIGIN } from '../../support/api'
import { WAIT } from '../../support/calm'
import { clearsAll, daysPass } from '../../support/housekeeping'
import { minutesPass } from '../../support/letter-drafts'
import { asksWhoseChild, createWorld } from '../../support/world'
import type { World } from '../../support/world'
import type { Place } from './place'

/** Work that waits for somebody else, such as writing down a recording, is looked at again every minute or two. */
const SOME = 3

/**
 * As with a database that is busy: whoever shares something mostly hears that it is still being checked, and the others
 * see it later. `JOURNEYS_CHECK=slowly npm run test:journeys` shows where a journey doesn't wait for that. A link to
 * pass on waits five times as long, so it still comes when it is ready.
 */
function checksSlowly(world: World): void {
  world.change({ safetyWaitMs: 100 })
  world.safety.before = () => new Promise((resolve) => setTimeout(resolve, 200))
}

/** For `npm run which-statement`, which finds the statement that a live test gave a name. */
function tellsStatements({ queries }: World): void {
  const folder = process.env.JOURNEYS_STATEMENTS
  if (folder) writeFileSync(join(folder, `${crypto.randomUUID()}.json`), JSON.stringify([...new Set(queries)]))
}

/** All of Anvaya in memory, with a real database and the made-up AI, post and storage that every other test has. */
export async function inMemory(): Promise<Place> {
  const world = await createWorld()
  await asksWhoseChild(world)
  // The other tests share at once. Here it is as in the live app.
  world.change({ shareWaitMinutes: WAIT })
  if (process.env.JOURNEYS_CHECK === 'slowly') checksSlowly(world)
  return {
    has: new Set(['time', 'emails', 'planted', 'ai', 'rehearsal']),
    origin: WEB_ORIGIN,
    ask: async (request, home) => {
      const { pathname, search } = new URL(request.url)
      const headers = { ...Object.fromEntries(request.headers), 'cf-connecting-ip': home }
      return world.send(request.method, pathname.slice(API_VERSION.length) + search, headers, await request.text())
    },
    line: async (cookie, home, origin = WEB_ORIGIN) => {
      const before = world.live.lines.length
      const headers = { origin, cookie, 'cf-connecting-ip': home, upgrade: 'websocket' }
      const { ok, status } = await world.send('GET', LIVE.path, headers)
      const line = world.live.lines[before]
      return {
        refused: ok ? null : status,
        heard: () => line?.heard ?? [],
        isOpen: () => line?.isOpen ?? false,
      }
    },
    put: (url, file) => {
      world.upload(url, file)
      return Promise.resolve()
    },
    open: async (url) => (await world.files.open(url))?.bytes ?? null,
    eventually: async (look) => {
      await world.settle()
      for (let tries = 0; tries < SOME; tries += 1) {
        try {
          return await look()
        } catch {
          await minutesPass(world, 2)
          await world.tick()
        }
      }
      return look()
    },
    emailsTo: async (address) => {
      await world.settle()
      const written = world.email.sent.filter(({ to }) => to === address).map(({ text }) => text)
      const resets = world.signIn.resets.filter(({ email }) => email === address)
      return [...written, ...resets.map(({ token }) => `${WEB_ORIGIN}/reset-password#${token}`)]
    },
    daysPass: async (days) => {
      await daysPass(world, days)
      await world.tick()
    },
    minutesPass: async (minutes) => {
      // What phones are asked to sign goes by the server's own clock, and all else by when it was written down.
      world.minutesLater(minutes)
      await minutesPass(world, minutes)
      await world.tick()
    },
    nightPasses: async () => {
      await clearsAll(world)
    },
    planted: {
      judges: (says) => {
        world.judge.says = says
      },
      breaks: (...jobs) => {
        for (const job of jobs) world.ai.broken.add(job)
      },
      mends: () => {
        world.ai.broken.clear()
        // Whoever runs the server was told of it, as they should be.
        world.problems.length = 0
      },
      hears: (...words) => world.helper.words.push(...words),
      stopsChecking: () => world.safety.broken.add('look').add('listen'),
      checksAgain: () => {
        world.safety.broken.clear()
      },
      allows: (paise) => {
        world.change({ dailyLimitPaise: paise, dailySharePaise: paise })
      },
      makesAdmins: (admins) => {
        world.change({ admins })
      },
    },
    keepsIn: async (file) => {
      await world.settle()
      const all = await world.db.dumpDataDir('none')
      await writeFile(file, new Uint8Array(await all.arrayBuffer()))
    },
    isWell: () => {
      tellsStatements(world)
      expect(world.problems, 'what went wrong without anybody being told').toEqual([])
    },
  }
}
