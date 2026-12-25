import { Component, type ReactNode } from 'react'

/**
 * What shows instead of a white page when something inside cannot be drawn: a bug, or a page whose code could not be
 * downloaded. React keeps a failed download, so the way out is to reload.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-6">
        <h1 className="text-xl font-bold text-stone-900">This page could not be shown</h1>
        <p className="mt-2 text-sm text-stone-600">
          Reloading usually fixes it. Anything already saved is safe.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 rounded-md bg-leaf-600 px-4 py-2 text-sm font-medium text-white hover:bg-leaf-700"
        >
          Reload the page
        </button>
      </div>
    )
  }
}
