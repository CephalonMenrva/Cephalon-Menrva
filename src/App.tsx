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
    void window.api.ping().then((info) =>
      setState({ status: "ok", name: info.name, version: info.version }),
    );
  }, []);

  return (
    <main className="p-8">
      <h1 className="font-display text-3xl text-primary">WFCompletionist</h1>
      <p className="text-muted">
        100% completion tracker — Warframes &amp; weapons
      </p>
      <section className="mt-8 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-5">
        <p className="text-primary">
          M1 skin. IPC bridge:{" "}
          {state.status === "loading" && "connecting…"}
          {state.status === "ok" && `ok (${state.name} v${state.version})`}
          {state.status === "no-bridge" && "not available (browser preview)"}
        </p>
        <p className="mt-2 text-muted">
          Token check: stage badges render in{" "}
          <span className="text-stage-missing">missing-red</span>,{" "}
          <span className="text-stage-owned">owned-gold</span>,{" "}
          <span className="text-stage-mastered">mastered-green</span>.
        </p>
      </section>
    </main>
  );
}
