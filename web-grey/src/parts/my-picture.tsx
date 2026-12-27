import type { ProfileState, useMyPicture } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Face } from './face'
import { Take } from './picker'

interface MyPictureProps {
  state: Extract<ProfileState, { show: 'profile' }>
  picture: ReturnType<typeof useMyPicture>
}

/** Choosing the picture beside one's own name, and taking it away again. Nobody has to have one. */
export function MyPicture({ state: { me, doing }, picture: [now, flow] }: MyPictureProps) {
  const [{ words: copy, langs }] = useLanguage()
  const isWorking = now.is === 'working'
  const isBusy = isWorking || doing === 'working'
  const { title, note, change, takeAway, working, kept, takenAway, trouble } = copy.myPicture
  const said = { nothing: null, working, kept, taken_away: takenAway, refused: null }[now.is]
  const take = ([file]: File[]) => {
    if (file) void flow.choose(file)
  }
  return (
    <section className="col" aria-labelledby="my-picture" data-step="picture">
      <h2 id="my-picture" lang={langs.myPicture.title}>
        {title}
      </h2>
      <div className="row">
        <Face who={{ id: me.id, callName: null }} name={me.name} picture={me.pictureId} size="large" />
        <p className="grow small soft" lang={langs.myPicture.note}>
          {note}
        </p>
      </div>
      <div className="chips">
        <Take name={copy.post.take.picture} accept="image/*" camera="front" take={take} disabled={isBusy} />
        <Take
          name={me.pictureId ? change : copy.post.choose}
          accept="image/*"
          isOne
          take={take}
          disabled={isBusy}
          step="picture.choose"
        />
      </div>
      <p role="alert">{now.is === 'refused' && trouble[now.why]}</p>
      <p role="status" data-step={said === null ? undefined : `picture.${now.is.replace('_', '-')}`}>
        {said}
      </p>
      {me.pictureId && (
        <button className="plain" disabled={isBusy} onClick={() => void flow.takeAway()} data-step="picture.take-away">
          {takeAway}
        </button>
      )}
    </section>
  )
}
