import { missingSettings } from "@/lib/config";

export const dynamic = "force-dynamic";

/** Ayakta mı? İmza istemeyen tek adres; monitor doğrudan buraya sorar. Veritabanını uyandırmaz. */
export async function GET() {
  const ok = missingSettings().length === 0;
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
