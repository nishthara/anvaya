import { LETTER_THERE } from '../../access/seeing-replies'
import { keptQuestion } from '../kept-question'

/** Asked by name in every question about replies. */
export const IS_LETTER_THERE = keptQuestion<{ there: true }>(LETTER_THERE.name, LETTER_THERE.takes, LETTER_THERE.sql)
