import { vi } from 'vitest'
import { readsInHerLanguage } from './support/in-her-language'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

readsInHerLanguage('lamp')
