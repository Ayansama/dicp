import { useState } from "react";
import { Calendar, Check, Clock3, Flag, Link2, Pencil, Signal, UserRound } from "lucide-react";
import { finishDates, priorities, shortDate, statuses, usesDuration, type Project, type Task } from "@/lib/project";
import { Avatar, Dialog, PriorityIcon, StateIcon } from "./ui";
import { ScheduleError } from "@/lib/schedule";

type Props = {
  initial: Task;
  playground?: boolean;
  project: Project;
  busy: boolean;
  stale: boolean;
  error: React.ReactNode;
  close: () => void;
  save: (task: Task) => void;
};

export function TaskDrawer({ initial, project, busy, stale, error, close, save, playground }: Props) {
  const [draft, setDraft] = useState(initial);
  const [lastDuration, setLastDuration] = useState(initial.duration ?? 1);
  const creating = !project.tasks.some(task => task.id === draft.id);
  const member = project.members.find(person => person.id === draft.assignee)!;
  const dependsOn = project.tasks.filter(task => draft.predecessors.includes(task.id));
  const blocks = project.tasks.filter(task => task.predecessors.includes(draft.id));
  const validDuration = draft.duration !== null && Number.isInteger(draft.duration) && draft.duration >= 1 && draft.duration <= 60;
  const validDate = !!draft.due && draft.due >= "1900-01-01" && draft.due <= "9998-12-31";
  let issue = "";
  let forecast: Map<string, string>;
  try {
    forecast = finishDates(project.tasks.map(task =>
      task.id === draft.id && (validDuration || validDate) ? draft : task));
  } catch (error) {
    if (!(error instanceof ScheduleError)) throw error;
    issue = error.message;
    forecast = finishDates(project.tasks);
  }
  const links: [string, Task[]][] = [["Depends on", dependsOn], ["Required for", blocks]];
  const changed = creating || JSON.stringify(draft) !== JSON.stringify(initial);
  const canSave = changed && !!draft.title.trim() && (validDuration || validDate) && !busy && !stale && !issue;
  function field<K extends keyof Task>(key: K, value: Task[K]) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }

  function link(id: string, checked: boolean) {
    const predecessors = checked ? [...draft.predecessors, id] : draft.predecessors.filter(key => key !== id);
    if (usesDuration(draft.id, predecessors)) {
      setDraft({ ...draft, predecessors, due: null, duration: draft.duration ?? lastDuration });
    } else {
      if (validDuration && draft.duration !== null) setLastDuration(draft.duration);
      setDraft({ ...draft, predecessors, duration: null, due: draft.due ?? forecast.get(draft.id)! });
    }
  }

  const heading = <label className="title-edit">
    <input className="task-title" form="task-editor" aria-label="Task name" placeholder="Task name"
      value={draft.title} maxLength={120} required onChange={event => field("title", event.target.value)} />
    <Pencil />
  </label>;

  return <Dialog title={creating ? "New task" : initial.title} heading={heading} close={close} drawer>
    <form id="task-editor" onSubmit={event => {
      event.preventDefault();
      if (canSave) save(draft);
    }}>
      <div className="detail-tab"><span>Details</span></div>
      <div className="fields">
        <label className="row">
          <span><StateIcon status={draft.status} />Status</span>
          <span className="control"><StateIcon status={draft.status} />
            <select aria-label="Status" value={draft.status} onChange={event => field("status", event.target.value as Task["status"])}>
              {statuses.map(status => <option key={status}>{status}</option>)}
            </select>
          </span>
        </label>
        <label className="row">
          <span><Signal />Priority</span>
          <span className="control"><PriorityIcon priority={draft.priority} />
            <select aria-label="Priority" value={draft.priority} onChange={event => field("priority", event.target.value as Task["priority"])}>
              {priorities.map(priority => <option key={priority}>{priority}</option>)}
            </select>
          </span>
        </label>
        {draft.duration !== null ?
          <>
            <label className="row">
              <span><Clock3 />Duration</span>
              <span className="control">
                <input aria-label="Duration in working days" type="number" required min="1" max="60"
                  value={draft.duration || ""} onChange={event => field("duration", Number(event.target.value))} />
                working days
              </span>
            </label>
            <div className="row"><span><Calendar />Forecast</span>
              {validDuration
                ? shortDate(forecast.get(draft.id)!) : "Enter 1–60 days"}
            </div>
          </> :
          <label className="row"><span><Calendar />Due</span>
            <span className="control"><input type="date" required min="1900-01-01" max="9998-12-31"
              value={draft.due ?? ""} onChange={event => field("due", event.target.value)} /></span>
          </label>}
        <label className="row">
          <span><UserRound />Assignee</span>
          <span className="control"><Avatar member={member} />
            <select aria-label="Assignee" value={draft.assignee} onChange={event => field("assignee", event.target.value)}>
              {project.members.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </span>
        </label>
        {draft.id === project.milestone.taskId &&
          <div className="row"><span><Flag />Milestone</span>{project.milestone.name}</div>}
        <label className="caption" htmlFor="description">Description</label>
        <textarea id="description" placeholder="Add a description…" rows={3} maxLength={2000}
          value={draft.description} onChange={event => field("description", event.target.value)} />
        {playground && <fieldset className="dependencies">
          <legend className="caption">Depends on</legend>
          <p>{draft.duration !== null ? "Work starts after the last prerequisite finishes. Removing all links sets a fixed due date." :
            usesDuration(draft.id) ? "Choose a due date above. Adding a prerequisite switches back to working days." :
              "A blocker can delay the forecast past the due date."}</p>
          {project.tasks.filter(t => t.id !== draft.id).map(task => <label key={task.id}>
            <input type="checkbox" checked={draft.predecessors.includes(task.id)} onChange={event => link(task.id, event.target.checked)} />
            {task.title}<time>{shortDate(forecast.get(task.id)!)}</time>
          </label>)}
        </fieldset>}
        {links.map(([title, tasks]) => {
          if (playground && title === "Depends on") return null;
          if (!tasks.length) return null;
          return <section key={title}>
            <h3 className="caption">{title} · {tasks.length}</h3>
            {tasks.map(task => <div key={task.id} className="link-row">
              <Link2 />{task.title}<time>{shortDate(forecast.get(task.id)!)}</time>
            </div>)}
          </section>;
        })}
      </div>
      {error}
      {issue && <div className="warning" role="alert">{issue}</div>}
      <footer>
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
        <button type="submit" className="primary" disabled={!canSave}>
          <Check />{busy ? "Saving…" : creating ? "Create task" : "Save changes"}
        </button>
      </footer>
    </form>
  </Dialog>;
}
