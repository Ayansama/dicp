"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bike, ChevronDown, ChevronRight, CircleHelp, Columns3, Filter, Flag, FolderKanban,
  FileAudio, Inbox, LayoutDashboard, Link2, List, ListChecks, PanelLeft, Plus, RotateCcw, Search, Users, X,
} from "lucide-react";
import { finishDates, priorities, shortDate, statuses, type Change, type Project, type Status, type Task } from "@/lib/project";
import { Avatar, Dialog, PriorityIcon, StateIcon } from "./ui";
import { TaskDrawer } from "./task-drawer";
import { MeetingAction, Transcripts, type Playback } from "./transcripts";
import { Review } from "./review";
import { meetingIds, type MeetingId, type Source } from "@/lib/meetings";
import { refreshReview, type Choices } from "@/lib/review";
import "./meetings.css";
import "./decisions.css";
import "./playground.css";
import { Playground, TranscriptHistory } from "./playground";
import { scenarios, type Scenario } from "@/lib/scenarios";
import { DemoGuide, StepButton } from "./guide";
import "./guide.css";

type Panel = "reset" | "filters" | "about" | "project" | "scenario" | "guide" | "replay";
const tabs = { Overview: LayoutDashboard, Tasks: ListChecks, Transcripts: FileAudio, Review: Inbox, Team: Users };
type Tab = keyof typeof tabs;

