// About dialog (P1 featuresToAdd): version, license, attributions. Opened
// from the ⓘ icon beside the settings cog — deliberately NOT a Settings
// card, so Settings stays about settings (user request post-v0.3.0). The
// license texts are the actual repo/font files inlined via ?raw: single
// source of truth = the files themselves, so they cannot drift.

import Modal from "./Modal";

import MIT_LICENSE from "../../LICENSE?raw";
import OFL_BARLOW from "../assets/fonts/OFL-barlow.txt?raw";
import OFL_RAJDHANI from "../assets/fonts/OFL-rajdhani.txt?raw";

const WFHELPER_URL = "https://github.com/WFHelper/wfhelper";

interface Props {
  /** App version from the bridge ping; undefined until it resolves. */
  version?: string;
  onClose(): void;
}

export default function AboutDialog({ version, onClose }: Props): React.ReactElement {
  return (
    <Modal testId="about-dialog" onClose={onClose}>
      <div className="rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">About Cephalon Menrva</h2>
        <p className="mt-2 text-sm text-muted" data-testid="about-line">
          Cephalon Menrva{version === undefined ? "" : ` v${version}`} — an unofficial, fan-made
          completion tracker for Warframe, with UI and inspiration from{" "}
          <button
            type="button"
            data-testid="about-wfhelper-link"
            className="underline hover:text-primary"
            onClick={() => void window.api?.openExternal(WFHELPER_URL)}
          >
            WFHelper
          </button>
          .
        </p>
        <p className="mt-2 text-xs text-muted" data-testid="about-disclaimer">
          Warframe and all related content are trademarks of Digital Extremes Ltd. Cephalon Menrva
          is not affiliated with, endorsed by, or sponsored by Digital Extremes.
        </p>
        <details className="mt-3 text-xs text-muted">
          <summary data-testid="about-license-toggle" className="cursor-pointer hover:text-primary">
            Code license: MIT
          </summary>
          <pre
            data-testid="about-license-text"
            className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded bg-bg-base p-2"
          >
            {MIT_LICENSE}
          </pre>
        </details>
        <details className="mt-2 text-xs text-muted">
          <summary data-testid="about-fonts-toggle" className="cursor-pointer hover:text-primary">
            Fonts: Barlow &amp; Rajdhani (SIL Open Font License 1.1)
          </summary>
          <pre
            data-testid="about-fonts-text"
            className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded bg-bg-base p-2"
          >
            {`— Barlow —\n${OFL_BARLOW}\n\n— Rajdhani —\n${OFL_RAJDHANI}`}
          </pre>
        </details>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            data-testid="about-close"
            onClick={onClose}
            className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-muted hover:text-primary"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
