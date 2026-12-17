import { useState } from "react";
import { Check, ChevronDown, Copy, RotateCcw } from "lucide-react";
import { Dialog } from "./ui";

export function StepButton({ step, open }: { step: number; open: () => void }) {
  return <button className="step-button" onClick={open} aria-haspopup="dialog" title="Guided demo steps">
    Step {step} of 6 <ChevronDown />
  </button>;
}

type Props = {
  step: number;
  played: number;
  simulated: boolean;
  resolved: boolean;
  locked: boolean;
  close: () => void;
  replay: () => void;
  go: (step: number) => void;
};

export function DemoGuide({ step, played, simulated, resolved, locked, close, replay, go }: Props) {
  const [copy, setCopy] = useState("");
  const steps = [
    { label: "Inspect the project board", enabled: true },
    { label: "Checkout Handover · Nov 9", enabled: true },
    { label: "Black Friday timeline · Nov 16", enabled: played > 0 },
    { label: simulated ? "View Alex’s edit on the board" : "Simulate teammate update", enabled: simulated || (played === 2 && !resolved) },
    { label: resolved ? "Inspect meeting history" : "Compare the deadlines", enabled: simulated || resolved },
    { label: "View the receipt", enabled: resolved },
  ];
  async function copyLink() {
    const url = new URL("/demo/review", window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopy("Link copied");
    } catch {
      setCopy(url);
    }
  }
  return <Dialog title="Guided demo" close={close}>
    <p>Independent concept for Sumnote. Your progress is saved in this browser.</p>
    <ol className="guide-steps">
      {steps.map(({ label, enabled }, index) =>
        <li key={index}><button aria-current={step === index + 1 ? "step" : undefined}
          disabled={!enabled || locked} onClick={() => go(index + 1)}>
          <span>{index + 1}</span>{label}
          {index > 0 && index <= played && <RotateCcw aria-label="Replay meeting" />}
        </button></li>)}
    </ol>
    <p>Share the review link to let someone compare deadlines on their own board.</p>
    {copy.startsWith("http") && <p className="copy-fallback" role="status">{copy}</p>}
    <footer>
      <a href="/">Home</a>
      <button disabled={locked} onClick={replay}>Replay demo</button>
      <button className="primary" onClick={copyLink} aria-live="polite">
        {copy === "Link copied" ? <><Check />Link copied</> : <><Copy />Copy review link</>}
      </button>
    </footer>
  </Dialog>;
}
