const NO_SECOND_TAP_MS = 500

/**
 * After an answer, the next one in a list may slide up under the finger, and a second quick tap was meant for the one
 * before. So wherever something is still listed, no button works for this long.
 */
export async function noSecondTap(isAnythingLeft: boolean): Promise<void> {
  if (isAnythingLeft) await new Promise((over) => setTimeout(over, NO_SECOND_TAP_MS))
}
