import { useRef, useSyncExternalStore, type ReactNode } from "react";
import {
  ArrowRight, Calendar, Check, ChevronLeft, ChevronRight, Clock3,
  ExternalLink, Flag, History, Inbox, Play, UserRound, Video,
} from "lucide-react";
import { meetingDate, meetingIds, meetings, type MeetingId, type Proposal, type Source } from "@/lib/meetings";
import { shortDate, type Project, type Task } from "@/lib/project";
import { Avatar, Dialog, StateIcon } from "./ui";
import { compare, preview, selected, type Choices } from "@/lib/review";
import { ForecastSummary, Timeline } from "./timeline";
import { Options, outcomes, ReceiptView, summary } from "./decisions";
import { MeetingAction } from "./transcripts";

interface Props {
  guide: ReactNode;
  replay: () => void;
  skip?: () => void;
  project: Project;
  playground?: boolean;
  backToInput: () => void;
  version?: number;
  select: (index?: number) => void;
  showSource: (source: Source) => void;
  play: (meeting: MeetingId) => void;
  inspect: (task: Task) => void;
  draft: Choices;
  choose: (choices: Choices) => void;
  locked: boolean;
  warning: ReactNode;
  simulate?: () => void;
  decide: (decision: "confirm" | "reject", choices: Choices) => void;
}

const desktop = () => window.matchMedia("(min-width: 900px)");
function subscribe(resize: () => void) {
  const query = desktop();
  query.addEventListener("change", resize);
  return () => query.removeEventListener("change", resize);
}

export function Review(props: Props) {
  const { project, version, select, play } = props;
  const { proposal } = project;
  const row = useRef<HTMLButtonElement>(null);
  const wide = useSyncExternalStore(subscribe, () => desktop().matches, () => false);

  if (!proposal) return <section className="empty">
    <Inbox />
    <h2>No pending changes</h2>
    {props.playground ? <button onClick={props.backToInput}>Open playground</button> :
      <MeetingAction next="handover" play={play} review={() => select(0)} />}
  </section>;

  const { versions, base, receipt } = proposal;
  const task = receipt?.after ?? project.tasks.find(item => item.id === proposal.taskId)!;
  const conflicts = compare(proposal, task).filter(row => row.state === "conflict").length;
  const latest = versions.at(-1)!;
  const owner = project.members.find(member => member.id === (receipt?.after.assignee ?? latest.changes.assignee?.value ?? task.assignee))!;
  const due = receipt?.after.due ?? latest.changes.due?.value ?? task.due;
  const next = proposal.transcript ? undefined : meetingIds[versions.length];
  const open = version !== undefined;
  const split = wide && !next && version === versions.length - 1;
  const queue = (impact?: ReactNode) => <>
    <div className="queue-top">
      <h1><Clock3 />{receipt ? "No pending changes" : "1 pending proposal"}</h1>
      {!open && props.guide}
      {next && <button className="secondary" onClick={() => play(next)}><Play />Play second meeting</button>}
    </div>
    <div className="queue">
      <div className="group-title">
        <Video /><h2>{latest.meeting === "transcript" ? proposal.sample ?? "Custom transcript" : meetings[latest.meeting].title}</h2>
        <time>{latest.meeting === "transcript" ? proposal.sample ? "Sample scenario" : "Gemini" : meetingDate(latest.meeting)}</time>
      </div>
      <button ref={row} className="proposal-row" aria-expanded={open} onClick={() => select(split ? undefined : versions.length - 1)}>
        <StateIcon status={task.status} />
        <span>
          <strong>{base.title}</strong>
          <span className="proposal-summary">{owner.name}{due && " · Due " + shortDate(due)}
            {receipt ? " · " + outcomes[receipt.outcome] : latest.changes.priority && " · " + latest.changes.priority.value + " priority"}
          </span>
        </span>
        <span className="version-count">{receipt ? "View receipt" : <>
          {conflicts > 0 && <strong>{conflicts} {conflicts === 1 ? "conflict" : "conflicts"}</strong>}
          {versions.length} {versions.length === 1 ? "update" : "updates"}
        </>}</span>
        <Avatar member={owner} /><ChevronRight />
      </button>
    </div>
    {impact}
    {versions.length > 1 && <div className="history">
      <h3 className="caption"><History />Meeting history</h3>
      {versions.map(({ meeting, changes }, i) => meeting !== "transcript" && <button key={meeting} onClick={() => select(i)}>
        <Video /><span>{meetings[meeting].title}</span>
        <time>{meetingDate(meeting)}</time>
        <span>Due {shortDate(changes.due!.value)}</span>
        <ChevronRight />
      </button>)}
    </div>}
    {proposal.edits?.map((edit, i) => <div className="board-edit" key={i}>
      <Avatar member={project.members.find(member => member.name === edit.actor) ?? { id: "you", name: "Demo reviewer", color: "blue" }} />
      <div><strong>{edit.actor}</strong> changed the due date from {shortDate(edit.from)} to {shortDate(edit.to)}.
        {edit.note && <q>{edit.note}</q>}</div>
      <time>{shortDate(edit.date)}</time>
    </div>)}
  </>;
  return <section className={"review-pane" + (open ? " reviewing" : "")}>
    {!split && queue()}
    {open && <ProposalDrawer {...props} proposal={proposal} index={version} companion={split ? queue : undefined}
      close={() => {
        if (props.locked && !props.warning) return;
        select(undefined);
        requestAnimationFrame(() => row.current?.focus());
      }} />}
  </section>;
}

