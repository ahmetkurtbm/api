import "server-only";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { isDemoMode } from "@/lib/config";

/*
 * ORM yok, düz SQL. Aynı sorgular iki yerde çalışır:
 *  - DATABASE_URL varsa  → PostgreSQL (canlıda Neon). Şemayı scripts/db.mjs kurar.
 *  - Demo modunda        → PGlite: sunucunun belleğinde çalışan, kapanınca silinen PostgreSQL.
 */

type Queryable = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };

const cache = globalThis as { __apiDemo?: Promise<PGlite>; __apiPool?: Pool };

/** Değerler her zaman params ile verilir, SQL metnine eklenmez. */
export async function query<T>(sql: string, params?: unknown[]): Promise<T[]> {
  const client: Queryable = isDemoMode() ? await demoDatabase() : pool();
  return (await client.query(sql, params)).rows as T[];
}

function demoDatabase() {
  cache.__apiDemo ??= (async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = await PGlite.create();
    const dir = join(process.cwd(), "db", "migrations");
    for (const name of readdirSync(dir).filter((file) => file.endsWith(".sql")).sort()) {
      await db.exec(readFileSync(join(dir, name), "utf8"));
    }
    return db;
  })();
  return cache.__apiDemo;
}

function pool() {
  if (!cache.__apiPool) {
    const created = new Pool({
      // pg bugün ikisini aynı sayıyor; açık yazınca her açılıştaki uyarı kalkar.
      connectionString: process.env.DATABASE_URL?.replace("sslmode=require", "sslmode=verify-full"),
      max: 5,
      idleTimeoutMillis: 5_000,
      connectionTimeoutMillis: 10_000,
      query_timeout: 15_000,
    });
    // Neon uykuya geçerken boştaki bağlantıyı kapatır; yakalanmazsa sunucu çöker.
    created.on("error", (error) => console.error("Boştaki veritabanı bağlantısı kapandı:", error.message));
    // Vercel'de sunucu uyutulmadan önce boştaki bağlantıları kapatır.
    attachDatabasePool(created);
    cache.__apiPool = created;
  }
  return cache.__apiPool;
}
