import { useLayoutEffect, useRef, type ReactNode } from "react";
import { CheckCircle2, Circle, CircleDashed, SignalHigh, SignalLow, SignalMedium, X } from "lucide-react";
import type { Member, Priority, Status } from "@/lib/project";

export function Avatar({ member }: { member: Member }) {
  return <span className={"avatar " + member.color} title={member.name} aria-label={member.name}>
    {member.name[0]}
  </span>;
}

export function StateIcon({ status }: { status: Status }) {
  if (status === "Done") return <CheckCircle2 className="done" />;
  if (status === "In progress") return <CircleDashed className="progress" />;
  return <Circle className="todo" />;
}

export function PriorityIcon({ priority }: { priority: Priority }) {
  const Icon = { Low: SignalLow, Medium: SignalMedium, High: SignalHigh }[priority];
  return <span className={"priority " + priority} title={priority + " priority"} aria-label={priority + " priority"}>
    <Icon />
  </span>;
}

export function Dialog({ title, close, children, drawer = false, heading, companion }: {
  title: string;
  heading?: ReactNode;
  companion?: ReactNode;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Close before React removes the element so the browser can restore the opener.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    if (dialog.querySelector<HTMLInputElement>(".task-title")?.value) {
      dialog.querySelector<HTMLButtonElement>("header button")?.focus({ preventScroll: true });
    }
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-label={title} className={companion ? "drawer with-preview" : drawer ? "drawer" : "popup"}
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === ref.current) close(); }}>
    <div className="dialog-body">
      <header>
        {heading ?? <h2>{title}</h2>}
        <button type="button" className="icon" aria-label="Close" onClick={close}><X /></button>
      </header>
      {children}
    </div>
    {companion}
  </dialog>;
}
