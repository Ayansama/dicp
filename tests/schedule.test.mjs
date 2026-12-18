// Run with the project's Node 24 binary, which supports TypeScript source imports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../lib/seed.ts";
import { forecast, schedule, timelineScale, workingMargin } from "../lib/schedule.ts";

test("a compressed preview marks the actual deadline and keeps later dates past the marker", () => {
  const target = "2026-11-27";
  for (const [first, last] of [
    ["2026-11-20", "2026-11-30"],
    ["2026-11-20", "2027-11-26"],
    ["2025-01-01", "2027-02-01"],
  ]) {
    const { days, position } = timelineScale(first, last, target);
    assert.equal(days[position(target)], target);
    assert.equal(position("2026-11-28"), position(target) + 1);
    assert.equal(days.at(-1), last);
    assert.equal(position(first), 0);
    days.forEach((day, index) => assert.equal(position(day), index));
  }
});

test("the parallel branches join at the later QA finish, independent of task order", () => {
  const board = seed();
  board.tasks.reverse();
  const checkout = board.tasks.find(task => task.id === "checkout");
  const mobile = board.tasks.find(task => task.id === "mobile");
  checkout.due = "2026-11-23";
  const early = forecast(board);
  assert.equal(early.deployment, "2026-11-26");
  assert.equal(early.margin, 1);
  mobile.duration = 3;
  const target = forecast(board);
  assert.equal(target.deployment, "2026-11-27");
  assert.equal(target.margin, 0);
  mobile.duration = 2;
  checkout.due = "2026-11-25";
  assert.equal(forecast(board).deployment, "2026-11-30");
  assert.equal(forecast(board).margin, -1);
});

test("a completion blocker can delay a dated task without rewriting its due date", () => {
  const board = seed();
  const checkout = board.tasks.find(task => task.id === "checkout");
  board.tasks.find(task => task.id === "stripe").due = "2026-11-25";
  const plan = forecast(board, { ...checkout, due: "2026-11-23", predecessors: ["stripe"] });
  const item = plan.rows.find(row => row.id === "checkout");
  assert.equal(item.due, "2026-11-23");
  assert.equal(item.finish, "2026-11-25");
  assert.equal(plan.deployment, "2026-11-30");
  assert.equal(checkout.due, "2026-11-20");
  assert.deepEqual(checkout.predecessors, []);
});

test("cycles report the loop and missing dependencies are rejected", () => {
  const { tasks } = seed();
  const checkout = tasks.find(task => task.id === "checkout");
  checkout.predecessors = ["deployment"];
  assert.throws(() => schedule(tasks), /Checkout Page → Deployment → Mobile QA → Checkout Page/);
  checkout.predecessors = ["missing"];
  assert.throws(() => schedule(tasks), /Missing dependency/);
});

test("margin excludes weekends and crosses months and years in either direction", () => {
  assert.equal(workingMargin("2026-11-27", "2026-11-29"), 0);
  assert.equal(workingMargin("2026-11-30", "2026-11-27"), -1);
  assert.equal(workingMargin("2026-11-26", "2026-12-07"), 7);
  assert.equal(workingMargin("2026-12-31", "2027-01-04"), 2);
});
