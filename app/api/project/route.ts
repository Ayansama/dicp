import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createProject, findProject, guidedCookie, hasProgress, replaceProject, visitorId } from "@/lib/database";
import { priorities, statuses, usesDuration, type Project } from "@/lib/project";
import { seed } from "@/lib/seed";
import { meetingIds, recordMeeting } from "@/lib/meetings";
import { fields, resolve, simulateEdit } from "@/lib/review";
import { schedule, ScheduleError } from "@/lib/schedule";
import { extract, InputIssue, loadScenario, ProviderIssue, stage } from "@/lib/extraction";
import { scenarioIds } from "@/lib/scenarios";

function session(request: NextRequest) {
  const playground = request.nextUrl.searchParams.get("mode") === "playground";
  const cookie = playground ? "halden-playground" : guidedCookie;
  const prefix = playground ? "playground:" : "";
  const token = request.cookies.get(cookie)?.value;
  const visitor = visitorId(token, prefix);
  return { playground, cookie, prefix, visitor };
}
const taskInput = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000),
  priority: z.enum(priorities),
  assignee: z.string(),
  status: z.enum(statuses),
  due: z.iso.date().min(10).refine(date => date >= "1900-01-01" && date <= "9998-12-31").nullable(),
  duration: z.int().min(1).max(60).nullable(),
  predecessors: z.array(z.string()).max(20),
});
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("openReview") }),
  z.object({ action: z.literal("scenario"), revision: z.int().nonnegative(), scenario: z.enum(scenarioIds) }),
  z.object({ action: z.literal("extract"), revision: z.int().nonnegative(), transcript: z.string().trim().min(1).max(4000) }),
  z.object({ action: z.enum(["simulateEdit", "skipToConflict"]), revision: z.int().nonnegative() }),
  z.object({
    action: z.literal("resolve"), revision: z.int().nonnegative(),
    proposalId: z.string().min(1).max(64), decision: z.enum(["confirm", "reject"]),
    choices: z.partialRecord(z.enum(fields), z.enum(["proposal", "board"])),
  }),
  z.object({ action: z.literal("completeMeeting"), revision: z.int().nonnegative(), meeting: z.enum(meetingIds) }),
  z.object({ action: z.literal("reset"), revision: z.int().nonnegative() }),
  z.object({ action: z.literal("save"), revision: z.int().nonnegative(), task: taskInput }),
]);

function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

async function openProject(request: NextRequest, direct = false) {
  const { cookie, prefix, visitor } = session(request);
  const existing = await findProject(visitor);
  let project = existing ?? seed();
  if (direct && !hasProgress(project)) {
    const issue = advanceToConflict(project);
    if (issue) return error(issue);
    project.revision++;
    // Never overwrite a save that raced with the shared link.
    if (visitor && existing && !(await replaceProject(visitor, project))) {
      const latest = await findProject(visitor);
      if (!latest) return error("The project is no longer available. Reload to continue.", 409);
      project = latest;
    }
  }
  const token = crypto.randomUUID();
  if (!existing) await createProject(prefix + token, project);
  const response = NextResponse.json(project, {
    headers: { "Cache-Control": "private, no-store" },
  });
  if (!existing) {
    response.cookies.set(cookie, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });
  }
  return response;
}

export function GET(request: NextRequest) {
  return openProject(request);
}

function advanceToConflict(project: Project) {
  for (const meeting of meetingIds.slice(project.proposal?.versions.length ?? 0)) {
    project.proposal = recordMeeting(project, meeting);
  }
  return simulateEdit(project);
}

