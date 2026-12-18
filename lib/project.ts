import type { MeetingId, Proposal } from "./meetings";
import type { Choices } from "./review";
import { schedule } from "./schedule";
import type { Scenario } from "./scenarios";

export const statuses = ["To do", "In progress", "Done"] as const;
export const priorities = ["Low", "Medium", "High"] as const;
export type Status = (typeof statuses)[number];
export type Priority = (typeof priorities)[number];

export function usesDuration(id: string, predecessors?: string[]) {
  return ["mobile", "desktop", "deployment"].includes(id) && predecessors?.length !== 0;
}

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
  history?: Proposal[];
}

export type Change =
  | { action: "extract"; transcript: string }
  | { action: "scenario"; scenario: Scenario }
  | { action: "save"; task: Task }
  | { action: "completeMeeting"; meeting: MeetingId }
  | { action: "simulateEdit" | "skipToConflict" }
  | { action: "resolve"; proposalId: string; decision: "confirm" | "reject"; choices: Choices }
  | { action: "reset" };

// Labels without a year always refer to the fictional 2026 launch calendar.
function monthDay(date: string, weekday = false) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: weekday ? "short" : undefined,
    month: "short",
    day: "numeric",
  });
}

function yearSuffix(date: string) {
  return date.startsWith("2026-") ? "" : ", " + date.slice(0, 4);
}

export function shortDate(date: string, weekday = false) {
  return monthDay(date, weekday) + yearSuffix(date);
}

export function dateRange(start: string | null, finish: string) {
  if (!start || start === finish) return shortDate(finish);
  if (start.slice(0, 4) !== finish.slice(0, 4)) return shortDate(start) + "–" + shortDate(finish);
  const to = start.slice(0, 7) === finish.slice(0, 7) ? Number(finish.slice(-2)) : monthDay(finish);
  return monthDay(start) + "–" + to + yearSuffix(finish);
}

export function finishDates(tasks: Task[]) {
  return new Map(Array.from(schedule(tasks), ([id, row]) => [id, row.finish]));
}
