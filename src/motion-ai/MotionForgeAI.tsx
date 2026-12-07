import { Component, useEffect, type ErrorInfo, type ReactNode } from "react";
import { AIWorkspace } from "../ai/AIWorkspace";

class WorkspaceErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("MotionForge workspace crashed", error, info);
  }

  private reload = () => {
    localStorage.removeItem("motionforge-ai-workspace-v1");
    localStorage.removeItem("motionforge-ai-workspace-active-v1");
    window.location.reload();
  };

  render() {
    if (this.state.failed) return <main className="ai-crash-screen"><img src="/logos/motionforge-mark.png" alt="" /><small>WORKSPACE INTERRUPTED</small><h1>MotionForge could not display this chat.</h1><p>Your workspace data may be incomplete. Reload a clean workspace and try the prompt again in a few minutes.</p><button onClick={this.reload}>Reload workspace</button></main>;
    return this.props.children;
  }
}

export function MotionForgeAI(props: { isLoggedIn: boolean; onRequireAuth: () => void; historyMode?: boolean; accountId: string }) {
  useEffect(() => { if (!props.isLoggedIn) props.onRequireAuth(); }, [props.isLoggedIn]);
  return <WorkspaceErrorBoundary><AIWorkspace {...props} /></WorkspaceErrorBoundary>;
}
