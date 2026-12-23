import { readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { SignJWT } from "jose";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as adminAnnouncements from "@/app/api/admin/announcements/route";
import * as adminAnnouncement from "@/app/api/admin/announcements/[id]/route";
import * as me from "@/app/api/me/route";
import * as notes from "@/app/api/notes/route";
import * as note from "@/app/api/notes/[id]/route";
import * as announcements from "@/app/api/public/announcements/route";
import * as health from "@/app/health/route";
import * as unknown from "@/app/[[...path]]/route";
import { query } from "@/lib/db";
import { MAX_NOTES } from "@/lib/notes";
import { route } from "@/lib/route";

const SECRET = process.env.SIGNING_SECRET!;
const ayse = { sub: "ayse", name: "Ayşe", email: "ayse@example.com", role: "user" };
const can = { sub: "can", name: "Can", email: "can@example.com", role: "user" };
const admin = { sub: "yonetici", name: "Yönetici", email: "admin@example.com", role: "admin" };

type SignOptions = { secret?: string; issuer?: string; audience?: string; issuedAt?: number; expires?: number };
function sign(claims: Record<string, unknown>, { secret = SECRET, issuer = "gate", audience = "api", issuedAt, expires }: SignOptions = {}) {
  const now = issuedAt ?? Math.floor(Date.now() / 1000);
  return new SignJWT({ rid: "istek-1", ...claims }).setProtectedHeader({ alg: "HS256" }).setIssuer(issuer).setAudience(audience)
    .setIssuedAt(now).setExpirationTime(expires ?? now + 60).sign(new TextEncoder().encode(secret));
}

type Handler = (request: Request, context: { params: Promise<Record<string, unknown>> }) => Promise<Response>;
type Options = { as?: Record<string, unknown> | null; token?: string; body?: unknown; raw?: string; type?: string; id?: string; search?: string };

/** as: null → imzalı ama girişsiz ziyaretçi, as verilmezse → imzasız istek */
async function call(handler: Handler, { as, token, body, raw, type = "application/json", id, search = "" }: Options = {}) {
  const headers = new Headers();
  const identity = token ?? (as !== undefined ? await sign(as ?? {}) : undefined);
  if (identity) headers.set("x-gate-identity", identity);
  const text = raw ?? (body === undefined ? undefined : JSON.stringify(body));
  if (text !== undefined) headers.set("content-type", type);
  const response = await handler(new Request(`https://api.test/x${search}`, { method: text === undefined ? "GET" : "POST", headers, body: text }), { params: Promise.resolve(id ? { id } : {}) });
  return { response, status: response.status, json: response.status === 204 ? null : await response.json() };
}

// Test veritabanının ilk açılışı birkaç saniye sürebilir.
beforeAll(async () => { await query("select 1"); }, 60_000);
afterEach(() => vi.unstubAllEnvs());

describe("gate imzası", () => {
  it("imzasız istek hiçbir adreste çalışmaz", async () => {
    const files = readdirSync(join(process.cwd(), "app"), { recursive: true, encoding: "utf8" })
      .map((file) => file.split(sep).join("/")).filter((file) => file.endsWith("route.ts") && file !== "health/route.ts");
    expect(files.length).toBeGreaterThanOrEqual(7);
    for (const file of files) {
      const routes = (await import(/* @vite-ignore */ join(process.cwd(), "app", file))) as Record<string, Handler>;
      for (const method of Object.keys(routes)) expect((await call(routes[method])).status, `${method} ${file}`).toBe(403);
    }
  });

  it("geçerli imzayla kullanıcıyı tanır", async () => {
    const { status, json, response } = await call(me.GET, { as: ayse });
    expect(status).toBe(200);
    expect(json).toEqual({ id: "ayse", name: "Ayşe", email: "ayse@example.com", role: "user" });
    expect(response.headers.get("x-request-id")).toBe("istek-1");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("web'in sunucusu da imza atabilir", async () => {
    expect((await call(me.GET, { token: await sign(ayse, { issuer: "web" }) })).status).toBe(200);
  });

  it("yanlış imzaları reddeder", async () => {
    const now = Math.floor(Date.now() / 1000);
    const tokens = {
      "başka anahtar": await sign(admin, { secret: "baska-bir-anahtar-baska-bir-anahtar" }),
      "web için atılmış": await sign(admin, { audience: "web" }),
      "tanınmayan proje": await sign(admin, { issuer: "monitor" }),
      "süresi geçmiş": await sign(admin, { issuedAt: now - 120, expires: now - 60 }),
      "uzun ömürlü ama eski": await sign(admin, { issuedAt: now - 120, expires: now + 3600 }),
      "imzasız (alg none)": `${btoa('{"alg":"none"}')}.${btoa(JSON.stringify({ ...admin, iss: "gate", aud: "api", iat: now, exp: now + 60 }))}.`,
      "bozuk": "abc",
    };
    for (const [name, token] of Object.entries(tokens)) expect((await call(me.GET, { token })).status, name).toBe(403);
  });
});

describe("yetki", () => {
  it("girişsiz ziyaretçi yalnızca herkese açık adreslere erişir", async () => {
    expect((await call(announcements.GET, { as: null })).status).toBe(200);
    expect((await call(me.GET, { as: null })).status).toBe(401);
    expect((await call(adminAnnouncements.POST, { as: null, body: { title: "x" } })).status).toBe(401);
  });

  it("yönetici işlemini yalnızca yönetici yapar", async () => {
    expect((await call(adminAnnouncements.POST, { as: ayse, body: { title: "x" } })).status).toBe(403);
    expect((await call(adminAnnouncements.POST, { as: { ...ayse, role: "Admin" }, body: { title: "x" } })).status).toBe(403);
    const created = await call(adminAnnouncements.POST, { as: admin, body: { title: "Bakım", body: "Yarın" } });
    expect(created.status).toBe(201);
    expect((await call(announcements.GET, { as: null })).json.items[0]).toMatchObject({ title: "Bakım", body: "Yarın" });
    expect((await call(adminAnnouncement.DELETE, { as: ayse, id: created.json.id })).status).toBe(403);
    expect((await call(adminAnnouncement.DELETE, { as: admin, id: created.json.id })).status).toBe(204);
    expect((await call(adminAnnouncement.DELETE, { as: admin, id: created.json.id })).status).toBe(404);
  });
});

describe("notlar", () => {
  it("ekler, okur, değiştirir, siler", async () => {
    const created = await call(notes.POST, { as: ayse, body: { title: "  Süt al  " } });
    expect(created.status).toBe(201);
    expect(created.json).toMatchObject({ title: "Süt al", body: "" });
    const id = created.json.id;
    expect((await call(note.PATCH, { as: ayse, id, body: { body: "2 litre" } })).json).toMatchObject({ title: "Süt al", body: "2 litre" });
    expect((await call(note.GET, { as: ayse, id })).json).toMatchObject({ id, body: "2 litre" });
    expect((await call(note.DELETE, { as: ayse, id })).status).toBe(204);
    expect((await call(note.GET, { as: ayse, id })).status).toBe(404);
  });

  it("başkasının notu görünmez, değişmez, silinmez", async () => {
    const { json: { id } } = await call(notes.POST, { as: ayse, body: { title: "Gizli" } });
    expect((await call(note.GET, { as: can, id })).status).toBe(404);
    expect((await call(note.PATCH, { as: can, id, body: { title: "Değişti" } })).status).toBe(404);
    expect((await call(note.DELETE, { as: can, id })).status).toBe(404);
    expect((await call(notes.GET, { as: can })).json.items).toEqual([]);
    expect((await call(note.GET, { as: ayse, id })).json.title).toBe("Gizli");
  });

  it("hesap başına not sayısı sınırlıdır", async () => {
    const hoarder = { ...can, sub: "biriktiren" };
    await query("insert into notes (owner_id, title, body) select $1, 'Not', '' from generate_series(1, $2::int)", [hoarder.sub, MAX_NOTES - 1]);
    expect((await call(notes.POST, { as: hoarder, body: { title: "Son" } })).status).toBe(201);
    expect((await call(notes.POST, { as: hoarder, body: { title: "Fazla" } })).status).toBe(409);
    expect((await call(notes.POST, { as: ayse, body: { title: "Başkası" } })).status).toBe(201);
  });

  it("sayfa sayfa listeler, atlamaz ve tekrarlamaz", async () => {
    const reader = { ...can, sub: "sayfa" };
    for (let i = 1; i <= 12; i++) await call(notes.POST, { as: reader, body: { title: `Not ${i}` } });
    const titles: string[] = [];
    let cursor: string | null = null;
    do {
      const { json } = await call(notes.GET, { as: reader, search: `?limit=5${cursor ? `&before=${cursor}` : ""}` });
      titles.push(...json.items.map((item: { title: string }) => item.title));
      cursor = json.nextCursor;
    } while (cursor);
    expect(titles).toEqual(Array.from({ length: 12 }, (_, i) => `Not ${12 - i}`));
  });

  it("hatalı istekleri açıklayarak reddeder", async () => {
    const empty = await call(notes.POST, { as: ayse, body: { title: " " } });
    expect(empty.status).toBe(400);
    expect(empty.json.fields.title).toBe("Bu alan boş bırakılamaz.");
    expect((await call(notes.POST, { as: ayse, body: { title: "a\u0000b" } })).status).toBe(400);
    expect((await call(notes.POST, { as: ayse, body: { title: "a".repeat(201) } })).status).toBe(400);
    expect((await call(notes.POST, { as: ayse, raw: "{" })).status).toBe(400);
    expect((await call(notes.POST, { as: ayse, raw: "null" })).status).toBe(400);
    expect((await call(notes.POST, { as: ayse, raw: "{}", type: "text/plain" })).status).toBe(415);
    expect((await call(notes.POST, { as: ayse, body: { title: "a", body: "b".repeat(70_000) } })).status).toBe(413);
    expect((await call(note.PATCH, { as: ayse, id: "1", body: {} })).status).toBe(400);
    for (const id of ["abc", "0", "-1", "1;drop table notes", "9".repeat(30)]) expect((await call(note.GET, { as: ayse, id })).status, id).toBe(404);
    for (const search of ["?limit=0", "?limit=101", "?limit=x", "?before=x"]) expect((await call(notes.GET, { as: ayse, search })).status, search).toBe(400);
  });
});

describe("genel davranış", () => {
  it("bilinmeyen adres 404 döner", async () => {
    expect((await call(unknown.GET, { as: ayse })).status).toBe(404);
  });

  it("beklenmeyen hatanın ayrıntısını dışarı vermez", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = route("public", async () => { throw new Error("parola: 1234"); });
    const { status, json } = await call(broken, { as: null });
    expect(status).toBe(500);
    expect(JSON.stringify(json)).not.toContain("1234");
    expect(log.mock.calls[0][0]).toContain("parola: 1234");
    log.mockRestore();
  });

  it("canlıda ayar eksikse kapalı kalır, demo açılmaz", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await call(me.GET, { as: ayse })).status).toBe(503);
    vi.stubEnv("DATABASE_URL", "postgres://yok");
    vi.stubEnv("SIGNING_SECRET", "");
    expect((await call(me.GET)).status).toBe(503);
    vi.stubEnv("SIGNING_SECRET", "kisa");
    expect((await health.GET()).status).toBe(503);
    vi.stubEnv("SIGNING_SECRET", SECRET);
    expect((await health.GET()).status).toBe(200);
    log.mockRestore();
  });

  it("yerelde ayar yokken demo kullanıcıyla çalışır", async () => {
    vi.stubEnv("SIGNING_SECRET", "");
    expect((await call(me.GET)).json.id).toBe("demo");
  });
});
