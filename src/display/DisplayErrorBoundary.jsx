import { Component } from 'react'

export default class DisplayErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
    this.timer = null
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error) {
    console.error('Display error:', error)
    this.timer = window.setTimeout(() => window.location.reload(), 6000)
  }

  componentWillUnmount() {
    window.clearTimeout(this.timer)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="display-error">
          <strong>Display mengalami gangguan</strong>
          <span>Halaman akan dimuat ulang otomatis dalam beberapa detik.</span>
          <button type="button" onClick={() => window.location.reload()}>
            Muat Ulang Sekarang
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
