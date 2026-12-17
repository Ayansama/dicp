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

export function shortDate(date: string) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

export function finishDates(tasks: Task[]) {
  return new Map(Array.from(schedule(tasks), ([id, row]) => [id, row.finish]));
}
