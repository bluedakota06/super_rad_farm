import React from 'react';

/* Shows the same "Something went wrong" banner as the original if a screen crashes. */
export default class ErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    const m = this.state.error && this.state.error.message ? this.state.error.message : String(this.state.error);
    return (
      <main className="wrap">
        <div className="banner" id="jserr"><span><b>Something went wrong loading the app.</b> Please screenshot this: {m}</span></div>
      </main>
    );
  }
}
