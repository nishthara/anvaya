import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, vi } from 'vitest'
import { endsWholly } from '../../../scripts/integrate/afterwards.js'
import { temporaryFolders } from '../../support/temporary'

interface Answer {
  id?: number
  /** Of what Chrome tells without being asked. */
  method?: string
  result?: Record<string, unknown>
  params?: Record<string, unknown>
  error?: { message: string }
}
export type Ask = (method: string, params?: object) => Promise<Record<string, unknown>>

type Hears = (method: string, heard: (params: Record<string, unknown>) => void) => void

export interface Tab {
  open: (url: string) => Promise<void>
  /** Runs this in the page as if somebody had just pressed something, and gives back what it comes to. */
  run: (code: string) => Promise<unknown>
  /** A phone inside this browser that keeps passkeys. `checks` is whether it knows who is holding it. */
  addPhone: (options?: { checks: boolean }) => Promise<{ kept: () => Promise<number> }>
  removePhones: () => Promise<void>
  /** Anything else that Chrome can be asked for, by the name in its DevTools protocol. */
  ask: Ask
  /** The same for what it tells without being asked. */
  hears: Hears
}

/** Starts the Chrome of this machine without a window, and closes it after the tests. */
export function startsChrome(): (...flags: string[]) => Promise<Tab> {
  const newFolder = temporaryFolders()
  const closing: (() => Promise<void>)[] = []
  afterAll(() => Promise.all(closing.map((close) => close())))

  return async (...flags) => {
    const folder = await newFolder()
    const chrome = spawn(
      process.env.CHROME ?? 'google-chrome',
      [
        '--headless=new',
        '--remote-debugging-port=0',
        `--user-data-dir=${folder}`,
        '--no-first-run',
        '--disable-background-networking',
        '--disable-component-update',
        ...flags,
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    )
    closing.push(endsWholly(chrome))
    const port = await vi.waitFor(
      async () => (await readFile(join(folder, 'DevToolsActivePort'), 'utf8')).split('\n')[0],
      {
        timeout: 30_000,
        interval: 100,
      },
    )
    const pages = (await (await fetch(`http://127.0.0.1:${String(port)}/json/list`)).json()) as {
      type: string
      webSocketDebuggerUrl: string
    }[]
    const page = pages.find(({ type }) => type === 'page')
    if (!page) throw new Error('Chrome opened no page')
    return tabFor(await connect(page.webSocketDebuggerUrl))
  }
}

/** Much longer than a busy page needs. */
const SILENT_S = 10

async function connect(url: string): Promise<Pick<Tab, 'ask' | 'hears'>> {
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = () => {
      reject(new Error('Chrome does not answer'))
    }
  })
  const waiting = new Map<number, (answer: Answer) => void>()
  const hearing: [string, Parameters<Hears>[1]][] = []
  let gone: Answer | null = null
  /** Without this, a test would wait to its end for a page that is no more, and then say something misleading. */
  const died = (message: string) => {
    gone ??= { error: { message } }
    for (const answer of waiting.values()) answer(gone)
  }
  let last = 0
  // Chrome doesn't always report a crash. So while somebody waits, the page is asked something trivial each second.
  let asked = 0
  let silent = 0
  let watching: NodeJS.Timeout | undefined
  const watch = () => {
    if (waiting.size === 0 || gone) {
      clearInterval(watching)
      watching = undefined
      silent = 0
      return
    }
    if (silent === 0) {
      asked = last += 1
      socket.send(JSON.stringify({ id: asked, method: 'Runtime.evaluate', params: { expression: '0' } }))
    }
    // Counted in turns, or a test that was busy itself would take the page for silent.
    if ((silent += 1) > SILENT_S) died('The page crashed, or doesn’t answer.')
  }
  socket.onmessage = ({ data }) => {
    const answer = JSON.parse(String(data)) as Answer
    if (answer.id === asked) silent = 0
    if (answer.id !== undefined) waiting.get(answer.id)?.(answer)
    for (const [method, heard] of hearing) if (method === answer.method) heard(answer.params ?? {})
    if (answer.method === 'Inspector.targetCrashed') died('The page crashed. Perhaps this machine ran out of memory.')
  }
  socket.onclose = () => {
    died('Chrome has ended. Perhaps this machine ran out of memory.')
  }
  const ask: Ask = async (method, params = {}) => {
    const id = (last += 1)
    const { result = {}, error } = await new Promise<Answer>((resolve) => {
      if (gone) {
        resolve(gone)
        return
      }
      waiting.set(id, resolve)
      socket.send(JSON.stringify({ id, method, params }))
      watching ??= setInterval(watch, 1000).unref()
    })
    waiting.delete(id)
    if (error) throw new Error(`${method}: ${error.message}`)
    return result
  }
  return { ask, hears: (...wanted) => void hearing.push(wanted) }
}

async function tabFor({ ask, hears }: Pick<Tab, 'ask' | 'hears'>): Promise<Tab> {
  await ask('WebAuthn.enable')
  await ask('Inspector.enable')
  const phones: string[] = []
  const run: Tab['run'] = async (expression) => {
    const { result, exceptionDetails } = (await ask('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    })) as { result: { value?: unknown }; exceptionDetails?: { exception?: { description?: string } } }
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? 'The page threw something')
    return result.value
  }
  return {
    ask,
    hears,
    run,
    async open(url) {
      await ask('Page.navigate', { url })
      await vi.waitFor(
        async () => {
          if ((await run('location.href + document.readyState')) !== `${url}complete`) throw new Error('Not there yet')
        },
        { timeout: 15_000, interval: 50 },
      )
    },
    async addPhone({ checks } = { checks: true }) {
      const { authenticatorId } = (await ask('WebAuthn.addVirtualAuthenticator', {
        options: {
          protocol: 'ctap2',
          transport: 'internal',
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: checks,
          automaticPresenceSimulation: true,
        },
      })) as { authenticatorId: string }
      phones.push(authenticatorId)
      const kept = async () =>
        ((await ask('WebAuthn.getCredentials', { authenticatorId })) as { credentials: unknown[] }).credentials.length
      return { kept }
    },
    async removePhones() {
      for (const authenticatorId of phones.splice(0)) {
        await ask('WebAuthn.removeVirtualAuthenticator', { authenticatorId })
      }
    },
  }
}
