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
import "./meetings.css";

type Panel = "reset" | "filters" | "about" | "project";
const tabs = { Overview: LayoutDashboard, Tasks: ListChecks, Transcripts: FileAudio, Review: Inbox, Team: Users };
type Tab = keyof typeof tabs;

export function Workspace() {
  const [project, setProject] = useState<Project>();
  const [active, setActive] = useState<Task>();
  const [panel, setPanel] = useState<Panel>();
  const [tab, setTab] = useState<Tab>("Tasks");
  const [playback, setPlayback] = useState<Playback>();
  const [version, setVersion] = useState<number>();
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
    setTab(destination);
    setPlayback(undefined);
    setVersion(undefined);
    setExpanded(false);
  }

  function play(meeting: MeetingId) {
    navigate("Transcripts");
    setPlayback({ meeting });
  }

  function openReview(index: number) {
    navigate("Review");
    setVersion(index);
  }

  function showSource(source: Source) {
    navigate("Transcripts");
    setPlayback({ meeting: source.meeting, turn: source.turn, returnVersion: version });
  }

  async function load() {
    setError("");
    try {
      const response = await fetch("/api/project", { cache: "no-store" });
      if (!response.ok) throw new Error();
      setProject(await response.json());
      setStale(false);
      setActive(undefined);
      setPanel(undefined);
      navigate("Tasks");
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
      if (panel || active || event.altKey || event.ctrlKey || event.metaKey) return;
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

  async function send(change: Change) {
    if (!project || pending.current || stale) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: project.revision, ...change }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) setStale(true);
        setError(data.error);
        return;
      }
      if (change.action === "reset") {
        navigate("Tasks");
        setList(false);
        clearFilters();
      } else if (change.action === "save" && !project.tasks.some(task => task.id === change.task.id)) {
        clearFilters();
      }
      setProject(data);
      if (change.action !== "completeMeeting") {
        setActive(undefined);
        setPanel(undefined);
      }
    } catch {
      setError("Couldn’t confirm this change. Reload to check the latest board.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const warning = (error || stale) && <div className="warning" role="alert">
    {error || "The board changed. Reload before editing."}
    <button onClick={load} type="button">Reload</button>
  </div>;
  if (!project) return <main className="loading">{warning || "Loading project…"}</main>;

  const { tasks, members, milestone } = project;
  const played = project.proposal?.versions.length ?? 0;
  const nextMeeting = meetingIds[played];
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
      <button onClick={() => setPanel("reset")} aria-label="Reset demo" title="Reset demo"><RotateCcw /><span>Reset demo</span></button>
      <button onClick={() => setPanel("about")} aria-label="About this demo" title="About this demo"><CircleHelp /><span>About this demo</span></button>
    </aside>
    <main>
      <header className="top">
        <nav aria-label="Project">
          {(Object.keys(tabs) as Tab[]).map(name => {
            const Icon = tabs[name];
            return <button key={name} aria-current={tab === name ? "page" : undefined} onClick={() => navigate(name)}>
              <Icon />{name}
              {name === "Review" && project.proposal && <span className="review-count">1</span>}
            </button>;
          })}
        </nav>
        <button className="project-toggle" onClick={() => setPanel("project")} aria-label={project.name}>
          <span className="bike"><Bike /></span><span>{project.name}</span><ChevronDown />
        </button>
      </header>
      <div className={playback ? "player-content" : "content"}>
        {!panel && !active && warning}
        {tab === "Transcripts" && <Transcripts project={project} playback={playback}
          play={play} back={() => setPlayback(undefined)} review={openReview}
          busy={busy} stale={stale} complete={meeting => send({ action: "completeMeeting", meeting })} />}
        {tab === "Review" && <Review project={project} version={version} select={setVersion}
          showSource={showSource} play={play}
          inspect={task => { navigate("Tasks"); clearFilters(); setActive(task); }} />}
        {tab === "Tasks" && <>
          <div className="board-guide">
            <button className="milestone" onClick={() => navigate("Overview")}>
              <span>Milestones&nbsp; 1</span><Flag />{milestone.name}<time>{shortDate(milestone.target)}</time><ChevronRight />
            </button>
            <MeetingAction next={nextMeeting} play={play} review={() => openReview(played - 1)} />
          </div>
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
                  {group.map(task => <button key={task.id} className={"card" + (active?.id === task.id ? " chosen" : "")}
                    draggable={!busy} onDragStart={event => event.dataTransfer.setData("text/plain", task.id)}
                    onDragEnd={() => setTarget(undefined)} onClick={() => setActive(task)}>
                    <span className="markers">
                      <PriorityIcon priority={task.priority} />
                      {task.predecessors.length > 0 && <span title="Has dependencies"><Link2 /></span>}
                    </span>
                    <span className={status === "Done" ? "finished" : ""}>{task.title}</span>
                    <time dateTime={dates.get(task.id)}>{shortDate(dates.get(task.id)!)}</time>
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
    {active && <TaskDrawer initial={active} project={project} key={active.id} busy={busy} stale={stale}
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
    {panel === "reset" && <Dialog title="Reset demo?" close={close}>
      <p>Restore the seven original tasks and clear meeting progress, pending proposals and your project edits.</p>
      {warning}
      <footer><button onClick={close}>Cancel</button>
        <button className="primary" disabled={busy || stale} onClick={() => send({ action: "reset" })}>Reset demo</button>
      </footer>
    </Dialog>}
    {panel === "project" && <Dialog title={project.name} close={close}>
      <p>{members.length} members · {tasks.length} tasks · Toronto</p>
      <p>{milestone.name} · {shortDate(milestone.target)}, 2026</p>
      <footer><button onClick={() => setPanel("reset")}><RotateCcw />Reset demo</button>
        <button className="primary" onClick={() => { setTab("Overview"); close(); }}>View overview</button></footer>
    </Dialog>}
    {panel === "about" && <Dialog title="Independent concept for Sumnote" close={close}>
      <p>Explore a sample project for the November 2026 Black Friday launch. Open a card to edit its details or drag it between columns to change its status.</p>
      <p>Play the two sample meetings to compare proposed changes in Review. The board only shows saved tasks. Your progress is saved for this browser.</p>
      <footer><button className="primary" onClick={close}>Got it</button></footer>
    </Dialog>}
  </div>;
}
