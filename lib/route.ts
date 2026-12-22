import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { missingSettings } from "@/lib/config";
import { ApiError } from "@/lib/errors";
import { readIdentity, type User } from "@/lib/identity";

/** public: giriş gerekmez, user: giriş yapan herkes, admin: yalnızca yönetici. */
export type Access = "public" | "user" | "admin";

type Call<A extends Access> = {
  request: Request;
  params: Record<string, unknown>;
  user: A extends "public" ? User | null : User;
};
type Context = { params: Promise<Record<string, unknown>> };

/**
 * Her API bununla yazılır. Sıra: ayarlar → gate imzası → yetki → asıl iş.
 * Hataları da burada tek biçimde cevaplar ve her isteği kayda geçirir.
 */
export function route<A extends Access>(access: A, handler: (call: Call<A>) => Promise<Response>) {
  return async (request: Request, context: Context): Promise<Response> => {
    const startedAt = performance.now();
    let requestId: string = randomUUID();
    let user: User | null = null;
    let response: Response;

    try {
      const missing = missingSettings();
      if (missing.length > 0) {
        console.error(`Eksik ayar: ${missing.join(", ")}`);
        throw new ApiError(503, "api şu an hazır değil.");
      }

      const identity = await readIdentity(request);
      if (!identity) throw new ApiError(403, "Bu adres yalnızca gate üzerinden çalışır.");
      ({ requestId, user } = identity);

      if (access !== "public" && !user) throw new ApiError(401, "Önce giriş yapmalısın.");
      if (access === "admin" && user?.role !== "admin") throw new ApiError(403, "Bu işlem için yetkin yok.");

      response = await handler({ request, params: await context.params, user: user as Call<A>["user"] });
    } catch (error) {
      response = errorResponse(error, requestId);
    }

    response.headers.set("cache-control", "no-store");
    response.headers.set("x-content-type-options", "nosniff");
    response.headers.set("x-request-id", requestId);
    logRequest(request, response.status, requestId, user, performance.now() - startedAt);
    return response;
  };
}

function errorResponse(thrown: unknown, requestId: string) {
  const error = thrown instanceof Error ? thrown : new Error(String(thrown));
  if (error instanceof ApiError) {
    return Response.json({ error: error.message, requestId }, { status: error.status });
  }
  if (error instanceof z.ZodError) {
    const fields = Object.fromEntries(error.issues.map((issue) => [issue.path.join(".") || "istek", issue.message]));
    return Response.json({ error: "Gönderilen bilgiler geçersiz.", fields, requestId }, { status: 400 });
  }
  // Beklenmeyen hatanın ayrıntısı yalnızca kayda yazılır, dışarıya verilmez.
  const { name, message, code, stack } = error as Error & { code?: string };
  console.error(JSON.stringify({ event: "api.error", requestId, name, message, code, stack }));
  return Response.json({ error: "Beklenmeyen bir hata oldu.", requestId }, { status: 500 });
}

/** Adresin sorgu kısmı gizli bilgi içerebileceği için yazılmaz. */
function logRequest(request: Request, status: number, requestId: string, user: User | null, ms: number) {
  console.log(JSON.stringify({
    event: "api.request", method: request.method, path: new URL(request.url).pathname, status, ms: Math.round(ms), requestId, userId: user?.id,
  }));
}
