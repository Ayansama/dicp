import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createProject, findProject, replaceProject } from "@/lib/database";
import { priorities, statuses } from "@/lib/project";
import { seed } from "@/lib/seed";
import { meetingIds, recordMeeting } from "@/lib/meetings";

const cookie = "halden-visitor";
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
  z.object({ action: z.literal("completeMeeting"), revision: z.int().nonnegative(), meeting: z.enum(meetingIds) }),
  z.object({ action: z.literal("reset"), revision: z.int().nonnegative() }),
  z.object({ action: z.literal("save"), revision: z.int().nonnegative(), task: taskInput }),
]);

function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function GET(request: NextRequest) {
  const existing = findProject(request.cookies.get(cookie)?.value);
  const token = crypto.randomUUID();
  const response = NextResponse.json(existing ?? createProject(token), {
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

export async function POST(request: NextRequest) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return error("Expected a JSON request.", 415);
  }
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Check the title, date and task details.");
  const command = parsed.data;
  const visitor = request.cookies.get(cookie)?.value;
  const project = findProject(visitor);
  const conflict = () => error("The board changed in another tab. Reload the latest board to continue.", 409);
  if (!visitor || !project) return conflict();
  if (command.action === "completeMeeting" &&
      project.proposal?.versions.some(version => version.meeting === command.meeting)) {
    return NextResponse.json(project);
  }
  if (project.revision !== command.revision) return conflict();

  const next = command.action === "reset" ? seed(project.revision + 1) : project;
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
    // Dependencies are seeded in Phase 1. Accept only the scheduling inputs for that task.
    const predecessors = previous?.predecessors ?? [];
    const scheduled = predecessors.length > 0;
    if ((task.due === null) !== scheduled || (task.duration !== null) !== scheduled) {
      return error(scheduled ? "Enter the duration in working days." : "Choose a due date.");
    }
    if (previous) Object.assign(previous, task, { predecessors });
    else next.tasks.push({ ...task, predecessors });
    next.revision++;
  }
  if (!replaceProject(visitor, next)) return conflict();
  return NextResponse.json(next);
}
