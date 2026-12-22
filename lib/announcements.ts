import "server-only";
import { z } from "zod";
import { query } from "@/lib/db";
import { pageOf, textField, type Page } from "@/lib/input";

export type Announcement = { id: string; title: string; body: string; createdAt: Date };

export const newAnnouncement = z.object({ title: textField(1, 200), body: textField(0, 5_000).default("") });

const COLUMNS = `id::text as id, title, body, created_at as "createdAt"`;

export async function listAnnouncements(page: Page) {
  const rows = await query<Announcement>(
    `select ${COLUMNS} from announcements where $1::bigint is null or announcements.id < $1::bigint order by announcements.id desc limit $2`,
    [page.before ?? null, page.limit + 1],
  );
  return pageOf(rows, page);
}

export async function createAnnouncement(userId: string, { title, body }: z.infer<typeof newAnnouncement>) {
  const [row] = await query<Announcement>(`insert into announcements (title, body, created_by) values ($1, $2, $3) returning ${COLUMNS}`, [title, body, userId]);
  return row;
}

export async function deleteAnnouncement(id: string) {
  return (await query("delete from announcements where id = $1 returning id", [id])).length > 0;
}
