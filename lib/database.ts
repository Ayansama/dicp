import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client/http";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { seed } from "./seed";
import type { Project } from "./project";

const schema = `
  CREATE TABLE IF NOT EXISTS projects (
    visitor TEXT PRIMARY KEY,
    revision INTEGER NOT NULL,
    snapshot TEXT NOT NULL,
    updated INTEGER NOT NULL DEFAULT (unixepoch())
  ) STRICT
`;
const selectSnapshot = "SELECT snapshot FROM projects WHERE visitor = ?";

interface Database {
  read(visitor: string): Promise<unknown>;
  write(sql: string, args: (string | number)[]): Promise<number>;
}

let connection: Promise<Database> | undefined;

export const guidedCookie = "halden-visitor";

export function visitorId(token?: string, prefix = "") {
  return z.uuid().safeParse(token).success ? prefix + token : undefined;
}

// A reset advances the revision to invalidate stale tabs, but restores a fresh board.
export function hasProgress(project: Project) {
  return !!project.proposal || !isDeepStrictEqual(project, seed(project.revision));
}

async function connect(): Promise<Database> {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (url || authToken || process.env.VERCEL === "1") {
    // A broken cloud configuration must never silently create a different board on disk.
    if (!url || !authToken || !/^(libsql|https):\/\/[a-z0-9.-]+\.turso\.io\/?$/i.test(url)) {
      throw new Error("Set both TURSO_DATABASE_URL and TURSO_AUTH_TOKEN for Turso Cloud.");
    }
    const client = createClient({
      url, authToken,
      fetch: (request: Request) => fetch(request, { cache: "no-store", signal: AbortSignal.timeout(15000) }),
    });
    await client.execute(schema);
    return {
      async read(visitor) {
        const { rows } = await client.execute(selectSnapshot, [visitor]);
        return rows[0]?.snapshot;
      },
      async write(sql, args) {
        return (await client.execute(sql, args)).rowsAffected;
      },
    };
  }

  const { DatabaseSync } = await import("node:sqlite");
  const directory = join(process.cwd(), ".data");
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, "demo.sqlite"));
  db.exec(`PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; ${schema}`);
  return {
    async read(visitor) {
      return db.prepare(selectSnapshot).get(visitor)?.snapshot;
    },
    async write(sql, args) {
      return Number(db.prepare(sql).run(...args).changes);
    },
  };
}

function database() {
  // Share initialization across concurrent requests, but allow retry after a cold-start failure.
  return connection ??= connect().catch(error => {
    connection = undefined;
    throw error;
  });
}

export async function findProject(visitor: string | undefined): Promise<Project | undefined> {
  if (!visitor) return;
  const db = await database();
  const snapshot = await db.read(visitor);
  if (snapshot === undefined) return;
  if (typeof snapshot !== "string") throw new Error("Invalid project snapshot.");
  const project: Project = JSON.parse(snapshot);
  // Phase 2 allowed one proposal per visitor and did not assign an ID.
  if (project.proposal && !project.proposal.id) {
    project.proposal.id = createHash("sha256").update(visitor).digest("hex");
  }
  return project;
}

export async function createProject(visitor: string, project = seed()) {
  const db = await database();
  await db.write("INSERT INTO projects(visitor, revision, snapshot) VALUES(?, ?, ?)", [
    visitor, project.revision, JSON.stringify(project),
  ]);
  return project;
}

// The seven-task board is one atomic document. A competing save or reset invalidates old drafts.
export async function replaceProject(visitor: string, project: Project) {
  const db = await database();
  const changed = await db.write(`
    UPDATE projects SET snapshot = ?, revision = ?, updated = unixepoch()
    WHERE visitor = ? AND revision = ?
  `, [JSON.stringify(project), project.revision, visitor, project.revision - 1]);
  return changed === 1;
}
