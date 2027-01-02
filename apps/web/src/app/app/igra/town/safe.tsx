"use client";

import { Component, type ReactNode } from "react";

/** One screen that breaks does not take the whole game with it: it is closed, and what lies under it stays. */
export class Safe extends Component<{ onFail: () => void; children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError = () => ({ bad: true });
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.bad ? null : this.props.children; }
}
