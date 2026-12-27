export interface Off {
  /** Something is being sent. */
  isWorking: boolean
  /** A line may just have moved under a finger. */
  isResting: boolean
}

const stops = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
  event.preventDefault()
  event.stopPropagation()
}

/**
 * For a button that sends something. While a list rests, it takes no tap and no Enter, but keeps the place of whoever
 * goes through the page with a keyboard: at `disabled` a browser loses it for good.
 */
export const offWhile = ({ isWorking, isResting }: Off) => ({
  disabled: isWorking,
  ...(isResting && { 'aria-disabled': true, onClickCapture: stops }),
})
