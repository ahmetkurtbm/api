// Veritabanı şemasını kurar ve günceller.
//   npm run db:setup  → bekleyen migration'ları uygular
//   deploy            → aynısı, Vercel derlemesinin sonunda (vercel-build); yalnızca production'da çalışır
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

// Neon'da şema değişikliği havuzsuz bağlantıdan yapılır; yerelde ikisi aynıdır.
const url = (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL)?.replace("sslmode=require", "sslmode=verify-full");

// Veritabanı henüz bağlı değilse yayın yine tamamlanır; api o zaman 503 döner.
if (process.argv[2] === "deploy" && (["preview", "development"].includes(process.env.VERCEL_ENV) || !url)) {
  console.log("Migration atlandı: production değil ya da DATABASE_URL yok.");
  process.exit(0);
}
if (!url) {
  console.error("DATABASE_URL tanımlı değil. .env.local dosyasına yazın (bkz. .env.example).");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();

// Hepsi tek işlemde: biri hata verirse hiçbiri uygulanmaz.
try {
  await client.query("begin");
  // Aynı anda iki yayın çalışırsa ikincisi birincinin bitmesini bekler; kilit işlemle birlikte kapanır.
  await client.query("set local lock_timeout = '60s'");
  await client.query("select pg_advisory_xact_lock(hashtext('schema_migrations'))");
  await client.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  const { rows } = await client.query("select name from schema_migrations");
  const applied = new Set(rows.map((row) => row.name));
  const dir = join("db", "migrations");

  for (const name of readdirSync(dir).filter((file) => file.endsWith(".sql")).sort()) {
    if (applied.has(name)) continue;
    await client.query(readFileSync(join(dir, name), "utf8"));
    await client.query("insert into schema_migrations (name) values ($1)", [name]);
    console.log(`✓ ${name}`);
  }
  await client.query("commit");
  console.log("Veritabanı hazır.");
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
