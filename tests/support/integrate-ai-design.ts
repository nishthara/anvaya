import { planOf } from './integrate-ai-plan'

export const [SIGN_UP, ASK, LISTEN, STUB, BUTTON, MAIN] = [
  'web/src/screens/home/SignUpScreen.tsx',
  'web/src/screens/ask/AskScreen.tsx',
  'web/src/screens/listen/ListenScreen.tsx',
  'web/src/screens/later/LaterScreen.tsx',
  'web/src/components/ui/Button.tsx',
  'web/src/main.tsx',
]
export const screen = (name: string) => `import { Button } from '../../components/ui/Button'
export const ${name} = () => <Button onClick={() => {}} />
`
export const FILES = {
  [ASK]: screen('AskScreen'),
  [LISTEN]: screen('ListenScreen'),
  [SIGN_UP]: screen('SignUpScreen'),
  [STUB]: 'export const LaterScreen = () => <h1>Later</h1>\n',
  [BUTTON]: 'export const Button = (props: object) => <button {...props} />\n',
  [MAIN]: "import { SignUpScreen } from './screens/home/SignUpScreen'\nexport const all = [SignUpScreen]\n",
}
const plain = (hook: string, step: string) =>
  `import { ${hook} } from '../../../web/src/flows'\nexport const Plain = () => <i data-step="${step}">{${hook}()}</i>\n`
/** The plain design, and the flows with their documents. */
export const MORE = {
  'docs/FRONTEND.md': `### Rules of thumb for a design

Keep it calm.

### Asking

| Step       | What          |
| ---------- | ------------- |
| \`ask.who\`  | Who is asked  |
| \`say.play\` | It plays      |
`,
  'web/src/flows/hooks.ts': `import { createAsk } from './ask'
import { createGathering } from './gathering'
export const useAsk = () => createAsk()
export const useGathering = () => createGathering()
`,
  'web/src/flows/ask.ts': "export const createAsk = () => call('askQuestion', {})\n",
  'web/src/flows/gathering.ts': "export const createGathering = () => call('seeThread', {})\n",
  'shared/src/contract/stories.ts':
    "  askQuestion: {\n    method: 'POST',\n  },\n  seeThread: {\n    method: 'GET',\n  },\n",
  'web-grey/src/screens/ask.tsx': plain('useAsk', 'ask.who'),
  'web-grey/src/screens/gathering.tsx': plain('useGathering', 'say.play'),
}
export const app = (more: { files?: Record<string, string>; flows?: object; changed?: string[] } = {}) =>
  planOf(
    { ...FILES, ...more.files },
    { name: 'app', more: { ...MORE, ...more.flows }, ...(more.changed ? { changed: more.changed } : {}) },
  )
export const names = (all: { name: string }[]) => all.map(({ name }) => name)
export const JOINING = 'What joins the screens'
