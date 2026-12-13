import { Component, type ReactNode } from 'react'
import { CircleAlert, RefreshCw } from 'lucide-react'

export default class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="page-recovery" role="alert">
        <span className="page-recovery-icon">
          <CircleAlert size={30} />
        </span>
        <h1>This page couldn’t load</h1>
        <p>Reload the page to reconnect, or return to your workspace.</p>
        <div>
          <button className="button button-primary" onClick={() => window.location.reload()}>
            <RefreshCw size={17} /> Reload page
          </button>
          <a className="button button-outline" href="/">
            Return to workspace
          </a>
        </div>
      </section>
    )
  }
}
