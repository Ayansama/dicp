import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../lib/seed.ts";
import { example } from "../lib/scenarios.ts";

// Resolve Next's extensionless TS imports with the local Node 24 test runner.
registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith("./") && context.parentURL?.endsWith(".ts") ? specifier + ".ts" : specifier, context);
}});
const { extract, stage, loadScenario } = await import("../lib/extraction.ts");
const { compare, preview, refreshReview, resolve } = await import("../lib/review.ts");
const { shortDate, dateRange } = await import("../lib/project.ts");
const valid = {
  taskId: "checkout", status: "decision", unresolved: [],
  patches: [{ field: "assignee", value: "daniel", quote: example }, { field: "due", value: "2026-11-26", quote: example }],
};
function mock(t, value, status=200) {
  process.env.GEMINI_API_KEY = "test-only";
  return t.mock.method(global, "fetch", async (_, request) => {
    const sent = JSON.parse(request.body);
    const context = JSON.parse(sent.contents[0].parts[0].text);
    assert.deepEqual(Object.keys(context).sort(), ["members","tasks","transcript"]);
    assert(!("description" in context.tasks[0]));
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(value) }] } }] }, {status});
  });
}
test("a validated response stages a proposal and never updates a task", async t=>{
  const board=seed();
  mock(t,valid);
  const proposal=await extract(board,example);
  stage(board,proposal);
  assert.deepEqual(board.tasks,seed().tasks);
  assert.equal(proposal.versions[0].changes.assignee.value,"daniel");
  assert.equal(proposal.status,"pending");
});

test("an explicit year distinguishes otherwise identical review choices and forecasts", async t => {
  const board = seed();
  const quote = "Move checkout to November 23, 2027.";
  mock(t, { ...valid, patches: [{ field: "due", value: "2027-11-23", quote }] });
  stage(board, await extract(board, quote));
  const checkout = board.tasks.find(task => task.id === "checkout");
  checkout.due = "2026-11-23";
  const rows = compare(board.proposal, checkout);
  assert.equal(rows[0].state, "conflict");
  assert.equal(shortDate(rows[0].current), "Nov 23");
  assert.equal(shortDate(rows[0].proposed), "Nov 23, 2027");
  const plan = preview(board, checkout, rows, { due: "proposal" }).plan;
  assert.equal(shortDate(plan.deployment, true), "Fri, Nov 26, 2027");
  assert.equal(dateRange("2027-11-24", "2027-11-25"), "Nov 24–25, 2027");
  assert.equal(dateRange("2026-11-27", "2026-12-01"), "Nov 27–Dec 1");
  assert.equal(dateRange("2026-12-31", "2027-01-01"), "Dec 31–Jan 1, 2027");
});
test("reject missing or ambiguous references, dates, IDs, quotes, unknown and duplicate fields", async t=>{
  for(const bad of [
    {...valid,taskId:"other"}, {...valid,unresolved:["owner"]}, {...valid,status:"unclear"},
    {...valid,status:"none"}, {...valid,patches:[...valid.patches,valid.patches[0]]},
    ...[["due","2026-11-31"],["due","2026-11-25"],["assignee","alex"],["priority","High"],["assignee","missing"],
        ["addBlocker","stripe"],["status","Done"],["assignee","daniel","invented"]].map(([field,value,quote=example])=>
      ({...valid, patches:[{field,value,quote}]}))
  ]) {
    mock(t,bad);
    await assert.rejects(extract(seed(),example));
    t.mock.restoreAll();
  }
});
test("no sample substitution for negative, tentative or ambiguous requests, missing key or provider outage", async t=>{
  const stub=mock(t,valid,429);
  for(const text of ["Don't assign checkout to Daniel.","Maybe move checkout to November 26.","Assign checkout to Daniel or Alex."]) {
    await assert.rejects(extract(seed(),text));
  }
  assert.equal(stub.mock.callCount(),0);
  await assert.rejects(extract(seed(),example),/limit/);
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(extract(seed(),example),/not configured/);
  assert.equal(stub.mock.callCount(),1);
});
test("all scripted scenarios work without Gemini",()=>{
  for(const id of ["owner","duplicate","stripe","example"]){
    const board=seed();
    loadScenario(board,id);
    assert(board.proposal.sample);
    assert.equal(board.proposal.status,id==="duplicate"?"already-applied":"pending");
  }
});

test("editing a proposed dependency clears only the affected review choice", () => {
  const board = seed();
  loadScenario(board, "stripe");
  const edited = structuredClone(board);
  const checkout = edited.tasks.find(task => task.id === "checkout");
  const draft = { due: "proposal", addBlocker: "board" };
  checkout.predecessors.push("templates");
  assert.deepEqual(refreshReview(board, edited, draft).choices, draft);
  checkout.predecessors.push("stripe");
  assert.deepEqual(refreshReview(board, edited, draft).choices, { due: "proposal" });
  assert.deepEqual(refreshReview(edited, board, draft).choices, { due: "proposal" });
});

test("a pending blocker cannot silently convert a fixed date back to working days", async t => {
  const board = seed();
  const quote = "Mobile QA depends on Stripe Account Verification.";
  mock(t, { ...valid, taskId: "mobile", patches: [{ field: "addBlocker", value: "stripe", quote }] });
  stage(board, await extract(board, quote));
  const before = structuredClone(board);
  const mobile = board.tasks.find(task => task.id === "mobile");
  Object.assign(mobile, { predecessors: [], duration: null, due: "2026-11-24" });
  assert.match(refreshReview(before, board, {}).message, /fixed due date/);
  const rows = compare(board.proposal, mobile);
  assert.match(preview(board, mobile, rows, {}).error, /working days/);
  assert.match(resolve(board, "confirm", { addBlocker: "proposal" }), /working days/);
  assert.deepEqual(mobile.predecessors, []);
  assert.equal(board.proposal.status, "pending");
  assert.ok(preview(board, mobile, rows, { addBlocker: "board" }).plan);
  assert.equal(resolve(board, "reject", {}), undefined);
});
