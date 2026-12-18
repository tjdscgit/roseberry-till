import type { Sale } from "./types";
import type { TerminalStatus } from "./payments";
import { TILLS, usedElsewhereToday } from "./till";
import { Close } from "./Icons";

interface Props {
  till: number | null;
  sales: Sale[];
  terminal: TerminalStatus;
  terminalText: string;
  busy: boolean;
  unsettled: number; // this till's card payments still being checked
  online: boolean;
  onPick: (till: number) => void;
  onChangeTerminal: () => void;
  onClose: () => void;
}

const TERMINAL_TEXT: Record<TerminalStatus, string> = {
  checking: "Checking the terminal…",
  ready: "A terminal is paired and ready.",
  setup: "No terminal is paired yet.",
  error: "Can't reach the terminal",
};

// Which till this iPad is, and the terminal it is paired with.
export function TillDialog({ till, sales, terminal, terminalText, busy, unsettled, online, onPick, onChangeTerminal, onClose }: Props) {
  const pick = (n: number) => {
    if (n === till) return;
    if (usedElsewhereToday(sales, n) && !confirm(`Another iPad has already made sales as Till ${n} today. Use Till ${n} on this one as well?`)) return;
    onPick(n);
  };
  return (
    <div className="backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="dialog till-dialog" role="dialog" aria-modal="true" aria-label="This till">
        <div className="head">
          <h2>Which till is this?</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <Close size={24} />
          </button>
        </div>
        <p className="sub">Each iPad needs its own number. It goes on the front of every sale number, like 2-15.</p>
        <div className="choices" role="radiogroup" aria-label="Till number">
          {TILLS.map((n) => (
            <button key={n} role="radio" aria-checked={n === till} className={`choice${n === till ? " on" : ""}`} onClick={() => pick(n)}>
              <b>Till {n}</b>
              {usedElsewhereToday(sales, n) && <span>In use today on another iPad</span>}
            </button>
          ))}
        </div>
        <h3>Terminal</h3>
        <p className="sub">{terminal === "error" && terminalText ? `${TERMINAL_TEXT.error}: ${terminalText}` : TERMINAL_TEXT[terminal]}</p>
        {unsettled > 0 ? (
          <p className="sub">
            {unsettled} card payment{unsettled === 1 ? " is" : "s are"} still being checked with the current terminal. You can change it once that's finished.
          </p>
        ) : (
          <button className="btn-plain small" disabled={busy || !online || terminal === "checking"} onClick={onChangeTerminal}>
            {terminal === "setup" ? "Pair terminal" : "Change terminal"}
          </button>
        )}
        {till && (
          <button className="btn-go small" onClick={onClose}>
            Done
          </button>
        )}
      </section>
    </div>
  );
}
