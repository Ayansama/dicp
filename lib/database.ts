import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { seed } from "./seed";
import type { Project } from "./project";

let db: DatabaseSync | undefined;

export const guidedCookie = "halden-visitor";

export function visitorId(token?: string, prefix = "") {
  return z.uuid().safeParse(token).success ? prefix + token : undefined;
}

// A reset advances the revision to invalidate stale tabs, but restores a fresh board.
export function hasProgress(project: Project) {
  return !!project.proposal || !isDeepStrictEqual(project, seed(project.revision));
}

function database() {
  if (db) return db;
  const directory = join(process.cwd(), ".data");
  mkdirSync(directory, { recursive: true });
  const connection = new DatabaseSync(join(directory, "demo.sqlite"));
  connection.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS projects (
      visitor TEXT PRIMARY KEY,
      revision INTEGER NOT NULL,
      snapshot TEXT NOT NULL,
      updated INTEGER NOT NULL DEFAULT (unixepoch())
    ) STRICT;
  `);
  db = connection;
  return db;
}

export function findProject(visitor: string | undefined): Project | undefined {
  if (!visitor) return;
  const row = database().prepare("SELECT snapshot FROM projects WHERE visitor = ?").get(visitor);
  if (!row) return;
  const project: Project = JSON.parse(row.snapshot as string);
  // Phase 2 allowed one proposal per visitor and did not assign an ID.
  if (project.proposal && !project.proposal.id) {
    project.proposal.id = createHash("sha256").update(visitor).digest("hex");
  }
  return project;
}

export function createProject(visitor: string, project = seed()) {
  const connection = database();
  connection.prepare("INSERT INTO projects(visitor, revision, snapshot) VALUES(?, ?, ?)").run(
    visitor, project.revision, JSON.stringify(project),
  );
  return project;
}

// The seven-task board is one atomic document. A competing save or reset invalidates old drafts.
export function replaceProject(visitor: string, project: Project) {
  const result = database().prepare(`
    UPDATE projects SET snapshot = ?, revision = ?, updated = unixepoch()
    WHERE visitor = ? AND revision = ?
  `).run(JSON.stringify(project), project.revision, visitor, project.revision - 1);
  return result.changes === 1;
}
