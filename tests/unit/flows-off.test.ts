import { expect, it, vi } from 'vitest'
import { offWhile } from '../../web/src/flows/off'

const tap = () => ({ preventDefault: vi.fn(), stopPropagation: vi.fn() })

it('while a list rests, its buttons keep the place of a keyboard, and no tap or Enter does anything', () => {
  const { disabled, onClickCapture, ...other } = offWhile({ isWorking: false, isResting: true })
  expect(disabled).toBe(false)
  expect(other['aria-disabled']).toBe(true)
  // Before the button hears of it. Enter in a field comes as a tap on the button too.
  const event = tap()
  onClickCapture?.(event)
  expect(event.preventDefault).toHaveBeenCalledOnce()
  expect(event.stopPropagation).toHaveBeenCalledOnce()
})

it('is off altogether while something is being sent, and otherwise nothing is held back', () => {
  expect(offWhile({ isWorking: true, isResting: false })).toEqual({ disabled: true })
  expect(offWhile({ isWorking: false, isResting: false })).toEqual({ disabled: false })
})
