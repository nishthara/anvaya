import { vi } from 'vitest'
import { sharesAllAtOnce } from './support/in-your-message'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

sharesAllAtOnce('lamp')
