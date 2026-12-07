import { getDb } from "../client";
import { emitDbChanged } from "../events";
import type { Collection } from "../types";

const COLLECTION_COLS =
  "id, name, color, archived, created_at, updated_at, deleted_at";

export async function getCollections(
  includeArchived = false
): Promise<Collection[]> {
  const db = await getDb();
  const whereClause = includeArchived
    ? "WHERE deleted_at IS NULL"
    : "WHERE deleted_at IS NULL AND archived = 0";

  return db.select<Collection[]>(
    `SELECT ${COLLECTION_COLS}
     FROM collections
     ${whereClause}
     ORDER BY archived ASC, name COLLATE NOCASE ASC`
  );
}

export async function createCollection(input: {
  name: string;
  color: string;
}): Promise<Collection> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const trimmedName = input.name.trim();

  await db.execute(
    `INSERT INTO collections (id, name, color, archived, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, 0, $4, $4, NULL)`,
    [id, trimmedName, input.color, now]
  );

  await emitDbChanged("collections");

  return {
    id,
    name: trimmedName,
    color: input.color,
    archived: 0,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
}

export async function updateCollection(
  id: string,
  patch: { name?: string; color?: string; archived?: number }
): Promise<void> {
  const db = await getDb();
  const rows = await db.select<Collection[]>(
    `SELECT ${COLLECTION_COLS}
     FROM collections
     WHERE id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [id]
  );
  const existing = rows[0];
  if (!existing) return;

  const now = new Date().toISOString();
  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
  const nextColor = patch.color !== undefined ? patch.color : existing.color;
  const nextArchived =
    patch.archived !== undefined ? patch.archived : existing.archived;

  await db.execute(
    `UPDATE collections
     SET name = $1, color = $2, archived = $3, updated_at = $4
     WHERE id = $5 AND deleted_at IS NULL`,
    [nextName, nextColor, nextArchived, now, id]
  );

  await emitDbChanged("collections");
}

export async function softDeleteCollection(id: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE collections
     SET deleted_at = $1, updated_at = $1
     WHERE id = $2 AND deleted_at IS NULL`,
    [now, id]
  );
  await emitDbChanged("collections");
}
