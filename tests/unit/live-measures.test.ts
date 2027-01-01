import { expect, it } from 'vitest'
import { connectionsInWords, isTooBusy, poolInWords, settingsInWords, whyInWords } from '../../scripts/live-measures.js'
import {
  askedInWords,
  asksInWords,
  costInWords,
  doingInWords,
  isIdle,
  memoryInWords,
} from '../../scripts/live-measures.js'

it('says the settings, and of a value that is none only that', () => {
  const rows = [
    { name: 'shared_buffers', value: '224MB' },
    { name: 'max_connections', value: '60' },
    { name: 'statement_timeout', value: 'Raman family' },
    { name: 'search_path', value: '20s' },
  ]
  expect(settingsInWords(rows)).toBe('shared_buffers 224MB, max_connections 60, statement_timeout ?')
})

it('counts connections by state and by what they wait for, and says how old the oldest transaction is', () => {
  const rows = [
    { state: 'active', waits: 'Lock', count: 2, oldest: 12 },
    { state: 'active', waits: null, count: 1, oldest: 3 },
    { state: 'idle', waits: 'Client', count: 4, oldest: null },
    { state: null, waits: null, count: 6, oldest: null },
  ]
  expect(connectionsInWords(rows)).toBe(
    'oldest transaction 12 s; active (Lock) 2, active 1, idle (Client) 4, not shown 6',
  )
  expect(connectionsInWords([])).toBe('no transaction; nobody else')
})

it('never repeats a word that it doesn’t know', () => {
  const rows = [{ state: 'Paati’s letter', waits: 'select text from letter', count: 'many', oldest: 'Meera' }]
  expect(connectionsInWords(rows)).toBe('no transaction; other (other) ?')
})

it('knows a database that has too little processor from one that is far away or waits for something', () => {
  const working = { state: 'active', waits: null, count: 3, oldest: 9 }
  const waiting = { state: 'active', waits: 'Lock', count: 3, oldest: 9 }
  const idle = { state: 'idle', waits: 'Client', count: 9, oldest: null }
  expect(isTooBusy(3384, [idle, working])).toBe(true)
  expect(isTooBusy(8, [idle, working])).toBe(false)
  expect(isTooBusy(3384, [idle, waiting])).toBe(false)
  expect(isTooBusy(3384, [])).toBe(false)
})

it('says how many connections the backend has, how many are free, and how many questions wait for one', () => {
  expect(poolInWords('{"total":5,"idle":0,"waiting":3}')).toBe('5 open, 0 idle, 3 waiting')
  expect(poolInWords('{"total":"Raman","idle":null}')).toBe('? open, ? idle, ? waiting')
  expect(poolInWords('null')).toBe('? open, ? idle, ? waiting')
  expect(poolInWords('{"total":5,"id')).toBe('? open, ? idle, ? waiting')
})

it('says of what went wrong only its code', () => {
  expect(whyInWords(Object.assign(new Error('password for raman'), { code: '28P01' }))).toBe('28P01')
  expect(whyInWords(Object.assign(new Error('x'), { code: 'see db.example.com' }))).toBe('unknown')
  expect(whyInWords(new Error('no answer at db.example.com'))).toBe('unknown')
  expect(whyInWords(undefined)).toBe('unknown')
})

const NAME = '0123456789'

it('says what Postgres is and how it plans', () => {
  const rows = [
    { name: 'server_version_num', value: '170004' },
    { name: 'jit', value: 'on' },
    { name: 'pg_stat_statements.track_planning', value: null },
  ]
  expect(settingsInWords(rows)).toBe('server_version_num 170004, jit on, pg_stat_statements.track_planning ?')
})

it('says what the backend is asking, by name only, and never beside its connections', () => {
  const asks = [
    { name: NAME, length: 11000, seconds: 12.34, open: 15 },
    { name: 'select', length: 'Meera', seconds: 1, open: null },
  ]
  const line = JSON.stringify({ total: 5, idle: 3, waiting: 0, asks })
  expect(asksInWords(line)).toBe('asking 0123456789 (11000) for 12.3 s, in a transaction of 15 s; ? (?) for 1 s')
  expect(poolInWords(line)).toBe('5 open, 3 idle, 0 waiting')
  expect(asksInWords('{"total":5,"asks":[]}')).toBeNull()
  expect(asksInWords('{"total":5,"id')).toBeNull()
})

it('says at the end what each statement of the backend took', () => {
  const asked = { name: NAME, length: 97, times: 485, seconds: 63.21, longest: 5.94, rows: 485 }
  expect(askedInWords(JSON.stringify({ asked }))).toBe(
    '0123456789 (97): 485 times, 63.2 s in all, longest 5.9 s, 485 rows',
  )
  expect(askedInWords('{"total":5}')).toBeNull()
  expect(askedInWords('{"asked":{"na')).toBeNull()
  expect(askedInWords('{"asked":{"name":"Raman"}}')).toBe('? (?): ? times, ? s in all, longest ? s, ? rows')
})

it('says which statements Postgres is working on, by the end of their number', () => {
  const rows = [
    { id: '-2428644502723010251', seconds: 12.1 },
    { id: null, seconds: 3 },
  ]
  expect(doingInWords(rows)).toBe('doing #7d6135 for 12.1 s, ? for 3 s')
  expect(doingInWords([{ id: 'Meera', seconds: 'x' }])).toBe('doing ? for ? s')
})

it('says what Postgres itself spent on a statement', () => {
  const cost = { id: '7', name: NAME, times: 485, planned: 2306.4, ran: 65, jit: 0, rows: 485, read: 12 }
  expect(costInWords(cost)).toBe(
    '#000007 0123456789: 485 times, planned 2.3 s, ran 0.1 s, JIT 0 s, 485 rows, 12 blocks read',
  )
})

it('names the programs of Postgres itself', () => {
  const rows = [
    { state: null, waits: 'IPC', count: 1, oldest: null, kind: 'archiver' },
    { state: null, waits: null, count: 1, oldest: null, kind: 'Meera' },
    { state: 'active', waits: null, count: 1, oldest: 2, kind: 'parallel worker' },
    { state: 'active', waits: null, count: 2, oldest: 2, kind: 'client backend' },
  ]
  expect(connectionsInWords(rows)).toBe(
    'oldest transaction 2 s; archiver (IPC) 1, other 1, parallel worker: active 1, active 2',
  )
})

it('says how full the memory is', () => {
  const said = 'MemTotal: 460000 kB\nMemAvailable:   102400 kB\nSwapTotal: 1048576 kB\nSwapFree: 524288 kB\n'
  expect(memoryInWords(said)).toBe('memory 100 MB free of 449, swap 512 MB used of 1024')
  expect(memoryInWords('Meera')).toBe('memory ? MB free of ?, swap ? MB used of ?')
})

it('knows when nobody is asking anything', () => {
  const idle = { state: 'idle', waits: 'Client', count: 9, oldest: null }
  expect(isIdle([idle, { state: null, waits: 'Activity', count: 3, oldest: null }])).toBe(true)
  expect(isIdle([idle, { state: 'active', waits: null, count: 1, oldest: 0 }])).toBe(false)
  expect(isIdle([{ state: 'idle in transaction', waits: 'Client', count: 1, oldest: 0 }])).toBe(false)
  // Somebody else's, and we may not know what it does.
  expect(isIdle([idle, { state: null, waits: null, count: 1, oldest: null, kind: null }])).toBe(false)
})
