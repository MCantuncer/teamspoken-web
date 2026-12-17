import { Component, type ReactNode } from 'react'

/**
 * Shows nothing in place of a part that broke, so the rest of the screen carries on: the pen's
 * layer on a shared screen must never take the call down with it.
 */
export class QuietBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  componentDidCatch(error: unknown) {
    console.error(error)
  }

  render() {
    return this.state.broken ? null : this.props.children
  }
}
