import { useRef, type ReactNode } from "react";
import {
  ArrowRight, Ban, Calendar, ChevronLeft, ChevronRight, Clock3,
  ExternalLink, Flag, History, Inbox, Play, Signal, UserRound, Video,
} from "lucide-react";
import { meetingDate, meetingIds, meetings, type MeetingId, type Proposal, type Source } from "@/lib/meetings";
import { shortDate, type Project, type Task } from "@/lib/project";
import { Avatar, Dialog, PriorityIcon, StateIcon } from "./ui";
import { MeetingAction } from "./transcripts";

interface Props {
  project: Project;
  version?: number;
  select: (index?: number) => void;
  showSource: (source: Source) => void;
  play: (meeting: MeetingId) => void;
  inspect: (task: Task) => void;
}

export function Review(props: Props) {
  const { project, version, select, play } = props;
  const { proposal } = project;
  const row = useRef<HTMLButtonElement>(null);

  if (!proposal) return <section className="empty">
    <Inbox />
    <h2>No pending changes</h2>
    <MeetingAction next="handover" play={play} review={() => select(0)} />
  </section>;

  const { versions, base } = proposal;
  const latest = versions.at(-1)!;
  const owner = project.members.find(member => member.id === latest.changes.assignee.value)!;
  const next = meetingIds[versions.length];
  const open = version !== undefined;
  return <section className={"review-pane" + (open ? " reviewing" : "")}>
    <div className="queue-top">
      <h1><Clock3 />1 pending proposal</h1>
      {next && <button className="secondary" onClick={() => play(next)}><Play />Play second meeting</button>}
    </div>
    <div className="queue">
      <div className="group-title">
        <Video /><h2>{meetings[latest.meeting].title}</h2>
        <time>{meetingDate(latest.meeting)}</time>
      </div>
      <button ref={row} className="proposal-row" aria-expanded={open} onClick={() => select(versions.length - 1)}>
        <StateIcon status={base.status} />
        <span>
          <strong>{base.title}</strong>
          <span className="proposal-summary">{owner.name} · Due {shortDate(latest.changes.due.value)}
            {latest.changes.priority && " · High priority"}
          </span>
        </span>
        <span className="version-count">{versions.length} {versions.length === 1 ? "update" : "updates"}</span>
        <Avatar member={owner} /><ChevronRight />
      </button>
    </div>
    {versions.length > 1 && <div className="history">
      <h3 className="caption"><History />Meeting history</h3>
      {versions.map(({ meeting, changes }, i) => <button key={meeting} onClick={() => select(i)}>
        <Video /><span>{meetings[meeting].title}</span>
        <time>{meetingDate(meeting)}</time>
        <span>Due {shortDate(changes.due.value)}</span>
        <ChevronRight />
      </button>)}
    </div>}
    {open && <ProposalDrawer {...props} proposal={proposal} index={version}
      close={() => {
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

function ProposalDrawer({ project, proposal, index, select, showSource, play, inspect, close }: Props & {
  proposal: Proposal;
  index: number;
  close: () => void;
}) {
  const { base, versions } = proposal;
  const { meeting, changes } = versions[index];
  const person = (id: string) => project.members.find(member => member.id === id)!;
  const owner = person(changes.assignee.value);
  const current = project.tasks.find(task => task.id === proposal.taskId)!;
  const blocker = project.tasks.find(task => task.id === changes.addBlocker?.value);
  const next = meetingIds[versions.length];
  const evidence: [string, Source | undefined][] = [
    ["Assignee", changes.assignee],
    ["Due date", changes.due],
    ["Priority", changes.priority],
    ["Blocker", changes.addBlocker],
  ];

  return <Dialog drawer title={"Review " + base.title} close={close}
    heading={<div className="drawer-meeting"><Video />{meetings[meeting].title}</div>}>
    <div className="proposal-details" key={meeting}>
      <h2>{base.title}</h2>
      <div className="proposal-meta"><span><Clock3 />Pending review</span><span>Toronto time</span></div>
      <div className="version-strip">
        <button className="icon" disabled={index === 0} aria-label="Previous update" onClick={() => select(index - 1)}>
          <ChevronLeft />
        </button>
        <div aria-live="polite">
          <strong>Update {index + 1} of {versions.length}</strong>
          <span>{meetings[meeting].title} · {meetingDate(meeting)}</span>
        </div>
        <button className="icon" disabled={index === versions.length - 1} aria-label="Next update" onClick={() => select(index + 1)}>
          <ChevronRight />
        </button>
      </div>
      <h3 className="caption">What changes</h3>
      <Field icon={<UserRound />} label="Assignee" before={person(base.assignee).name}>
        <Avatar member={owner} />{owner.name}
      </Field>
      <Field icon={<Flag />} label="Due date" before={shortDate(base.due!)}>
        <Calendar />{shortDate(changes.due.value)}
      </Field>
      {changes.priority && <Field icon={<Signal />} label="Priority" before={base.priority}>
        <PriorityIcon priority={changes.priority.value} />{changes.priority.value}
      </Field>}
      {blocker && <>
        <h3 className="caption">Blocked by</h3>
        <div className="blocker"><Ban />{blocker.title}</div>
      </>}
      <h3 className="caption">From the meeting{index > 0 ? "s" : ""}</h3>
      {evidence.map(([field, source]) => {
        if (!source) return null;
        const line = meetings[source.meeting].turns[source.turn];
        const speaker = person(line.speaker);
        return <button key={field} className="evidence" onClick={() => showSource(source)}
          aria-label={"Open " + field.toLowerCase() + " in transcript"}>
          <span>{field}<ExternalLink /></span>
          <q>{line.text}</q>
          <span><Avatar member={speaker} />{speaker.name} · {meetingDate(source.meeting)} · {line.time}</span>
        </button>;
      })}
    </div>
    <footer>
      <button onClick={() => inspect(current)}>View saved task</button>
      {next ? <button className="primary" onClick={() => play(next)}>Play second meeting<ArrowRight /></button>
        : <button className="primary" onClick={close}>Back to review</button>}
    </footer>
  </Dialog>;
}
