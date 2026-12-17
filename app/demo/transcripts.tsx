import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, FileAudio, Inbox, Pause, Play,
  RotateCcw, Search, SkipForward, Video, X,
} from "lucide-react";
import { meetingDate, meetingIds, meetingLabel, meetings, type MeetingId } from "@/lib/meetings";
import type { Project } from "@/lib/project";
import { Avatar } from "./ui";

export interface Playback {
  meeting: MeetingId;
  replay?: number;
  turn?: number;
  returnVersion?: number;
}

type Props = {
  guide: ReactNode;
  skip?: () => void;
  paused: boolean;
  project: Project;
  playback?: Playback;
  play: (meeting: MeetingId) => void;
  back: () => void;
  review: (index: number) => void;
  complete: (meeting: MeetingId) => void;
  simulate?: () => void;
  busy: boolean;
  stale: boolean;
};

export function MeetingAction({ next, play, review, resolved }: {
  resolved?: boolean;
  next?: MeetingId;
  play: Props["play"];
  review: () => void;
}) {
  return <div className="meeting-action">
    {next && <span>{meetings[next].title} · {meetingDate(next)}</span>}
    {next ? <button className="primary" onClick={() => play(next)}>
      <Play fill="currentColor" />{meetingLabel(next)}
    </button> : <button className="primary" onClick={review}><Inbox />{resolved ? "View receipt" : "Review changes"}</button>}
  </div>;
}

export function Transcripts(props: Props) {
  const { project, playback, play, review } = props;
  const count = project.proposal?.versions.length ?? 0;
  if (playback) return <Player key={playback.meeting + (playback.replay ?? 0)} {...props} playback={playback} />;

  return <section className="transcript-list">
    <div className="guide-meta"><h1>Transcripts</h1>{props.guide}
      {props.skip && <button className="skip" disabled={props.busy || props.stale} onClick={props.skip}>Skip to conflict</button>}
    </div>
    <div className="meeting-list">
      {meetingIds.map((id, index) => (
        <div key={id} className="meeting-entry">
          <div><Video /><h2>{meetings[id].title}</h2><time>{meetingDate(id)}</time></div>
          {index < count ?
            <div>
              <button onClick={() => review(index)}>Update {index + 1}</button>
              <button className="secondary" onClick={() => play(id)}><RotateCcw />Replay</button>
            </div> : index === count ?
            <button className="primary" onClick={() => play(id)}><Play />{meetingLabel(id)}</button> :
            <span>After Checkout Handover</span>}
        </div>
      ))}
    </div>
  </section>;
}

function Player({ project, playback, play, back, review, complete, simulate, busy, stale, guide, skip, paused }: Props & { playback: Playback }) {
  const resolved = !!project.proposal?.receipt;
  const { meeting, turn, returnVersion } = playback;
  const { turns, title, summary } = meetings[meeting];
  const index = meetingIds.indexOf(meeting);
  const saved = project.proposal?.versions[index];
  const fromEvidence = turn !== undefined;
  const [visible, setVisible] = useState(fromEvidence ? turns.length : 1);
  const [playing, setPlaying] = useState(!fromEvidence);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(turn);
  const current = useRef<HTMLLIElement>(null);
  const finished = visible === turns.length;
  const next = meetingIds[index + 1];

  function reveal(count: number) {
    setVisible(count);
    if (count === turns.length) {
      setPlaying(false);
      if (!saved) complete(meeting);
    }
  }

  useEffect(() => {
    if (!playing || paused || busy || stale) return;
    const timer = window.setTimeout(() => reveal(visible + 1), 1900);
    return () => window.clearTimeout(timer);
  });

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [visible, highlight, saved, query]);

  function togglePlayback() {
    if (finished) {
      setHighlight(undefined);
      setQuery("");
      setVisible(1);
    }
    setPlaying(!playing);
  }

  const lines = turns.slice(0, visible).map((line, position) => ({
    ...line, position, person: project.members.find(member => member.id === line.speaker)!,
  })).filter(line => (line.person.name + " " + line.text).toLowerCase().includes(query.trim().toLowerCase()));

  return <section className="player">
    <div className="meeting-heading">
      <button className="icon" aria-label="All transcripts" onClick={back}><ArrowLeft /></button>
      <div>
        <h1>{title}</h1>
        <div className="meeting-meta"><span><FileAudio />Sample transcript</span>{meetingDate(meeting)} · 2 speakers</div>
      </div>
      <div className="guide-meta">{guide}
        {skip && <button className="skip" disabled={busy || stale} onClick={skip}>Skip to conflict</button>}
      </div>
      {returnVersion !== undefined &&
        <button className="secondary" onClick={() => review(returnVersion)}>Back to review</button>}
    </div>
    <div className="transcript-layout">
      <div className="transcript">
        <div className="search">
          <Search /><input aria-label="Search in transcript" placeholder="Search in transcript"
            value={query} onChange={event => setQuery(event.target.value)} />
          {query && <button className="icon" aria-label="Clear transcript search" onClick={() => setQuery("")}><X /></button>}
        </div>
        <ol aria-live="polite" aria-label="Meeting transcript">
          {lines.map(({ position, person, time, text }) => (
            <li key={time} ref={position === (highlight ?? visible - 1) ? current : undefined}
              className={position === highlight ? "quoted" : ""}>
              <div><Avatar member={person} />{person.name}</div>
              <p><time>{time}</time>{text}</p>
            </li>
          ))}
          {!lines.length && <li>No matching lines</li>}
        </ol>
      </div>
      <aside className="meeting-summary">
        <h2>Summary</h2>
        <div aria-live="polite">
          {finished ? <>
            <p>{summary}</p>
            {saved && <>
              <h3 className="caption">Proposed changes</h3>
              <button className="summary-row" onClick={() => review(index)}>
                <Inbox />{project.proposal!.base.title}<span>Update {index + 1}</span><ChevronRight />
              </button>
            </>}
          </> : <p className="listening">The summary will appear after the final speaker turn.</p>}
        </div>
      </aside>
    </div>
    <div className="player-controls">
      <button className="circle-play" onClick={togglePlayback}
        aria-label={finished ? "Replay meeting" : playing ? "Pause meeting" : "Resume meeting"}>
        {finished ? <RotateCcw /> : playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </button>
      <span className="turn-count">{visible} / {turns.length}</span>
      <progress aria-label="Transcript progress" max={turns.length} value={visible} />
      {!finished ? <>
        <button className="icon" aria-label="Next turn" onClick={() => reveal(visible + 1)}><SkipForward /></button>
        <button className="secondary" onClick={() => reveal(turns.length)}>Show all</button>
      </> : !saved ?
        <button className="secondary" disabled={busy || stale} onClick={() => complete(meeting)}>
          {busy ? "Saving…" : "Retry"}
        </button> : <>
        <span className="saved-label"><CheckCircle2 />{resolved ? "Review complete" : "Proposal in review"}</span>
        {next && <button className="secondary" onClick={() => review(index)}>View proposal</button>}
        {!next && simulate ? <>
          <button className="secondary" onClick={() => review(index)}>Review changes</button>
          <button className="primary" disabled={busy || stale} onClick={simulate}>Simulate teammate update</button>
        </> : <button className="primary" onClick={() => next ? play(next) : review(index)}>
          {next ? meetingLabel(next) : resolved ? "View receipt" : "Review changes"}<ArrowRight />
        </button>}
      </>}
    </div>
  </section>;
}
