// With the app running locally, use node --test tests/review.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { newCookie } from "./visitors.mjs";

const url = "http://127.0.0.1:3131/api/project";
const checkout = project => project.tasks.find(task => task.id === "checkout");

const openReview = { action: "openReview" };

async function visitor(direct = false) {
  const response = await fetch(url, direct ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(openReview),
  } : {});
  const cookie = newCookie(response);
  const initial = await response.json();
  const read = async () => (await fetch(url, { headers: { cookie } })).json();
  async function send(data, expected = 200) {
    const result = await fetch(url, {
      headers: { "Content-Type": "application/json", cookie },
      method: "POST", body: JSON.stringify(data),
    });
    const body = await result.json();
    assert.equal(result.status, expected, body.error);
    return body;
  }
  const home = async () => (await fetch(new URL("/", url), { headers: { cookie } })).text();
  return { initial, read, send, home };
}

const confirm = (project, choices) => ({
  action: "resolve", revision: project.revision, proposalId: project.proposal.id, decision: "confirm", choices,
});

test("direct review starts once, resumes the saved decision and allows a fresh replay", async () => {
  const { initial, read, send, home } = await visitor(true);
  assert.equal(initial.proposal.versions.length, 2);
  assert.equal(initial.proposal.edits.length, 1);
  assert.equal(checkout(initial).due, "2026-11-25");
  assert.equal(checkout(initial).assignee, "giacomo");
  assert.deepEqual(await send(openReview), initial);
  assert.match(await home(), /Resume guided demo/);
  const receipt = await send(confirm(initial, {
    assignee: "proposal", due: "board", priority: "proposal", addBlocker: "proposal",
  }));
  assert.deepEqual(await send(openReview), receipt);
  assert.match(await home(), /View saved decision/);
  const reset = await send({ action: "reset", revision: receipt.revision });
  assert.match(await home(), /Start guided demo/);
  const replay = await send(openReview);
  assert.equal(replay.revision, reset.revision + 1);
  assert.notEqual(replay.proposal.id, initial.proposal.id);
  await send(confirm(initial, receipt.proposal.receipt.choices), 409);
  assert.deepEqual(await read(), replay);
});

test("a shared review link preserves manual edits and partially played meetings", async () => {
  const { initial, send, home } = await visitor();
  assert.match(await home(), /Start guided demo/);
  const saved = await send({ action: "save", revision: 0, task: { ...checkout(initial), due: "2026-11-24" } });
  assert.deepEqual(await send(openReview), saved);
  const first = await send({ action: "completeMeeting", meeting: "handover", revision: saved.revision });
  assert.deepEqual(await send(openReview), first);
  const second = await send({ action: "completeMeeting", meeting: "black-friday", revision: first.revision });
  assert.deepEqual(await send(openReview), second);
  assert.match(await home(), /Resume guided demo/);
  const rejected = await send({ ...confirm(second, {}), decision: "reject" });
  assert.deepEqual(await send(openReview), rejected);
});

test("meeting merge, Alex's edit and one atomic resolution per proposal", async () => {
  const { initial, read, send } = await visitor();
  await send({ action: "simulateEdit", revision: 0 }, 400);
  await send({ action: "completeMeeting", meeting: "handover", revision: 0 });
  const merged = await send({ action: "completeMeeting", meeting: "black-friday", revision: 1 });
  assert.deepEqual(merged.tasks, initial.tasks);
  const edited = await send({ action: "simulateEdit", revision: 2 });
  assert.equal(edited.proposal.base.due, "2026-11-20");
  assert.equal(checkout(edited).due, "2026-11-25");
  await send(confirm(edited, {}), 400);
  await send(confirm(edited, { due: "proposal" }), 400);
  assert.deepEqual(await read(), edited);
  const command = confirm(edited, { due: "proposal", priority: "board", assignee: "proposal", addBlocker: "proposal" });
  const [one, two] = await Promise.all([send(command), send(command)]);
  assert.deepEqual(one, two);
  assert.equal(one.revision, 4);
  assert.deepEqual(checkout(one), { ...checkout(edited), due: "2026-11-23", assignee: "sofi", predecessors: ["stripe"] });
  assert.deepEqual(one.proposal.receipt.after, checkout(one));
  assert.equal(one.proposal.receipt.forecast.deployment, "2026-11-26");
  assert.equal(one.proposal.receipt.forecast.margin, 1);
  assert.deepEqual(await send({ ...command, decision: "reject" }), one);
  assert.deepEqual(await send({ action: "completeMeeting", revision: 4, meeting: "black-friday" }), one);
  const editedAgain = await send({ action: "save", revision: 4, task: { ...checkout(one), due: "2026-11-26" } });
  assert.deepEqual(editedAgain.proposal.receipt, one.proposal.receipt);
  assert.deepEqual(checkout(editedAgain).predecessors, ["stripe"]);
  assert.deepEqual(await send(command), editedAgain);
});

