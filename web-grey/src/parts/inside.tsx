import type { Media, Memory, Post } from '@anvaya/shared'
import { useWords } from '../copy'
import { Link } from '../router'
import { Files } from './files'
import type { Sounds } from './files'

/** One thing in a memory. */
export function Inside({
  thing: { post, letter, media, turn },
  sounds,
}: {
  thing: Memory['things'][number]
  sounds: Sounds
}) {
  const copy = useWords()
  if (media) return <Files media={[media]} sounds={sounds} />
  if (turn) {
    return (
      <Link to={`/threads/${turn.threadId}`} className="card">
        {copy.thing.conversation}
      </Link>
    )
  }
  const said = post ?? letter
  return said && <Said thing={said} sounds={sounds} />
}

/** The words of a post or a letter, and what is with them. */
export function Said({ thing: { text, textFrom, media }, sounds }: { thing: SaidThing; sounds: Sounds }) {
  const copy = useWords()
  return (
    <>
      {text !== null && (
        <p className="quote written" data-step="thing.words">
          {text}
        </p>
      )}
      {textFrom && <p className="small soft">{copy.thing.textFrom[textFrom]}</p>}
      <Files media={media} sounds={sounds} />
    </>
  )
}
interface SaidThing {
  text: string | null
  textFrom?: Post['textFrom']
  media: Media[]
}
