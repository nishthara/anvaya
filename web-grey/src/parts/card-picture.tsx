import type { Entry, MediaId } from '@anvaya/shared'
import { useCallback, useRef, useState } from 'react'
import { pictureOnCard, savesData, useFile } from '../../../web/src/flows'

/** The words on the card say already that there is a picture, so a screen reader hears nothing more here. */
export function CardPicture({ entry }: { entry: Entry }) {
  const [around, isSeen] = useSeenOnce()
  const picture = savesData() ? null : pictureOnCard(entry)
  if (!picture) return null
  return (
    <span className="card-picture" aria-hidden ref={around}>
      {isSeen && <Loaded key={picture.id} id={picture.id} />}
      {picture.others > 0 && <b className="more small">+{picture.others}</b>}
    </span>
  )
}

/** Its place is there before it, and stays as it is when it can't come. */
function Loaded({ id }: { id: MediaId }) {
  const [state, flow] = useFile(id)
  if (state.is !== 'ready') return null
  return <img src={state.url} alt="" decoding="async" onError={() => void flow.broken()} data-step="circle.picture" />
}

/** Whether it has been in sight. Nothing is asked for before that. The ref also hears when its place comes only later. */
function useSeenOnce() {
  const [isSeen, setIsSeen] = useState(false)
  const watching = useRef<IntersectionObserver | null>(null)
  const around = useCallback((place: HTMLSpanElement | null) => {
    watching.current?.disconnect()
    if (!place) return
    watching.current = new IntersectionObserver((all) => {
      if (!all.some(({ isIntersecting }) => isIntersecting)) return
      setIsSeen(true)
      watching.current?.disconnect()
    })
    watching.current.observe(place)
  }, [])
  return [around, isSeen] as const
}