test("stale review, re-review, rejection and reset isolation", async () => {
  const { read, send } = await visitor();
  const a = await send({ action: "skipToConflict", revision: 0 });
  const qa = a.tasks.find(task => task.id === "mobile");
  const b = await send({ action: "save", revision: 1, task: { ...qa, duration: 3 } });
  assert.deepEqual((await send(confirm(a, { due: "board" }), 409)).project, b);
  const rejection = { ...confirm(b, {}), decision: "reject" };
  const result = await send(rejection);
  assert.equal(result.proposal.status, "rejected");
  assert.equal(result.proposal.receipt.forecast.deployment, "2026-12-01");
  assert.deepEqual(result.tasks, b.tasks);
  assert.deepEqual(await send(rejection), result);
  await send({ action: "reset", revision: 3 });
  const fresh = await send({ action: "skipToConflict", revision: 4 });
  assert.notEqual(fresh.proposal.id, b.proposal.id);
  await send({ ...rejection, revision: 5 }, 409);
  const other = await visitor();
  assert.equal(other.initial.proposal, undefined);
  assert.deepEqual(await read(), fresh);
});

test("an independent assignee conflict requires its own choice and preserves unrelated edits", async () => {
  const { send } = await visitor();
  const a = await send({ action: "skipToConflict", revision: 0 });
  const task = { ...checkout(a), description: "Keep this", assignee: "alex", priority: "High" };
  const b = await send({ action: "save", revision: 1, task });
  await send(confirm(b, { due: "board" }), 400);
  const saved = await send(confirm(b, { due: "board", assignee: "board", addBlocker: "board" }));
  assert.deepEqual(checkout(saved), task);
});

test("when the proposal repeats the original value, a later board edit wins", async () => {
  const { initial, send } = await visitor();
  const initialTask = { ...checkout(initial), due: "2026-11-23", assignee: "sofi" };
  await send({ action: "save", revision: 0, task: initialTask });
  const a = await send({ action: "skipToConflict", revision: 1 });
  assert.equal(a.proposal.base.due, "2026-11-23");
  const keep = { due: "board", priority: "proposal", addBlocker: "proposal" };
  await send(confirm(a, { ...keep, due: "proposal" }), 400);
  const saved = await send(confirm(a, keep));
  assert.deepEqual(checkout(saved), {
    ...initialTask, due: "2026-11-25", priority: "High", predecessors: ["stripe"],
  });
});

test("server schedules the accepted fields, ignores a submitted forecast and freezes the receipt", async () => {
  const { read, send } = await visitor();
  const a = await send({ action: "skipToConflict", revision: 0 });
  const b = await send({ action: "save", revision: 1, task: {
    ...a.tasks.find(task => task.id === "stripe"), due: "2026-11-25",
  } });
  const decision = confirm(b, { due: "proposal", assignee: "proposal", priority: "proposal", addBlocker: "proposal" });
  const saved = await send({ ...decision, forecast: { margin: 1000 } });
  const { forecast } = saved.proposal.receipt;
  assert.equal(checkout(saved).due, "2026-11-23");
  assert.equal(forecast.rows.find(row => row.id === "checkout").finish, "2026-11-25");
  assert.equal(forecast.deployment, "2026-11-30");
  assert.equal(forecast.margin, -1);
  await send({ action: "save", revision: 3, task: { ...checkout(saved), due: "2026-11-27" } });
  assert.deepEqual((await read()).proposal.receipt.forecast, forecast);
});

test("a circular dependency is rejected without saving the task or advancing the revision", async () => {
  const { initial, read, send } = await visitor();
  const invalid = { ...checkout(initial), predecessors: ["deployment"] };
  const result = await send({ action: "save", revision: 0, task: invalid }, 400);
  assert.match(result.error, /Circular dependency.*Checkout Page.*Deployment/);
  assert.deepEqual(await read(), initial);
});
