import type { Proposal, Source } from "./meetings";
import { usesDuration, type Project, type Task } from "./project";
import { forecast, ScheduleError, type Forecast } from "./schedule";

export const fields = ["assignee", "priority", "addBlocker", "due"] as const;
export type Field = typeof fields[number];
export type Choice = "board" | "proposal";
export type Choices = Partial<Record<Field, Choice>>;
export interface Receipt {
  proposalId: string;
  reviewer: string;
  at: string;
  reviewedRevision: number;
  outcome: Exclude<Proposal["status"], "pending">;
  choices: Choices;
  before: Task;
  after: Task;
  blockerTitle?: string;
  forecast?: Forecast; // Receipts saved before Phase 4 have no historical schedule.
}

export interface Comparison {
  field: Field;
  original: string;
  current: string;
  proposed: string;
  source: Source;
  state: "applied" | "unchanged" | "ready" | "conflict";
}

export function compare(proposal: Proposal, task: Task): Comparison[] {
  const changes = proposal.versions.at(-1)!.changes;
  const result: Comparison[] = [];
  for (const field of fields) {
    const source = changes[field];
    if (!source) continue;
    const proposed = source.value;
    // Compare only this edge's membership. Other blockers are independent.
    const read = (item: Task) => field === "addBlocker"
      ? (item.predecessors.includes(proposed) ? proposed : "")
      : item[field]!;
    const original = read(proposal.base);
    const current = read(task);
    const state = current === proposed ? "applied"
      : field === "addBlocker" && original === proposed ? "conflict"
      : original === proposed ? "unchanged"
      : original === current ? "ready" : "conflict";
    result.push({ field, original, current, proposed, state, source });
  }
  return result;
}

export function selected(row: Comparison, choices: Choices) {
  if (row.state === "applied" || row.state === "unchanged") return "board";
  return choices[row.field] ?? (row.state === "ready" ? "proposal" : undefined);
}

function applyChoices(task: Task, proposal: Proposal, choices: Choices) {
  const changes = proposal.versions.at(-1)!.changes;
  const result = { ...task };
  if (choices.assignee === "proposal") result.assignee = changes.assignee!.value;
  if (choices.priority === "proposal") result.priority = changes.priority!.value;
  if (choices.due === "proposal") result.due = changes.due!.value;
  if (choices.addBlocker === "proposal") {
    result.predecessors = [...new Set([...task.predecessors, changes.addBlocker!.value])];
    if (result.due && usesDuration(result.id, result.predecessors)) {
      throw new ScheduleError("Add the first prerequisite in Tasks so you can set the working days.");
    }
  }
  return result;
}

export function preview(project: Project, task: Task, rows: Comparison[], draft: Choices) {
  const choices: Choices = {};
  for (const row of rows) choices[row.field] = selected(row, draft);
  const current = rows.some(row => row.field === "due" && !choices.due);
  try {
    const proposed = current ? task : applyChoices(task, project.proposal!, choices);
    return { current, plan: forecast(project, proposed) };
  } catch (error) {
    if (error instanceof ScheduleError) return { current, error: error.message };
    throw error;
  }
}

export function simulateEdit(project: Project) {
  const proposal = project.proposal;
  if (!proposal || proposal.status !== "pending" || proposal.versions.length !== 2) {
    return "Play both meetings before simulating Alex’s edit.";
  }
  const task = project.tasks.find(item => item.id === proposal.taskId)!;
  (proposal.edits ??= []).push({
    actor: "Alex", date: "2026-11-17", from: task.due!, to: "2026-11-25",
    note: "Sofi needs two more days for mobile fixes.",
  });
  task.due = "2026-11-25";
}

// Build the next snapshot in memory. The revision-checked database write commits it all at once.
export function resolve(project: Project, decision: "confirm" | "reject", choices: Choices) {
  const proposal = project.proposal!;
  if (proposal.status !== "pending" || (!proposal.transcript && proposal.versions.length !== 2)) {
    return "Review the latest update after both meetings.";
  }
  const task = project.tasks.find(item => item.id === proposal.taskId)!;
  const rows = compare(proposal, task);
  const before = structuredClone(task);
  const accepted: Choices = {};
  let outcome: Receipt["outcome"] = "rejected";
  if (decision === "confirm") {
    for (const row of rows) {
      if (row.state === "conflict" && !choices[row.field]) return "Choose a value for each conflict.";
      if (row.state === "ready" && !choices[row.field]) return "Review each proposed change before confirming.";
      if (selected(row, choices) !== "proposal" && choices[row.field] === "proposal") {
        return "Review the latest values before confirming.";
      }
      accepted[row.field] = selected(row, choices);
    }
    outcome = rows.every(row => row.state === "applied") ? "already-applied" : "confirmed";
  }
  let after: Task;
  let plan: Forecast;
  try {
    after = applyChoices(task, proposal, accepted);
    plan = forecast(project, after);
  } catch (error) {
    if (error instanceof ScheduleError) return error.message;
    throw error;
  }
  if (outcome === "confirmed") Object.assign(task, after);
  proposal.status = outcome;
  proposal.receipt = {
    proposalId: proposal.id, reviewer: "Demo reviewer", at: new Date().toISOString(),
    reviewedRevision: project.revision, outcome, choices: accepted,
    before, after: structuredClone(task), forecast: plan,
    blockerTitle: project.tasks.find(item => item.id === proposal.versions.at(-1)!.changes.addBlocker?.value)?.title,
  };
}

export function refreshReview(previous: Project, latest: Project, draft: Choices) {
  const choices = { ...draft };
  const changed: string[] = [];
  for (const task of latest.tasks) {
    const prior = previous.tasks.find(t => t.id === task.id);
    if (!prior) changed.push(task.title);
    else if (prior.duration !== task.duration) {
      const detail = task.duration === null ? `fixed due date (${task.due})`
        : `duration (${task.duration} ${task.duration === 1 ? "day" : "days"})`;
      changed.push(task.title + " " + detail);
    }
    else {
      const labels = {
        due: "due date", assignee: "assignee", priority: "priority",
        title: "title", description: "description", status: "status",
      };
      const keys = Object.keys(labels) as (keyof typeof labels)[];
      const details = keys.filter(key => prior[key] !== task[key]).map(key => labels[key]);
      if (details.length) changed.push(task.title + " " + details.join(", "));
      if (prior.predecessors.join() !== task.predecessors.join()) changed.push(task.title + " dependencies");
    }
    if (task.id === latest.proposal?.taskId && prior) {
      const old = compare(previous.proposal!, prior);
      for (const row of compare(latest.proposal, task)) {
        const was = old.find(item => item.field === row.field);
        if (was?.current !== row.current || was.proposed !== row.proposed) delete choices[row.field];
      }
    }
  }
  return { choices, message: (changed.length ? changed.join(", ") : "The proposal") +
    " changed in another tab. Review the latest values before deciding." };
}
