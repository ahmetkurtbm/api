import "server-only";

function isProduction() {
  return process.env.VERCEL ? process.env.VERCEL_ENV !== "preview" : process.env.NODE_ENV === "production";
}

/** Demo: veritabanı bağlı değilken geçici veritabanıyla deneme. Canlıda hiçbir zaman açılmaz. */
export function isDemoMode() {
  return !process.env.DATABASE_URL && !isProduction();
}

/** gate'in kimlik imzasını doğrular. Yalnızca demoda boş olabilir. */
export function signingSecret() {
  return process.env.SIGNING_SECRET?.trim() || undefined;
}

/** Eksik ayar varsa api hiçbir isteğe cevap vermez. */
export function missingSettings() {
  const missing: string[] = [];
  if (!process.env.DATABASE_URL && !isDemoMode()) missing.push("DATABASE_URL");
  const secret = signingSecret();
  const secretOk = secret ? secret.length >= 32 : isDemoMode();
  if (!secretOk) missing.push("SIGNING_SECRET");
  return missing;
}
