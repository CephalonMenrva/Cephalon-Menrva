// Custom frameless titlebar (SPEC §3): drag region + window controls.

export default function TitleBar(): React.ReactElement {
  const api = window.api;
  return (
    <header
      data-testid="titlebar"
      className="flex h-[var(--titlebar-height)] shrink-0 items-center justify-between bg-bg-deep px-3 select-none"
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
    >
      <span className="font-display text-sm tracking-widest text-accent">
        WF<span className="text-primary">COMPLETIONIST</span>
      </span>
      <nav className="flex gap-1" style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}>
        <button
          aria-label="Minimize"
          className="rounded px-3 py-1 text-muted hover:bg-bg-raised hover:text-primary"
          onClick={() => api?.windowMinimize()}
        >
          ─
        </button>
        <button
          aria-label="Maximize"
          className="rounded px-3 py-1 text-muted hover:bg-bg-raised hover:text-primary"
          onClick={() => api?.windowMaximize()}
        >
          ▢
        </button>
        <button
          aria-label="Close"
          className="rounded px-3 py-1 text-muted hover:bg-danger hover:text-bg-deep"
          onClick={() => api?.windowClose()}
        >
          ✕
        </button>
      </nav>
    </header>
  );
}
