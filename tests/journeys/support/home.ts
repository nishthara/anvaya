import { fromIn, madeUpAddress } from '../../../api/src/integrations/supabase/made-up-address'

/** The internet connection of one journey. Setting up has found out which kind it can have. */
export const newHome = () => madeUpAddress(fromIn(process.env.JOURNEYS_FROM))
