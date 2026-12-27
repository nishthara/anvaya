import { IfItBreaks } from '../../../web-grey/src/parts/if-it-breaks'
import { ChildViewScreen as GreyChildView } from '../../../web-grey/src/screens/child-view'
import { Lit } from '../parts/lit'
import { OnStage } from '../puppets/puppet'

/** Grey's page, and above the shelf a child in the moon. If that can't be drawn, everything else is still there. */
export function ChildViewScreen() {
  return (
    <div className="in-small-hands">
      <IfItBreaks instead={null}>
        <Lit>
          <OnStage figure="child" x={176} y={303} size={1.2} />
        </Lit>
      </IfItBreaks>
      <GreyChildView />
    </div>
  )
}
