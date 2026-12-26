import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary:', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-dvh items-center justify-center bg-dasar p-4">
        <div className="panel w-full max-w-md p-6">
          <h1 className="font-judul text-2xl font-medium">Halaman ini berhenti bekerja</h1>
          <p className="mt-2 text-redup">Data yang sudah tersimpan aman. Muat ulang halaman untuk melanjutkan.</p>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer">Rincian untuk admin</summary>
            <pre className="mt-2 overflow-x-auto bg-cekung p-3 font-mono text-xs whitespace-pre-wrap">{String(this.state.error)}</pre>
          </details>
          <div className="mt-5 flex gap-2">
            <button type="button" className="tombol tombol-utama" onClick={() => window.location.reload()}>Muat ulang</button>
            <button type="button" className="tombol tombol-biasa" onClick={() => this.setState({ error: null })}>Coba lagi</button>
          </div>
        </div>
      </div>
    )
  }
}
