import { useEffect, useState } from "react";

interface State {
  status: "loading" | "ok" | "no-bridge";
  name?: string;
  version?: string;
}

export default function App(): React.ReactElement {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    if (!window.api) {
      setState({ status: "no-bridge" });
      return;
    }
    void window.api
      .ping()
      .then((info) => setState({ status: "ok", name: info.name, version: info.version }));
  }, []);

  return (
    <main className="shell">
      <header className="header">
        <h1>WFCompletionist</h1>
        <span className="tagline">100% completion tracker — Warframes &amp; weapons</span>
      </header>
      <section className="placeholder">
        <p>
          M0 scaffold. IPC bridge: {state.status === "loading" && "connecting…"}
          {state.status === "ok" && `ok (${state.name} v${state.version})`}
          {state.status === "no-bridge" && "not available (browser preview)"}
        </p>
        <p className="muted">
          M1 will bring the WFHelper skin: sidebar, titlebar, status bar and Orokin theme tokens.
        </p>
      </section>
    </main>
  );
}
