import test from "node:test";
import assert from "node:assert/strict";
import { newCookie } from "./visitors.mjs";

const base = "http://127.0.0.1:3131/api/project";
const endpoint = base + "?mode=playground";
async function session(url = endpoint) {
  const start = await fetch(url);
  const cookie = newCookie(start);
  const read = async () => (await fetch(url, { headers: { cookie } })).json();
  const send = async (data, status = 200) => {
    const response = await fetch(url, { method: "POST",
      headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(data) });
    const body = await response.json();
    assert.equal(response.status, status, body.error);
    return body;
  };
  return { cookie, read, send, initial: await start.json() };
}

test("mode cookies are isolated even if a client copies a token into the other cookie", async () => {
  const guided = await session(base);
  await guided.send({ action: "skipToConflict", revision: 0 });
  const spoof = await fetch(endpoint, { headers: { cookie: guided.cookie.replace("halden-visitor", "halden-playground") } });
  newCookie(spoof);
  assert.deepEqual(await spoof.json(), guided.initial);
  await guided.send({ action: "scenario", scenario: "owner", revision: 1 }, 400);
  const playground = await session();
  await playground.send({ action: "openReview" }, 400);
  assert.deepEqual(await playground.read(), playground.initial);
  await playground.send({ action: "skipToConflict", revision: 0 }, 400);
  await playground.send({ action: "scenario", scenario: "duplicate", revision: 0 });
  assert.equal((await playground.read()).proposal.status, "already-applied");
  await playground.send({ action: "reset", revision: 1 });
  assert.deepEqual((await playground.read()).tasks, guided.initial.tasks);
  assert.equal((await guided.read()).proposal.status, "pending");
});

test("playground changes require a fresh review and reject circular links", async () => {
  const { read, send } = await session();
  const start = await send({ action: "scenario", revision: 0, scenario: "owner" });
  const checkout = start.tasks.find(item => item.id === "checkout");
  const approval = { action: "resolve", revision: 1, proposalId: start.proposal.id,
    decision: "confirm", choices: { assignee: "proposal" } };
  await send({ action: "save", revision: 1, task: { ...checkout, predecessors: ["mobile"] } }, 400);
  assert.deepEqual(await read(), start);
  await send({ action: "save", revision: 1, task: { ...checkout, predecessors: ["templates"] } });
  await send(approval, 409);
  assert.equal((await read()).proposal.status, "pending");
  const saved = await send({ ...approval, revision: 2 });
  assert.equal(saved.proposal.receipt.after.assignee, "sofi");
  assert.deepEqual(saved.proposal.receipt.after.predecessors, ["templates"]);
  assert.equal((await session()).initial.proposal, undefined);
});
