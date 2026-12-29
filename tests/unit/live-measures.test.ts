import { expect, it } from 'vitest'
import { connectionsInWords, isTooBusy, poolInWords, settingsInWords, whyInWords } from '../../scripts/live-measures.js'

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
