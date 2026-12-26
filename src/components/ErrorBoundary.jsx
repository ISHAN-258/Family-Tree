import { Component } from "react";

/** If one screen breaks, people see a way back instead of a white page. */
export default class ErrorBoundary extends Component {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(error, info) { console.error("Screen broke:", error, info?.componentStack); }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main role="alert" style={{ minHeight: "100dvh", display: "grid", placeContent: "center", justifyItems: "center", gap: 14, padding: 24, textAlign: "center", color: "var(--paper)" }}>
        <h1 style={{ fontSize: "1.6rem" }}>Kuch gadbad ho gayi</h1>
        <p style={{ maxWidth: "38ch" }}>Is screen mein dikkat aa gayi. Aapka parivar ka data surakshit hai.</p>
        <button className="btn" onClick={() => window.location.reload()}>Dobara kholein</button>
      </main>
    );
  }
}
