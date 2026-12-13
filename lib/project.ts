import type { MeetingId, Proposal } from "./meetings";

export const statuses = ["To do", "In progress", "Done"] as const;
export const priorities = ["Low", "Medium", "High"] as const;
export type Status = (typeof statuses)[number];
export type Priority = (typeof priorities)[number];

export interface Member {
  id: string;
  name: string;
  color: string;
}

export interface Task {
  id: string;
  title: string;
  status: Status;
  assignee: string;
  priority: Priority;
  description: string;
  due: string | null;
  duration: number | null;
  predecessors: string[];
}

export interface Project {
  name: string;
  seedVersion: number;
  revision: number;
  milestone: { name: string; target: string; taskId: string };
  members: Member[];
  tasks: Task[];
  proposal?: Proposal;
}

export type Change =
  | { action: "save"; task: Task }
  | { action: "completeMeeting"; meeting: MeetingId }
  | { action: "reset" };

export function shortDate(date: string) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

function addWorkdays(date: string, days: number) {
  const result = new Date(date + "T00:00:00Z");
  while (days > 0) {
    result.setUTCDate(result.getUTCDate() + 1);
    if (![0, 6].includes(result.getUTCDay())) days--;
  }
  return result.toISOString().slice(0, 10);
}

// Phase 1 dependencies are finish-to-start. Parallel work waits for the latest predecessor.
export function finishDates(tasks: Task[]) {
  const byId = new Map(tasks.map(task => [task.id, task]));
  const dates = new Map<string, string>();
  function finish(id: string): string {
    const known = dates.get(id);
    if (known) return known;
    const task = byId.get(id)!;
    const latest = task.predecessors.map(finish).sort().at(-1);
    const date = latest && task.duration ? addWorkdays(latest, task.duration) : task.due!;
    dates.set(id, date);
    return date;
  }
  tasks.forEach(task => finish(task.id));
  return dates;
}
