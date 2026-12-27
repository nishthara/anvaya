import type * as GreyBall from '../../web-grey/src/parts/ball'
import type * as GreyFace from '../../web-grey/src/parts/face'
import type * as GreyIcons from '../../web-grey/src/parts/icons'
import type * as GreyPage from '../../web-grey/src/parts/page'
import type * as GreyPuppets from '../../web-grey/src/parts/puppets'
import type * as GreyChildView from '../../web-grey/src/screens/child-view'
import type * as GreyHome from '../../web-grey/src/screens/home'
import type * as Ball from './parts/ball'
import type * as Face from './parts/face'
import type * as Icons from './parts/icons'
import type * as Page from './parts/page'
import type * as Puppets from './parts/puppets'
import type * as ChildView from './screens/child-view'
import type * as Home from './screens/home'

type InsteadOf<Grey, Lamp extends Grey> = [Grey, Lamp]

/**
 * Files of the lamp that stand at the same place as one of grey's. The build takes them instead, for grey's pages too: see
 * vite.config.ts. Here the types make sure that each offers all that grey's does. A new one has to be written down here.
 */
export type Instead = [
  InsteadOf<typeof GreyBall, typeof Ball>,
  InsteadOf<typeof GreyFace, typeof Face>,
  InsteadOf<typeof GreyIcons, typeof Icons>,
  InsteadOf<typeof GreyPage, typeof Page>,
  InsteadOf<typeof GreyPuppets, typeof Puppets>,
  InsteadOf<typeof GreyChildView, typeof ChildView>,
  InsteadOf<typeof GreyHome, typeof Home>,
]
