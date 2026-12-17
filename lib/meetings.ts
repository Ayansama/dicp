import type { Priority, Project, Task } from "./project";
import type { Receipt } from "./review";

export const meetingIds = ["handover", "black-friday"] as const;
export type MeetingId = (typeof meetingIds)[number];

export type Source = {
  meeting: MeetingId;
  turn: number;
} | { meeting: "transcript"; quote: string };

type Decision<T = string> = Source & { value: T };
export interface Decisions {
  assignee?: Decision;
  due?: Decision;
  priority?: Decision<Priority>;
  addBlocker?: Decision;
}

export interface Proposal {
  id: string;
  taskId: string;
  status: "pending" | "confirmed" | "rejected" | "already-applied";
  receipt?: Receipt;
  edits?: { actor: string; date: string; from: string; to: string; note?: string }[];
  base: Task;
  transcript?: string;
  sample?: string;
  versions: { meeting: MeetingId | "transcript"; changes: Decisions }[];
}

interface Meeting {
  title: string;
  date: string;
  summary: string;
  turns: { speaker: string; time: string; text: string }[];
}

// These scripted transcripts and decisions are shared by the player and the review history.
export const meetings: Record<MeetingId, Meeting> = {
  handover: {
    title: "Checkout Handover",
    date: "2026-11-09",
    summary: "Giacomo will be away next week. Sofi can take over checkout if the deadline moves from November 20 to November 27.",
    turns: [
      { speaker: "giacomo", time: "0:04", text: "I’ll be in Milan all next week. I won’t be able to finish the checkout page." },
      { speaker: "sofi", time: "0:15", text: "How much is left after the payment form?" },
      { speaker: "giacomo", time: "0:22", text: "Shipping options and order confirmation. Sofi, can you take checkout?" },
      { speaker: "sofi", time: "0:28", text: "Yes, I’ll take it. I can own checkout while you’re away." },
      { speaker: "sofi", time: "0:32", text: "I can finish it by Friday the 27th." },
      { speaker: "giacomo", time: "0:37", text: "Let’s move checkout to Friday the 27th, then. It’s yours." },
    ],
  },
  "black-friday": {
    title: "Black Friday timeline",
    date: "2026-11-16",
    summary: "Checkout moves forward to November 23 so the team has time to test before launch. It takes high priority and depends on Stripe verification.",
    turns: [
      { speaker: "giacomo", time: "0:03", text: "Black Friday is the 27th. We need time to test the checkout flow before launch." },
      { speaker: "sofi", time: "0:11", text: "I can get the page ready earlier if we clear the payment checks." },
      { speaker: "giacomo", time: "0:17", text: "Bring checkout forward to Monday the 23rd." },
      { speaker: "giacomo", time: "0:22", text: "Make it high priority so QA can start on Tuesday." },
      { speaker: "sofi", time: "0:30", text: "We need Stripe verification first. Checkout is blocked until that’s complete." },
    ],
  },
};

const handover: Decisions = {
  assignee: { value: "sofi", meeting: "handover", turn: 3 },
  due: { value: "2026-11-27", meeting: "handover", turn: 5 },
};

const blackFriday: Omit<Decisions, "assignee"> = {
  due: { value: "2026-11-23", meeting: "black-friday", turn: 2 },
  priority: { value: "High", meeting: "black-friday", turn: 3 },
  addBlocker: { value: "stripe", meeting: "black-friday", turn: 4 },
};

export function recordMeeting(project: Project, meeting: MeetingId): Proposal | undefined {
  if (meeting === "handover") {
    const task = project.tasks.find(item => item.id === "checkout");
    if (!task) return;
    return {
      id: crypto.randomUUID(),
      taskId: task.id,
      status: "pending",
      base: structuredClone(task),
      versions: [{ meeting, changes: handover }],
    };
  }

  const pending = project.proposal;
  if (!pending) return;
  const previous = pending.versions.at(-1)!;
  const changes = { ...previous.changes, ...blackFriday };
  return { ...pending, versions: [...pending.versions, { meeting, changes }] };
}

export function meetingLabel(id: MeetingId) {
  return id === "handover" ? "Play first meeting" : "Play second meeting";
}

export function meetingDate(id: MeetingId) {
  return id === "handover" ? "Mon, Nov 9" : "Mon, Nov 16";
}
