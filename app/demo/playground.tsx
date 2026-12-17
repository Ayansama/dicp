import { ArrowRight, ChevronRight, FileText, FlaskConical, Inbox, Sparkles } from "lucide-react";
import { example, scenarioIds, scenarios, type Scenario } from "@/lib/scenarios";
import type { Project } from "@/lib/project";
import { outcomes } from "./decisions";

export function Playground({ project, text, update, submit, scenario, review, busy, locked, configured, issue }: {
  project: Project;
  text: string;
  update: (text: string) => void;
  submit: () => void;
  scenario: (id: Scenario) => void;
  review: () => void;
  busy: boolean;
  locked: boolean;
  configured: boolean;
  issue: string;
}) {
  const pending = project.proposal?.status === "pending";
  return <section className="lab">
    <div className="lab-heading">
      <h1><FlaskConical />Playground</h1>
      <a href="/demo">Guided demo<ArrowRight /></a>
    </div>
    <div className="lab-input">
      <div className="composer">
        <div className="composer-label">
          <label htmlFor="transcript"><FileText />Custom transcript</label>
          <button disabled={locked || pending} onClick={() => update(example)}>Use example</button>
        </div>
        <textarea id="transcript" maxLength={4000} value={text} disabled={busy || pending}
          onChange={event => update(event.target.value)} placeholder={example} />
        {issue && <div role="alert" className="lab-error">{issue}</div>}
        <div className="composer-actions">
          <p>{pending ? "Resolve the current proposal to submit another." : configured ?
            "Gemini receives your text and task details. Use sample data." :
            "Gemini needs a server key. Sample scenarios work offline."}</p>
          {pending ? <button className="primary" onClick={review}><Inbox />Review changes</button> :
            <button className="primary" disabled={locked || !text.trim()} onClick={submit}>
              <Sparkles />{busy ? "Extracting…" : issue ? "Retry" : "Extract changes"}
            </button>}
        </div>
      </div>
      <div className="samples">
        <h2>Sample scenarios <span>Scripted</span></h2>
        {scenarioIds.map(id => <button key={id} disabled={locked} onClick={() => scenario(id)}>
          <span>{scenarios[id].title}</span><span>{scenarios[id].detail}</span><ChevronRight />
        </button>)}
      </div>
    </div>
    <div className="lab-board">
      <span>Open a task to edit dates, working days or dependencies.</span>
      {project.proposal?.receipt && <button onClick={review}>View receipt<ChevronRight /></button>}
    </div>
  </section>;
}

export function TranscriptHistory({ project, review, back }: {
  project: Project; review: (id: string) => void; back: () => void;
}) {
  const items = [...(project.history ?? []), ...(project.proposal ? [project.proposal] : [])].reverse();
  return <section className="transcript-list">
    <h1>Playground transcripts</h1>
    {items.length ? <div className="meeting-list">
      {items.map(item => <div className="meeting-entry lab-entry" key={item.id}>
        <div><h2>{item.sample ? "Sample · " + item.sample : "Custom transcript · Gemini"}</h2><p>{item.transcript}</p></div>
        <button className="secondary" onClick={() => review(item.id)}>
          {item.receipt ? outcomes[item.receipt.outcome] + " · View receipt" : "Review changes"}<ChevronRight />
        </button>
      </div>)}
    </div> : <div className="empty">No transcripts yet<button onClick={back}>Open playground</button></div>}
  </section>;
}