function Field({ icon, label, before, children }: {
  icon: ReactNode;
  label: string;
  before: string;
  children: ReactNode;
}) {
  return <div className="proposal-field">
    <span>{icon}{label}</span>
    <div><del>{before}</del><ArrowRight /><span className="proposed">{children}</span></div>
  </div>;
}

function ProposalDrawer({ project, proposal, index, select, showSource, play, inspect, close,
  draft, choose, locked, warning, simulate, decide, companion, guide, replay, skip }: Props & {
  companion?: (impact: ReactNode) => ReactNode;
  proposal: Proposal;
  index: number;
  close: () => void;
}) {
  const { base, versions } = proposal;
  const { meeting, changes } = versions[index];
  const person = (id: string) => project.members.find(member => member.id === id)!;
  const owner = person(changes.assignee?.value ?? base.assignee);
  const current = project.tasks.find(task => task.id === proposal.taskId)!;
  const next = proposal.transcript ? undefined : meetingIds[versions.length];
  const latest = !next && index === versions.length - 1;
  const receipt = latest ? proposal.receipt : undefined;
  const reviewing = latest && !receipt;
  const rows = compare(proposal, receipt?.before ?? current);
  const conflicts = rows.filter(row => row.state === "conflict");
  const incomplete = conflicts.some(row => !draft[row.field]);
  const draftPlan = reviewing ? preview(project, current, rows, draft) : undefined;
  const plan = receipt?.forecast ?? draftPlan?.plan;
  const mode = receipt ? "At decision time" : draftPlan?.current ? "Current board" : "Proposed schedule";
  const headline = plan ? <ForecastSummary plan={plan} mode={mode} /> :
    latest && <p className="warning" role="status">{draftPlan?.error ?? "This earlier receipt has no saved forecast."}</p>;
  const timeline = plan && <Timeline plan={plan} expand={!!proposal.transcript} />;
  const evidence: [string, Source | undefined][] = [
    ["Assignee", changes.assignee],
    ["Due date", changes.due],
    ["Priority", changes.priority],
    ["Blocker", changes.addBlocker],
  ];

  return <Dialog drawer title={"Review " + base.title} close={close}
    companion={companion && <aside className="impact-pane" aria-label="Review and schedule">
      {companion(<section className="impact">{headline}{timeline}</section>)}
    </aside>}
    heading={<div className="drawer-meeting"><Video />{meeting === "transcript" ? proposal.sample ?? "Custom transcript" : meetings[meeting].title}{guide}</div>}>
    {!companion && headline}
    <div className="proposal-details" key={meeting + (receipt?.outcome ?? "") + proposal.edits?.length}>
      <h2>{base.title}</h2>
      {!receipt && <div className="proposal-meta"><span><Clock3 />{!latest && !next ? "Earlier proposal" : "Pending review"}</span>
        {reviewing && conflicts.length > 0 && <span>{conflicts.length} {conflicts.length === 1 ? "conflict" : "conflicts"}</span>}
      </div>}
      {meeting === "transcript" ? <div className="source-note">{proposal.sample ? "Sample scenario · Scripted" : "Extracted with Gemini"}</div> :
      <div className="version-strip">
        <button className="icon" disabled={locked || index === 0} aria-label="Previous update" onClick={() => select(index - 1)}>
          <ChevronLeft />
        </button>
        <div aria-live="polite">
          <strong>Update {index + 1} of {versions.length}</strong>
          <span>{meetings[meeting].title} · {meetingDate(meeting)}</span>
        </div>
        <button className="icon" disabled={locked || index === versions.length - 1} aria-label="Next update" onClick={() => select(index + 1)}>
          <ChevronRight />
        </button>
      </div>}
      {receipt ? <>
        <ReceiptView receipt={receipt} project={project} rows={rows} />
        {!proposal.transcript && <div className="receipt-links">
          <button className="secondary" disabled={locked} onClick={replay}>Replay demo</button>
          <a className="lab-link" href="/playground">Open playground</a>
        </div>}
      </> :
        reviewing ? <>
          {simulate && <button className="simulate" disabled={locked} onClick={simulate}>Simulate teammate update<ArrowRight /></button>}
          <Options {...{ project, proposal, rows, draft, choose, locked }} />
        </> : <>
          <h3 className="caption">What changes</h3>
          <Field icon={<UserRound />} label="Assignee" before={person(base.assignee).name}>
            <Avatar member={owner} />{owner.name}
          </Field>
          <Field icon={<Flag />} label="Due date" before={shortDate(base.due!)}>
            <Calendar />{shortDate(changes.due!.value)}
          </Field>
        </>}
      {skip && !reviewing && <button className="skip" disabled={locked} onClick={skip}>Skip to conflict</button>}
      {receipt && proposal.edits?.map((edit, i) => <div className="board-edit" key={i}>
        <div><strong>{edit.actor}</strong> set the board date to {shortDate(edit.to)}.
          {edit.note && <q>{edit.note}</q>}</div>
        <time>{shortDate(edit.date)}</time>
      </div>)}
      {!companion && timeline}
      <details className="sources" open={!!proposal.transcript || !reviewing}>
      <summary className="caption">{proposal.transcript ? "Transcript evidence" : "From the meeting" + (index > 0 ? "s" : "")}</summary>
      {evidence.map(([field, source]) => {
        if (!source) return null;
        if (source.meeting === "transcript") return <div className="evidence" key={field}>
          <span>{field}</span><q>{source.quote}</q>
        </div>;
        const line = meetings[source.meeting].turns[source.turn];
        const speaker = person(line.speaker);
        return <button key={field} className="evidence" disabled={locked} onClick={() => showSource(source)}
          aria-label={"Open " + field.toLowerCase() + " in transcript"}>
          <span>{field}<ExternalLink /></span>
          <q>{line.text}</q>
          <span><Avatar member={speaker} />{speaker.name} · {meetingDate(source.meeting)} · {line.time}</span>
        </button>;
      })}
      {proposal.transcript && <details className="full-text"><summary>Full transcript</summary><p>{proposal.transcript}</p></details>}
      </details>
      {reviewing && <button className="back-review" onClick={close}>Back to review</button>}
    </div>
    {warning}
    {reviewing ? <>
      <div className="write-summary" aria-live="polite">
        {incomplete && <strong>Choose {conflicts.length === 1 && conflicts[0].field === "due" ? "a due date" : "each conflicting value"} to confirm. </strong>}
        {summary(project, rows, draft)}
      </div>
      <footer>
        <button className="inspect" disabled={locked} onClick={() => inspect(current)}>View saved task</button>
        <button disabled={locked} onClick={() => decide("reject", {})}>Reject</button>
        <button className="primary" disabled={locked || incomplete || !plan} onClick={() => decide("confirm",
          Object.fromEntries(rows.map(row => [row.field, selected(row, draft)])))}><Check />Confirm</button>
      </footer>
    </> : <footer>
      <button className={receipt ? "primary" : ""} onClick={() => inspect(current)}>View saved task</button>
      {next ? <button className="primary" onClick={() => play(next)}>Play second meeting<ArrowRight /></button>
        : <button className={receipt ? "" : "primary"} onClick={close}>Back to review</button>}
    </footer>}
  </Dialog>;
}
