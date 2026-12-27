import { useLanguage } from '../copy'

/** Right above the bar, where it takes no place in the page. A screen reader says it once whoever listens has a pause. */
export function HasCome({ isTrue, show }: { isTrue: boolean; show: () => void }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <p className="has-come" role="status">
      {isTrue && (
        <button lang={langs.home.hasCome} onClick={show} data-step="home.show-new">
          {copy.home.hasCome} <b>{copy.home.showIt}</b>
        </button>
      )}
    </p>
  )
}
