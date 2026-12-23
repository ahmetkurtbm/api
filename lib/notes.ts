import "server-only";
import { z } from "zod";
import { query } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { pageOf, textField, type Page } from "@/lib/input";

export type Note = { id: string; title: string; body: string; createdAt: Date; updatedAt: Date };

export const newNote = z.object({ title: textField(1, 200), body: textField(0, 10_000).default("") });
export const noteChanges = z.object({ title: textField(1, 200), body: textField(0, 10_000) }).partial()
  .refine((changes) => Object.keys(changes).length > 0, "Değiştirilecek bir alan gönder.");

const COLUMNS = `id::text as id, title, body, created_at as "createdAt", updated_at as "updatedAt"`;

/** Bir hesap veritabanını dolduramasın. */
export const MAX_NOTES = 1000;

/* Her sorguda owner_id var: kimse başkasının notunu göremez, değiştiremez. */

export async function listNotes(ownerId: string, page: Page) {
  // "notes.id": sıralama metne çevrilmiş id'ye göre değil, sayıya göre olmalı.
  const rows = await query<Note>(
    `select ${COLUMNS} from notes where owner_id = $1 and ($2::bigint is null or notes.id < $2::bigint) order by notes.id desc limit $3`,
    [ownerId, page.before ?? null, page.limit + 1],
  );
  return pageOf(rows, page);
}

export async function createNote(ownerId: string, note: z.infer<typeof newNote>) {
  const [row] = await query<Note>(
    `insert into notes (owner_id, title, body) select $1, $2, $3 where (select count(*) from notes where owner_id = $1) < $4 returning ${COLUMNS}`,
    [ownerId, note.title, note.body, MAX_NOTES],
  );
  if (!row) throw new ApiError(409, `En fazla ${MAX_NOTES} not tutabilirsin. Yeni not için eskilerden sil.`);
  return row;
}

export async function getNote(ownerId: string, id: string): Promise<Note | undefined> {
  return (await query<Note>(`select ${COLUMNS} from notes where owner_id = $1 and notes.id = $2`, [ownerId, id]))[0];
}

export async function updateNote(ownerId: string, id: string, changes: z.infer<typeof noteChanges>): Promise<Note | undefined> {
  return (await query<Note>(
    `update notes set title = coalesce($3, title), body = coalesce($4, body), updated_at = now() where owner_id = $1 and notes.id = $2 returning ${COLUMNS}`,
    [ownerId, id, changes.title ?? null, changes.body ?? null],
  ))[0];
}

export async function deleteNote(ownerId: string, id: string) {
  return (await query("delete from notes where owner_id = $1 and id = $2 returning id", [ownerId, id])).length > 0;
}
