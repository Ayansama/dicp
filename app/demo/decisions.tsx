import { ArrowRight, Ban, Calendar, CheckCircle2, CircleX, Signal, TriangleAlert, UserRound } from "lucide-react";
import { meetings, type Proposal } from "@/lib/meetings";
import { shortDate, type Project } from "@/lib/project";
import { selected, type Choices, type Comparison, type Field, type Receipt } from "@/lib/review";
import { Avatar, PriorityIcon } from "./ui";

const labels = { assignee: "Assignee", priority: "Priority", due: "Due date", addBlocker: "Blocker" };
const icons = { assignee: UserRound, priority: Signal, due: Calendar, addBlocker: Ban };
export const outcomes = { confirmed: "Confirmed", rejected: "Rejected", "already-applied": "Already applied" };

function display(project: Project, field: Field, value: string, receipt?: Receipt) {
  if (field === "assignee") return project.members.find(person => person.id === value)!.name;
  if (field === "due") return shortDate(value);
  if (field === "addBlocker") return value ? receipt?.blockerTitle ?? project.tasks.find(task => task.id === value)!.title : "Not linked";
  return value;
}

interface OptionsProps {
  project: Project;
  proposal: Proposal;
  rows: Comparison[];
  draft: Choices;
  choose: (choices: Choices) => void;
  locked: boolean;
}

export function Options({ project, proposal, rows, draft, choose, locked }: OptionsProps) {
  const person = (id: string) => project.members.find(member => member.id === id)!;
  return <>
    <h3 className="caption">Changes to apply</h3>
    {rows.filter(row => row.state !== "conflict").map(row => {
      const { field, current, proposed, state } = row;
      const Icon = icons[field];
      const apply = selected(row, draft) === "proposal";
      const value = display(project, field, proposed);
      return <label key={field} className={"change-option " + (apply ? "apply" : "")}>
        <span><Icon />{labels[field]}</span>
        <span className="change-values">
          {state === "ready" && field !== "addBlocker" && <>
            <span className="old-value">{display(project, field, current)}</span><ArrowRight />
          </>}
          {state === "ready" ? <span className={field === "addBlocker" ? "blocker" : "proposed"}>
            {field === "assignee" && <Avatar member={person(proposed)} />}
            {field === "priority" && <PriorityIcon priority={proposal.versions.at(-1)!.changes.priority!.value} />}
            {value}
          </span> : <>{display(project, field, current)}<small>{state === "applied" ? "Already applied" : "Keep board"}</small></>}
        </span>
        {state === "ready" && <input type="checkbox" checked={apply} disabled={locked}
          aria-label={"Apply " + labels[field].toLowerCase() + " · " + value}
          onChange={() => choose({ ...draft, [field]: apply ? "board" : "proposal" })} />}
      </label>;
    })}
    {rows.filter(row => row.state === "conflict").map(row => {
      const { field, source } = row;
      const citation = source.meeting === "transcript" ? proposal.sample ? "Sample transcript" : "Custom transcript" :
        person(meetings[source.meeting].turns[source.turn].speaker).name + " · " + shortDate(meetings[source.meeting].date) +
          " · " + meetings[source.meeting].turns[source.turn].time;
      const quote = source.meeting === "transcript" ? source.quote : meetings[source.meeting].turns[source.turn].text;
      const edit = field === "due" ? proposal.edits?.at(-1) : undefined;
      const editor = edit?.actor ?? "A teammate";
      return <fieldset key={field} className="conflict">
        <legend>{labels[field]} <span>Original · {display(project, field, row.original)}</span></legend>
        <div className="conflict-note"><TriangleAlert />{proposal.transcript ? "The board and transcript disagree on the " + labels[field].toLowerCase() + "." :
          editor + " changed the " + labels[field].toLowerCase() + " after the meeting."}</div>
        {(["proposal", "board"] as const).map(side => {
          const fromMeeting = side === "proposal";
          const text = fromMeeting ? "Use " + display(project, field, row.proposed) + (proposal.transcript ? " from transcript" : " from meeting")
            : "Keep " + display(project, field, row.current) + " from board";
          return <label key={side} className="candidate">
            <input type="radio" name={field} aria-label={text} disabled={locked} checked={draft[field] === side}
              onChange={() => choose({ ...draft, [field]: side })} />
            <span><strong>{text}</strong>
              <small>{fromMeeting ? citation : edit ? editor + " · " + shortDate(edit.date) + " · Board edit" : "Current board"}</small>
              {fromMeeting ? <q>{quote}</q> : edit?.note && <q>{edit.note}</q>}
            </span>
          </label>;
        })}
      </fieldset>;
    })}
  </>;
}

export function summary(project: Project, rows: Comparison[], draft: Choices) {
  const actions: string[] = [];
  const keep: string[] = [];
  for (const row of rows) {
    const { field, proposed, current } = row;
    const choice = selected(row, draft);
    if (!choice) continue;
    if (choice === "board") {
      const value = display(project, field, current);
      if (field === "addBlocker") keep.push(current ? value + " linked" : display(project, field, proposed) + " unlinked");
      else if (field === "priority") keep.push(value + " priority");
      else keep.push(value);
      continue;
    }
    const value = display(project, field, proposed);
    if (field === "assignee") actions.push("assign to " + value);
    if (field === "priority") actions.push("set priority to " + value);
    if (field === "addBlocker") actions.push("add " + value);
    if (field === "due") actions.push("set due date to " + value);
  }
  const list = new Intl.ListFormat("en");
  const text = list.format(actions);
  return (text ? text[0].toUpperCase() + text.slice(1) + ". " : "") +
    (keep.length ? "Keep " + list.format(keep) + "." : "");
}

export function ReceiptView({ receipt, project, rows }: { receipt: Receipt; project: Project; rows: Comparison[] }) {
  const rejected = receipt.outcome === "rejected";
  return <section className="receipt">
    <div role="status" className={rejected ? "declined" : ""}>
      {rejected ? <CircleX /> : <CheckCircle2 />}{outcomes[receipt.outcome]}
    </div>
    <p>{receipt.reviewer} · <time dateTime={receipt.at}>{new Date(receipt.at).toLocaleString("en-US", {
      timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric",
      hour: "numeric", minute: "2-digit", timeZoneName: "short",
    })}</time></p>
    <h3 className="caption">Task at decision time</h3>
    {rows.map(({ field, current, proposed, state }) => {
      const changed = receipt.choices[field] === "proposal";
      return <div key={field} className="receipt-field">
        <span>{labels[field]}</span>
        <strong>{changed && field !== "addBlocker" && <><del>{display(project, field, current, receipt)}</del><ArrowRight /></>}
          {display(project, field, changed ? proposed : current, receipt)}</strong>
        <small>{changed ? "Updated" : state === "applied" ? "Already applied" : "Kept"}</small>
      </div>;
    })}
    {!Object.values(receipt.choices).includes("proposal") && <p>No task changes were made.</p>}
  </section>;
}
