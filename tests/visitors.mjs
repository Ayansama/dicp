import assert from "node:assert/strict";

// Only track opaque identities freshly issued to this test process.
export const visitors = new Set();

export function newCookie(response) {
  assert.equal(response.status, 200, "Couldn't open a new test board");
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie && /^halden-(visitor|playground)=[a-f0-9-]{36}$/.test(cookie), "Expected a new visitor");
  const [name, id] = cookie.split("=");
  visitors.add(name === "halden-playground" ? "playground:" + id : id);
  return cookie;
}
