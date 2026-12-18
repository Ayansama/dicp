import type { Project, Task } from "./project";

export interface ScheduledTask {
  id: string;
  title: string;
  predecessors: string[];
  due: string | null;
  duration: number | null;
  start: string | null;
  finish: string;
}
export interface Forecast {
  target: string;
  milestone: string;
  deployment: string;
  margin: number;
  rows: ScheduledTask[];
}

const day = 86_400_000;
const midnight = (date: string) => Date.parse(date + "T00:00:00Z");
export const daysBetween = (from: string, to: string) => (midnight(to) - midnight(from)) / day;
export const calendarDay = (from: string, offset: number) =>
  new Date(midnight(from) + offset * day).toISOString().slice(0, 10);
export const weekend = (date: string) => [0, 6].includes(new Date(midnight(date)).getUTCDay());

// Each column ends on its label. Anchor the grid to the launch marker so
// dates after the deadline never share the highlighted column with it.
export function timelineScale(first: string, last: string, target: string) {
  const step = Math.ceil((daysBetween(first, last) + 1) / 42);
  const bucket = (date: string) => Math.ceil(daysBetween(target, date) / step);
  const start = bucket(first);
  const position = (date: string) => bucket(date) - start;
  const columns = position(last) + 1;
  const days = Array.from({ length: columns }, (_, i) =>
    i === columns - 1 ? last : calendarDay(target, (start + i) * step));
  return { columns, days, position, step };
}

function after(date: string, duration: number) {
  while (duration > 0) {
    date = calendarDay(date, 1);
    if (!weekend(date)) duration--;
  }
  return date;
}

// Exclude the earlier date and include the later one. Skip full weeks in constant time.
export function workingMargin(finish: string, target: string): number {
  if (finish > target) return -workingMargin(target, finish) || 0;
  const days = daysBetween(finish, target);
  let count = Math.floor(days / 7) * 5;
  for (let i = 1; i <= days % 7; i++) if (!weekend(calendarDay(finish, i))) count++;
  return count;
}

export class ScheduleError extends Error {}

export function schedule(tasks: Task[]) {
  const byId = new Map(tasks.map(task => [task.id, task]));
  const result = new Map<string, ScheduledTask>();
  const path: string[] = [];
  function visit(id: string): ScheduledTask {
    const known = result.get(id);
    if (known) return known;
    const task = byId.get(id);
    if (!task) throw new ScheduleError("Missing dependency " + id + ".");
    const cycle = path.indexOf(id);
    if (cycle >= 0) {
      const loop = [...path.slice(cycle), id].map(key => byId.get(key)!.title);
      throw new ScheduleError("Circular dependency · " + loop.join(" → "));
    }
    path.push(id);
    const latest = task.predecessors.map(key => visit(key).finish).sort().at(-1);
    path.pop();

    const { title, predecessors, due, duration } = task;
    if (!due && (!latest || !duration)) throw new ScheduleError("Check the dates for " + title + ".");
    // Dated milestones can finish on the blocker date. Duration work starts the next workday.
    const start = latest && duration ? after(latest, 1) : null;
    const finish = start && duration ? after(start, duration - 1)
      : latest && latest > due! ? latest : due!;
    const row = { id, title, predecessors: [...predecessors], due, duration, start, finish };
    result.set(id, row);
    return row;
  }
  tasks.forEach(task => visit(task.id));
  return result;
}

export function forecast(project: Project, replacement?: Task): Forecast {
  const tasks = project.tasks.map(task => task.id === replacement?.id ? replacement : task);
  const planned = schedule(tasks);
  const { taskId, target, name } = project.milestone;
  const deployment = planned.get(taskId)!.finish;
  // Include the payment check even before its proposed link has been accepted.
  const involved = new Set<string>();
  function include(id: string) {
    if (involved.has(id)) return;
    involved.add(id);
    planned.get(id)!.predecessors.forEach(include);
  }
  include("stripe");
  include("checkout");
  if (replacement) include(replacement.id);
  include(taskId);
  const rows = Array.from(planned.values()).filter(row => involved.has(row.id));
  return { target, milestone: name, deployment, margin: workingMargin(deployment, target), rows };
}
