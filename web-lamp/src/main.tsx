import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '../../web-grey/src/app'
import { IfItBreaks } from '../../web-grey/src/parts/if-it-breaks'
import { BrokenScreen } from './screens/broken'
import '../../web-grey/src/look/theme.css'
import '../../web-grey/src/look/kit.css'
import '../../web-grey/src/look/places.css'
import '../../web-grey/src/look/cards.css'
import '../../web-grey/src/look/children.css'
import '../../web-grey/src/look/show.css'
import '../../web-grey/src/look/words.css'
import '../../web-grey/src/look/voice.css'
import '../../web-grey/src/look/lent.css'
import '../../web-grey/src/look/languages.css'
import './look/tokens.css'
import './look/kit.css'
import './look/night.css'
import './look/home.css'
import './look/pages-6-8.css'
import './look/everything-new.css'
import './look/just-me.css'
import './look/show.css'

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

/** So that no button moves away from under a finger when they come. A slow phone gets the page without them. */
const letters = Promise.all(
  ['1em "Anvaya Capitals"', '600 1em Oswald', '1em Anek'].map((one) => document.fonts.load(one)),
)
const patience = new Promise((resolve) => setTimeout(resolve, 1500))

const show = () => {
  createRoot(root).render(
    <StrictMode>
      <IfItBreaks instead={<BrokenScreen />}>
        <App />
      </IfItBreaks>
    </StrictMode>,
  )
}
Promise.race([letters, patience]).then(show, show)
