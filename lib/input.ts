import "server-only";
import { z } from "zod";
import { tr } from "zod/locales";
import { ApiError } from "@/lib/errors";

z.config(tr());

const MAX_BODY_BYTES = 64 * 1024;

/** İstek gövdesini okur ve şemaya göre doğrular. Geçersizse 400 döner (lib/route.ts). */
export async function readBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new ApiError(415, "İstek JSON olmalı.");
  }
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) throw new ApiError(413, "İstek çok büyük.");
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) throw new ApiError(413, "İstek çok büyük.");

  let json: unknown;
  try { json = JSON.parse(text); } catch { throw new ApiError(400, "JSON okunamadı."); }
  return schema.parse(json);
}

/** Zorunlu ya da uzun metin alanı. PostgreSQL metinde \u0000 kabul etmez. */
export const textField = (min: number, max: number) =>
  z.string().trim()
    .min(min, min === 1 ? "Bu alan boş bırakılamaz." : `En az ${min} karakter olmalı.`)
    .max(max, `En fazla ${max} karakter olabilir.`)
    .refine((value) => !value.includes("\u0000"), "Geçersiz karakter var.");

const id = z.string().regex(/^[1-9]\d{0,17}$/);

/** Adresteki [id]. Geçersiz numara "kayıt yok" demektir. */
export function idParam(params: Record<string, unknown>) {
  const result = id.safeParse(params.id);
  if (!result.success) throw notFound();
  return result.data;
}

export const notFound = () => new ApiError(404, "Kayıt bulunamadı.");

export type Page = { limit: number; before?: string };
const pageSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), before: id.optional() });

/** Listelerin sayfalaması: ?limit=20&before=<önceki cevaptaki nextCursor> */
export function readPage(request: Request): Page {
  return pageSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
}

/** Sorgu bir fazla kayıt ister; fazladan gelen kayıt "devamı var" demektir. */
export function pageOf<T extends { id: string }>(rows: T[], { limit }: Page) {
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? items[items.length - 1].id : null };
}
