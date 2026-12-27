import { useOnlyMine } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { CameBack } from '../parts/came-back'
import { Older } from '../parts/older'
import { NotNow, Page } from '../parts/page'
import { TimelineCard } from '../parts/timeline'

/** What somebody shares with nobody. */
export function OnlyMineScreen() {
  const [{ words, langs }] = useLanguage()
  const [state, flow] = useOnlyMine()
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { me, timeline, more } = state.data
  const { onlyMine: copy } = words.time
  const { onlyMine: lang } = langs.time
  const show = () => void flow.more()
  return (
    <Page title={copy.open} heading={<span lang={lang.open}>{copy.open}</span>} back="/me/timeline" bar>
      <p className="soft" lang={lang.text}>
        {copy.text}
      </p>
      {timeline.length === 0 && more === 'none' && (
        <p className="soft" lang={lang.none} data-step="only-mine.none">
          {copy.none}
        </p>
      )}
      <ol className="col roomy">
        {timeline.map((item) => (
          <TimelineCard
            key={item.entry.id}
            {...{ item, me: me.id, circle: { members: [] } }}
            list="/me/only-mine"
            isPrivate
          />
        ))}
      </ol>
      <Older more={more} show={show} />
      <CameBack more={more} show={show} />
    </Page>
  )
}