export async function POST(request: NextRequest) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return error("Expected a JSON request.", 415);
  }
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Check the submitted details and try again.");
  const command = parsed.data;
  const { playground, visitor } = session(request);
  if (command.action === "openReview") {
    return playground ? error("Invalid workspace action.") : openProject(request, true);
  }
  if ((playground && ["completeMeeting", "skipToConflict", "simulateEdit"].includes(command.action)) ||
    (!playground && ["scenario", "extract"].includes(command.action))) return error("Invalid workspace action.");
  const project = await findProject(visitor);
  const replay = (saved: NonNullable<typeof project>) =>
    NextResponse.json(saved, { headers: { "X-Review-Replayed": "true" } });
  const conflict = async () => {
    const latest = await findProject(visitor);
    if (command.action === "resolve" && latest?.proposal?.id === command.proposalId && latest.proposal.receipt) {
      return replay(latest);
    }
    return NextResponse.json({
      error: "The board changed in another tab. Reload the latest board to continue.", project: latest,
    }, { status: 409 });
  };
  if (!visitor || !project) return conflict();
  if (command.action === "resolve") {
    if (project.proposal?.id !== command.proposalId) return conflict();
    if (project.proposal.receipt) return replay(project);
  }
  if (command.action === "completeMeeting" &&
      project.proposal?.versions.some(version => version.meeting === command.meeting)) {
    return NextResponse.json(project);
  }
  if (project.revision !== command.revision) return conflict();

  const next = command.action === "reset" || command.action === "scenario" ? seed(project.revision + 1) : project;
  if (command.action === "scenario") loadScenario(next, command.scenario);
  if (command.action === "extract") {
    if (project.proposal?.status === "pending") {
      if (!project.proposal.sample && project.proposal.transcript === command.transcript) return NextResponse.json(project);
      return error("Review the pending changes before submitting another transcript.");
    }
    try {
      const proposal = await extract(project, command.transcript);
      stage(next, proposal);
      next.revision++;
    } catch (issue) {
      if (issue instanceof InputIssue) return error(issue.message, 422);
      if (issue instanceof ProviderIssue) return error(issue.message, 503);
      return error("Extraction failed. Please retry.", 503);
    }
  }
  if (command.action === "resolve") {
    const issue = resolve(next, command.decision, command.choices);
    if (issue) return error(issue);
    next.revision++;
  }
  if (command.action === "simulateEdit" || command.action === "skipToConflict") {
    if (next.proposal?.edits?.some(edit => edit.actor === "Alex")) return NextResponse.json(next);
    const issue = command.action === "skipToConflict" ? advanceToConflict(next) : simulateEdit(next);
    if (issue) return error(issue);
    next.revision++;
  }
  if (command.action === "completeMeeting") {
    const proposal = recordMeeting(project, command.meeting);
    if (!proposal) return error("Play Checkout Handover first.");
    next.proposal = proposal;
    next.revision++;
  }
  if (command.action === "save") {
    const { task } = command;
    const previous = project.tasks.find(item => item.id === task.id);
    if (!project.members.some(person => person.id === task.assignee)) return error("Choose a team member.");
    if (!previous && !z.uuid().safeParse(task.id).success) return error("Invalid new task ID.");
    const predecessors = [...new Set(task.predecessors)];
    if (predecessors.length !== task.predecessors.length) return error("Remove duplicate dependencies.");
    const scheduled = playground ? usesDuration(task.id, predecessors) : previous?.duration != null;
    if (scheduled && project.proposal?.status === "pending" && project.proposal.taskId === task.id &&
      project.proposal.versions.at(-1)?.changes.due) return error("Resolve the pending due date before switching to duration scheduling.");
    if ((task.due === null) !== scheduled || (task.duration !== null) !== scheduled) {
      return error(scheduled ? "Enter the duration in working days." : "Choose a due date.");
    }
    if (JSON.stringify(previous?.predecessors ?? []) !== JSON.stringify(predecessors)) {
      try {
        schedule([...project.tasks.filter(item => item.id !== task.id), task]);
      } catch (issue) {
        if (issue instanceof ScheduleError) return error(issue.message);
        throw issue;
      }
      if (!playground) return error("Dependency changes need a reviewed proposal.");
    }
    const proposal = next.proposal;
    if (previous?.due && task.due && proposal?.status === "pending" && proposal.taskId === task.id && previous.due !== task.due) {
      (proposal.edits ??= []).push({
        actor: "Demo reviewer", date: new Date().toISOString().slice(0, 10), from: previous.due!, to: task.due!,
      });
    }
    if (previous) Object.assign(previous, task, { predecessors });
    else next.tasks.push({ ...task, predecessors });
    next.revision++;
  }
  if (!(await replaceProject(visitor, next))) return conflict();
  return NextResponse.json(next);
}