export function Workspace({ playground = false, configured = false, directReview = false }: {
  playground?: boolean; configured?: boolean; directReview?: boolean;
}) {
  const endpoint = playground ? "/api/project?mode=playground" : "/api/project";
  const resetLabel = playground ? "Reset playground" : "Reset demo";
  const [transcript, setTranscript] = useState("");
  const [issue, setIssue] = useState("");
  const [sample, setSample] = useState<Scenario>("example");
  const [archiveId, setArchiveId] = useState<string>();
  const [project, setProject] = useState<Project>();
  const [active, setActive] = useState<Task>();
  const [panel, setPanel] = useState<Panel>();
  const [tab, setTab] = useState<Tab>("Tasks");
  const [playback, setPlayback] = useState<Playback>();
  const [version, setVersion] = useState<number>();
  const [draft, setDraft] = useState<Choices>({});
  const [notice, setNotice] = useState("");
  const [checking, setChecking] = useState(false);
  const [list, setList] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [filters, setFilters] = useState({ owner: "", priority: "" });
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<Status>();
  const search = useRef<HTMLInputElement>(null);
  const started = useRef(false);
  const pending = useRef(false);

  function navigate(destination: Tab) {
    setArchiveId(undefined);
    setTab(destination);
    setPlayback(undefined);
    setVersion(undefined);
    setExpanded(false);
  }

  function play(meeting: MeetingId) {
    navigate("Transcripts");
    setPlayback({ meeting, replay: (playback?.replay ?? 0) + 1 });
  }

  function openReview(index: number) {
    navigate("Review");
    setVersion(index);
  }

  function showSource(source: Source) {
    if (source.meeting === "transcript") return;
    navigate("Transcripts");
    setPlayback({ meeting: source.meeting, turn: source.turn, returnVersion: version });
  }

  async function load() {
    setError("");
    try {
      const direct = directReview && !project;
      const response = await fetch(endpoint, direct ? {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "openReview" }),
      } : { cache: "no-store" });
      if (!response.ok) throw new Error();
      const saved: Project = await response.json();
      setProject(saved);
      setDraft({});
      setChecking(false);
      setNotice("");
      setStale(false);
      setActive(undefined);
      setPanel(undefined);
      if (direct && saved.proposal) openReview(saved.proposal.versions.length - 1);
      else navigate("Tasks");
    } catch {
      setError("Couldn’t load the project. Check your connection and try again.");
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (panel || active || event.target instanceof HTMLTextAreaElement || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "/" && document.activeElement !== search.current && search.current) {
        event.preventDefault();
        search.current.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panel, active]);

  function clearFilters() {
    setFilters({ owner: "", priority: "" });
    setQuery("");
  }

  function close() {
    if (pending.current) return;
    setError("");
    setActive(undefined);
    setPanel(undefined);
  }

  function reconcile(previous: Project, latest: Project) {
    setProject(latest);
    setChecking(false);
    if (!latest.proposal || previous.proposal?.id !== latest.proposal.id) {
      navigate("Tasks");
      clearFilters();
      setDraft({});
      setError("The demo was reset in another tab. Your previous review has closed.");
    } else if (latest.proposal.receipt) {
      setNotice("Showing the saved decision for this proposal.");
    } else if (latest.revision !== previous.revision) {
      const refreshed = refreshReview(previous, latest, draft);
      setDraft(refreshed.choices);
      setNotice(refreshed.message);
    } else {
      setNotice("No decision was saved. Your choices are ready to retry.");
    }
  }

  async function checkReceipt(previous: Project) {
    setChecking(true);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw new Error();
      reconcile(previous, await response.json());
    } catch {
      setNotice("Connection interrupted. Check for a saved receipt before retrying.");
    }
  }

  async function send(change: Change) {
    if (!project || pending.current || stale || checking) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: project.revision, ...change }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (change.action === "extract" && response.status !== 409) {
          setIssue(data.error);
          return;
        }
        if (response.status === 409 && data.project && (change.action === "resolve" || change.action === "simulateEdit")) {
          reconcile(project, data.project);
          return;
        }
        if (response.status === 409) setStale(true);
        setError(data.error);
        return;
      }
      if (change.action === "reset") {
        if (directReview) window.history.replaceState(null, "", "/demo");
        setTranscript("");
        setIssue("");
        setDraft({});
        navigate("Tasks");
        setList(false);
        clearFilters();
      } else if (change.action === "scenario" || change.action === "extract") {
        setDraft({});
        setIssue("");
        if (change.action === "extract") setTranscript("");
        clearFilters();
        openReview(0);
      } else if (change.action === "simulateEdit" || change.action === "skipToConflict") {
        setDraft(({ due, ...rest }) => rest);
        if (change.action === "skipToConflict" || tab === "Review") openReview(1);
        else {
          navigate("Tasks");
          clearFilters();
        }
      } else if (change.action === "resolve" && response.headers.has("X-Review-Replayed")) {
        setNotice("This proposal was already resolved. Showing the saved decision.");
      } else if (change.action === "save" && !project.tasks.some(task => task.id === change.task.id)) {
        clearFilters();
      }
      if (change.action === "save" && project.proposal?.taskId === change.task.id) {
        setDraft(refreshReview(project, data, draft).choices);
      }
      setProject(data);
      if (change.action !== "completeMeeting") {
        setActive(undefined);
        setPanel(undefined);
      }
    } catch {
      if (change.action === "resolve") await checkReceipt(project);
      else if (change.action === "extract") setIssue("Connection interrupted. Retry to check for a saved proposal.");
      else setError("Couldn’t confirm this change. Reload to check the latest board.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const warning = checking && project ? <div className="warning" role="alert">
    {notice || "Checking for a saved receipt…"}
    <button disabled={busy} onClick={() => checkReceipt(project)}>Check receipt</button>
  </div> : (error || stale) && <div className="warning" role="alert">
    {error || "The board changed. Reload before editing."}
    <button onClick={load} type="button">Reload</button>
  </div>;
  if (!project) return <main className="loading">{warning || "Loading project…"}</main>;

  const { tasks, members, milestone } = project;
  const played = project.proposal?.versions.length ?? 0;
  const nextMeeting = meetingIds[played];
  const receipt = project.proposal?.receipt;
  const simulated = project.proposal?.edits?.some(edit => edit.actor === "Alex");
  const simulate = !playground && !nextMeeting && !simulated && !receipt ? () => send({ action: "simulateEdit" }) : undefined;
  const archived = project.history?.find(item => item.id === archiveId);
  const locked = busy || stale || checking;
  const skip = playground || simulated || receipt ? undefined : () => send({ action: "skipToConflict" });
  let step = played + 1;
  if (simulated) step = tab === "Review" ? 5 : 4;
  if (receipt) step = 6;
  if (version === 0) step = 2;
  if (playback) step = meetingIds.indexOf(playback.meeting) + 2;
  const guide = !playground && <StepButton step={step} open={() => setPanel("guide")} />;
  const dates = finishDates(tasks);
  const shown = tasks.filter(task => {
    const assignee = members.find(person => person.id === task.assignee)!;
    return (!filters.owner || filters.owner === task.assignee)
      && (!filters.priority || filters.priority === task.priority)
      && (task.title + " " + assignee.name).toLowerCase().includes(query.trim().toLowerCase());
  });
  const filtering = filters.owner || filters.priority;
  const deployment = dates.get(milestone.taskId)!;
  const late = deployment > milestone.target;

  function create(status: Status) {
    setActive({
      id: crypto.randomUUID(), title: "", status, assignee: members[0].id, priority: "Medium",
      description: "", due: milestone.target, duration: null, predecessors: [],
    });
  }

  function move(id: string, status: Status) {
    setTarget(undefined);
    const task = tasks.find(item => item.id === id);
    if (task && task.status !== status) void send({ action: "save", task: { ...task, status } });
  }

  return <div className={"workspace" + (expanded ? " expanded" : "")}>
    <aside className="rail">
      <button onClick={() => setExpanded(!expanded)} aria-expanded={expanded} aria-label="Toggle sidebar" title="Toggle sidebar">
        <PanelLeft /><span>Workspace</span>
      </button>
      <div className="rule" />
      <button className="selected" onClick={() => setPanel("project")} aria-label="Project details" title="Project details">
        <FolderKanban /><span>Project details</span>
      </button>
      <div className="spacer" />
      <button onClick={() => setPanel("reset")} aria-label={resetLabel} title={resetLabel}><RotateCcw /><span>{resetLabel}</span></button>
      <button onClick={() => setPanel("about")} aria-label="About this demo" title="About this demo"><CircleHelp /><span>About this demo</span></button>
    </aside>
    <main>
      <header className="top">
        <nav aria-label="Project">
          {(Object.keys(tabs) as Tab[]).map(name => {
            const Icon = tabs[name];
            return <button key={name} aria-current={tab === name ? "page" : undefined} onClick={() => navigate(name)}>
              <Icon />{name}
              {name === "Review" && project.proposal && !receipt && <span className="review-count">1</span>}
            </button>;
          })}
        </nav>
        <button className="project-toggle" onClick={() => setPanel("project")} aria-label={project.name}>
          <span className="bike"><Bike /></span><span>{project.name}</span><ChevronDown />
        </button>
      </header>
      <div className={playback ? "player-content" : "content"}>
        {!panel && !active && version === undefined && warning}
        {tab === "Transcripts" && playground && <TranscriptHistory project={project} back={() => navigate("Tasks")}
          review={id => { openReview(0); setArchiveId(id); }} />}
        {tab === "Transcripts" && !playground && <Transcripts project={project} playback={playback}
          guide={guide} skip={skip} paused={!!panel}
          play={play} back={() => setPlayback(undefined)} review={openReview}
          simulate={simulate} busy={busy} stale={stale || checking} complete={meeting => send({ action: "completeMeeting", meeting })} />}
        {tab === "Review" && <Review project={archived ? { ...project, proposal: archived } : project}
          guide={guide} replay={() => setPanel("replay")} skip={skip}
          playground={playground} backToInput={() => navigate("Tasks")} version={version}
          select={index => archived && index === undefined ? navigate("Transcripts") : setVersion(index)}
          showSource={showSource} play={play}
          draft={draft} choose={setDraft} simulate={simulate} locked={locked}
          warning={warning || (notice && <div className="warning" role="alert">{notice}</div>)}
          decide={(decision, choices) => send({ action: "resolve", proposalId: project.proposal!.id, decision, choices })}
          inspect={task => { navigate("Tasks"); clearFilters(); setActive(task); }} />}
        {tab === "Tasks" && <>
          {playground ? <Playground project={project} text={transcript} configured={configured}
            update={value => { setTranscript(value); setIssue(""); }} busy={busy} locked={locked} issue={issue}
            review={() => openReview(0)} submit={() => send({ action: "extract", transcript })}
            scenario={id => {
              if (!project.revision && !transcript) void send({ action: "scenario", scenario: id });
              else { setSample(id); setPanel("scenario"); }
            }} /> : <div className="board-guide">
            <div className="guide-meta">
              {guide}
              <button className="milestone" onClick={() => navigate("Overview")}>
                <Flag />{milestone.name}<time>{shortDate(milestone.target)}</time><ChevronRight />
              </button>
            </div>
            <div className="story-actions">
              <a className="lab-link" href="/playground">Open playground</a>
              {skip && <button className="skip" disabled={locked} onClick={skip}>Skip to conflict</button>}
              {receipt && <button className="skip" onClick={() => setPanel("replay")}>Replay demo</button>}
              {simulate ? <button className="primary" disabled={locked} onClick={simulate}>Simulate teammate update</button>
                : <MeetingAction next={nextMeeting} play={play} resolved={!!receipt} review={() => openReview(played - 1)} />}
            </div>
          </div>}
          {simulated && !receipt && project.proposal?.edits?.at(-1)?.actor === "Alex" &&
            <div className="edit-banner" role="status"><Avatar member={members.find(person => person.id === "alex")!} />
              <span>Nov 17 · Alex moved checkout to Nov 25. {project.proposal.edits.at(-1)?.note}</span>
            </div>}
          <div className="toolbar">
            <div className="search">
              <Search /><input ref={search} aria-label="Search tasks" placeholder="Search" value={query}
                onChange={event => setQuery(event.target.value)}
                onKeyDown={event => { if (event.key === "Escape") setQuery(""); }} />
              {query ? <button className="icon" aria-label="Clear search" onClick={() => setQuery("")}><X /></button> : <kbd>/</kbd>}
            </div>
            <div className="switch">
              <button title="Board view" aria-label="Board view" aria-pressed={!list} onClick={() => setList(false)}><Columns3 /></button>
              <button title="List view" aria-label="List view" aria-pressed={list} onClick={() => setList(true)}><List /></button>
            </div>
            <button className={"icon" + (filtering ? " selected" : "")} aria-label="Filter tasks" title="Filter tasks" onClick={() => setPanel("filters")}><Filter /></button>
            <button className="primary" onClick={() => create("To do")}><Plus />New task</button>
          </div>
          {filtering && <div className="filter-summary">
            {members.find(member => member.id === filters.owner)?.name}
            {filters.priority && " " + filters.priority + " priority"}
            <button onClick={clearFilters}>Clear filters <X /></button>
          </div>}
          {!shown.length ? <div className="empty">No matching tasks<button onClick={clearFilters}>Clear search and filters</button></div> :
            <div className={list ? "board list" : "board"}>
              {statuses.map(status => {
                const group = shown.filter(task => task.status === status);
                return <section className={"column" + (target === status ? " drop" : "")} key={status}
                  aria-label={status} onDragOver={event => { event.preventDefault(); setTarget(status); }}
                  onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setTarget(undefined); }}
                  onDrop={event => { event.preventDefault(); move(event.dataTransfer.getData("text/plain"), status); }}>
                  <h2><StateIcon status={status} />{status}<span>{group.length}</span></h2>
                  {/* View saved task mounts the board and drawer together. Give the drawer a return target. */}
                  {group.map(task => <button key={task.id} autoFocus={active?.id === task.id}
                    className={"card" + (active?.id === task.id ? " chosen" : "")}
                    draggable={!busy} onDragStart={event => event.dataTransfer.setData("text/plain", task.id)}
                    onDragEnd={() => setTarget(undefined)} onClick={() => setActive(task)}>
                    <span className="markers">
                      <PriorityIcon priority={task.priority} />
                      {task.predecessors.length > 0 && <span title="Has dependencies"><Link2 /></span>}
                    </span>
                    <span className={status === "Done" ? "finished" : ""}>{task.title}</span>
                    <time dateTime={task.due ?? dates.get(task.id)}>{shortDate(task.due ?? dates.get(task.id)!)}</time>
                    <Avatar member={members.find(person => person.id === task.assignee)!} />
                  </button>)}
                  <button className="add" onClick={() => create(status)}><Plus />New task</button>
                </section>;
              })}
            </div>}
        </>}
        {tab === "Overview" && <section className="sheet">
          <h1>{project.name}</h1>
          <h2><Flag />{milestone.name} · {shortDate(milestone.target)}</h2>
          <p className={late ? "late" : ""}>Deployment is forecast for {shortDate(deployment)}{late ? ", after the launch target." : "."}</p>
          {tasks.filter(task => task.id === "checkout" || task.predecessors.length > 0).map(task =>
            <button className="summary-row" key={task.id} onClick={() => setActive(task)}>
              <StateIcon status={task.status} />{task.title}<time>{shortDate(dates.get(task.id)!)}</time><ChevronRight />
            </button>)}
        </section>}
        {tab === "Team" && <section className="sheet">
          <h1>Team</h1>
          {members.map(person => {
            const count = tasks.filter(task => task.assignee === person.id).length;
            return <button className="summary-row" key={person.id} onClick={() => {
              setQuery(""); setFilters({ owner: person.id, priority: "" }); setTab("Tasks");
            }}>
              <Avatar member={person} />{person.name}<span>{count} {count === 1 ? "task" : "tasks"}</span><ChevronRight />
            </button>;
          })}
        </section>}
      </div>
    </main>
    {active && <TaskDrawer playground={playground} initial={active} project={project} key={active.id} busy={busy} stale={stale || checking}
      error={warning} close={close} save={task => send({ action: "save", task })} />}
    {panel === "filters" && <Dialog title="Filter tasks" close={close}>
      <div className="filter-fields">
        <label>Assignee<select value={filters.owner} onChange={event => setFilters({ ...filters, owner: event.target.value })}>
          <option value="">Everyone</option>
          {members.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select></label>
        <label>Priority<select value={filters.priority} onChange={event => setFilters({ ...filters, priority: event.target.value })}>
          <option value="">All priorities</option>
          {priorities.map(priority => <option key={priority}>{priority}</option>)}
        </select></label>
      </div>
      <footer><button onClick={clearFilters}>Clear filters</button><button className="primary" onClick={close}>Show tasks ({shown.length})</button></footer>
    </Dialog>}
    {panel === "scenario" && <Dialog title={"Load " + scenarios[sample].title + "?"} close={close}>
      <p>This scripted sample replaces your playground board, proposals and receipts. Your guided demo stays separate.</p>
      {warning}
      <footer><button onClick={close}>Cancel</button>
        <button className="primary" disabled={locked} onClick={() => send({ action: "scenario", scenario: sample })}>Load sample</button></footer>
    </Dialog>}
    {panel === "guide" && <DemoGuide step={step} played={played} simulated={!!simulated} resolved={!!receipt}
      close={close} locked={locked} replay={() => setPanel("replay")}
      go={destination => {
        close();
        if (destination === 1) { navigate("Tasks"); clearFilters(); }
        if (destination === 2 || destination === 3) play(meetingIds[destination - 2]);
        if (destination === 4) {
          if (simulate) simulate();
          else { navigate("Tasks"); clearFilters(); }
        }
        if (destination === 5) { navigate("Review"); if (!receipt) setVersion(played - 1); }
        if (destination === 6) openReview(played - 1);
      }} />}
    {(panel === "reset" || panel === "replay") && <Dialog title={panel === "replay" ? "Replay demo?" : resetLabel + "?"} close={close}>
      <p>Restore the seven original tasks and clear meetings, proposals, receipts and your project edits. Your {playground ? "guided demo" : "playground"} stays separate.</p>
      {warning}
      <footer><button onClick={close}>Cancel</button>
        <button className="primary" disabled={locked} onClick={() => send({ action: "reset" })}>{panel === "replay" ? "Replay demo" : resetLabel}</button>
      </footer>
    </Dialog>}
    {panel === "project" && <Dialog title={project.name} close={close}>
      <p>{members.length} members · {tasks.length} tasks · Toronto</p>
      <p>{milestone.name} · {shortDate(milestone.target)}, 2026</p>
      <footer><button onClick={() => setPanel("reset")}><RotateCcw />{resetLabel}</button>
        <button className="primary" onClick={() => { navigate("Overview"); close(); }}>View overview</button></footer>
    </Dialog>}
    {panel === "about" && <Dialog title="Independent concept for Sumnote" close={close}>
      <p>Explore a sample project for the November 2026 Black Friday launch. Open a card to edit its details or drag it between columns to change its status.</p>
      <p>{playground ? "Try a scripted scenario or extract a decision from a short transcript. Your playground board is separate from the guided demo." :
        "Play the two sample meetings to compare proposed changes in Review. The board only shows saved tasks. Your progress is saved for this browser."}</p>
      <footer><button className="primary" onClick={close}>Got it</button></footer>
    </Dialog>}
  </div>;
}
