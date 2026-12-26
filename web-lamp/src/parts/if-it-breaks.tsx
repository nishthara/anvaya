import { Component } from 'react'
import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** What stands there then. */
  instead: ReactNode
}

/** A mistake of ours in one page would leave the whole screen empty. This shows something else in its place. */
export class IfItBreaks extends Component<Props, { isBroken: boolean }> {
  override state = { isBroken: false }

  static getDerivedStateFromError() {
    return { isBroken: true }
  }

  override render() {
    return this.state.isBroken ? this.props.instead : this.props.children
  }
}
