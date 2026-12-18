import { useState } from "react";
import { CalendarDays, CheckCircle2, Flag, Link2, TriangleAlert } from "lucide-react";
import { dateRange, shortDate } from "@/lib/project";
import { calendarDay, timelineScale, weekend, type Forecast, type ScheduledTask } from "@/lib/schedule";
import "./timeline.css";

function marginLabel(margin: number) {
  if (!margin) return "On target";
  const count = Math.abs(margin);
  return count + " working " + (count === 1 ? "day " : "days ") + (margin > 0 ? "spare" : "late");
}

export function ForecastSummary({ plan, mode }: { plan: Forecast; mode: string }) {
  const { deployment, target, milestone, margin, rows } = plan;
  const late = deployment > target;
  const checkout = rows.find(row => row.id === "checkout")!;
  const blocker = rows.find(row => checkout.predecessors.includes(row.id) && row.finish === checkout.finish);
  return <div className="forecast" role="status" aria-live="polite" aria-atomic="true">
    <div className="forecast-mode"><span><CalendarDays />{mode}</span>
      <span><Flag />{milestone} · {shortDate(target)}</span>
    </div>
    <div className="forecast-result">
      Deploy {shortDate(deployment, true)}
      <span className={late ? "behind" : ""}>
        {late ? <TriangleAlert /> : <CheckCircle2 />}{late && !margin ? "After target" : marginLabel(margin)}
      </span>
    </div>
    {checkout.due && checkout.finish > checkout.due && blocker &&
      <p>Due {shortDate(checkout.due)}. {blocker.title} delays checkout until {shortDate(checkout.finish)}.</p>}
  </div>;
}

function rowName(task: ScheduledTask) {
  if (task.id === "stripe" && task.title === "Stripe Account Verification") return "Stripe";
  if (task.id === "checkout" && task.title === "Checkout Page") return "Checkout";
  return task.title;
}

// Use day units for both bars and connectors so the grid never moves with the selection.
export function Timeline({ plan, expand }: { plan: Forecast; expand?: boolean }) {
  const [pinned, setPinned] = useState("deployment");
  const [hover, setHover] = useState<string>();
  const { rows, target } = plan;
  const range = [calendarDay(target, -7), calendarDay(target, 3)];
  if (expand) rows.forEach(row => range.push(row.start ?? row.finish, row.finish));
  range.sort();
  const first = range[0];
  const { columns, days, position, step } = timelineScale(first, range.at(-1)!, target);
  const pct = (cells: number) => 100 * cells / columns + "%";
  const dayClass = (date: string) => position(date) === position(target) ? "target" : step === 1 && weekend(date) ? "weekend" : "";
  const active = rows.find(row => row.id === (hover ?? pinned)) ?? rows.at(-1)!;
  const tracks = rows.map((row, index) => {
    const from = position(row.start ?? row.finish);
    const to = position(row.finish);
    const outside = to < 0 ? "before" : from >= columns ? "after" : "";
    const left = Math.max(0, from) + (row.start ? .12 : .5);
    const right = Math.min(columns - 1, to) + (row.start ? .88 : .5);
    return { row, label: dateRange(row.start, row.finish), left, right, outside, y: index * 36 + 18 };
  });
  const links = active.predecessors.map(id => rowName(rows.find(row => row.id === id)!));
  const dependents = rows.filter(row => row.predecessors.includes(active.id));
  const list = new Intl.ListFormat("en");
  const info = links.length ? "Depends on " + list.format(links)
    : dependents.length ? "Blocks " + list.format(dependents.map(rowName)) : "No prerequisites";
  const minWidth = `calc(var(--key) + ${columns * (step === 1 ? 22 : 54)}px)`;

  return <section className="timeline" aria-label="Dependency timeline">
    <div className="calendar-scroll">
      <div className="calendar" style={{ minWidth }} data-long-dates={tracks.some(track => track.label.length > 12)}>
        <div className="axis" aria-hidden="true" style={{ gridTemplateColumns: "var(--key) repeat(" + columns + ", minmax(0, 1fr))" }}>
          <span>{shortDate(first).split(" ")[0]} {first.slice(0, 4)}</span>
          {days.map(date => <span key={date} className={dayClass(date)}>
            {step > 1 || date.endsWith("-01") ? shortDate(date) : Number(date.slice(-2))}
            {dayClass(date) === "target" && <i />}
          </span>)}
        </div>
        <div className="tracks">
          <div className="plot" aria-hidden="true" style={{ gridTemplateColumns: "repeat(" + columns + ", 1fr)" }}>
            {days.map(date => <div key={date} className={dayClass(date)} />)}
            <svg className="wires" viewBox={"0 0 " + columns * 100 + " " + rows.length * 36} preserveAspectRatio="none">
              {tracks.flatMap(to => to.row.predecessors.map(id => {
                const from = tracks.find(track => track.row.id === id);
                if (!from || from.outside || to.outside) return null;
                const a = from.right * 100;
                const b = to.left * 100;
                const bend = to.row.start ? b - 12 : a;
                return <path key={id + to.row.id} data-from={id} data-to={to.row.id}
                  vectorEffect="non-scaling-stroke" d={["M", a, from.y, "H", bend, "V", to.y, "H", b].join(" ")} />;
              }))}
            </svg>
          </div>
          {tracks.map(({ row, label, left, right, outside }) => {
            const selected = active.id === row.id;
            return <button key={row.id} type="button" className="track" data-task={row.id}
              aria-pressed={pinned === row.id} data-active={selected}
              onClick={() => setPinned(row.id)} onFocus={() => { setHover(undefined); setPinned(row.id); }}
              onMouseEnter={() => setHover(row.id)} onMouseLeave={() => setHover(undefined)}>
              <span className="track-label"><strong>{rowName(row)}</strong><time>{label}</time></span>
              <span className="interval" aria-hidden="true">
                {outside ? <span className={"off-axis " + outside}>{outside === "before" ? "←" : "→"} {label}</span> :
                  <span className={row.start ? "bar" : "point"} style={{ left: pct(left), width: row.start ? pct(right - left) : undefined }}>
                    {row.duration && <b>{row.duration}d</b>}
                  </span>}
              </span>
            </button>;
          })}
        </div>
      </div>
    </div>
    <div className="track-info" aria-live="polite">
      <Link2 /><span><strong>{active.title}</strong> · {active.start && active.start !== active.finish && shortDate(active.start, true) + " – "}
        {shortDate(active.finish, true)}<br />{info}{active.id === "stripe" && !dependents.length && !links.length && " · Not linked to checkout"}</span>
    </div>
  </section>;
}
