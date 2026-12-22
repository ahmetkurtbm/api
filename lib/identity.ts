import "server-only";
import { randomUUID } from "node:crypto";
import { jwtVerify } from "jose";
import { signingSecret } from "@/lib/config";

export const IDENTITY_HEADER = "x-gate-identity";

export type User = { id: string; name: string; email: string; role: "user" | "admin" };
/** user yoksa istek kapıdan geçmiş ama ziyaretçi giriş yapmamıştır. */
export type Identity = { user: User | null; requestId: string };

const DEMO_USER: User = { id: "demo", name: "Demo Yönetici", email: "demo@example.com", role: "admin" };

/**
 * İsteğin gate'ten (ya da web'in sunucusundan) geldiğini imzadan anlar. İmza yoksa,
 * bozuksa, süresi geçmişse ya da başka proje için atılmışsa null döner.
 */
export async function readIdentity(request: Request): Promise<Identity | null> {
  const secret = signingSecret();
  // Anahtar yalnızca demoda boş olabilir (lib/config.ts, missingSettings).
  if (!secret) return { user: DEMO_USER, requestId: randomUUID() };

  try {
    const { payload } = await jwtVerify(request.headers.get(IDENTITY_HEADER) ?? "", new TextEncoder().encode(secret), {
      algorithms: ["HS256"],
      issuer: ["gate", "web"],
      audience: "api",
      maxTokenAge: "60s",
      clockTolerance: 5,
      requiredClaims: ["exp"],
    });
    const requestId = typeof payload.rid === "string" ? payload.rid : randomUUID();
    if (!payload.sub) return { user: null, requestId };
    const { sub, name, email, role } = payload;
    if (typeof name !== "string" || typeof email !== "string") return null;
    return { user: { id: sub, name, email, role: role === "admin" ? "admin" : "user" }, requestId };
  } catch {
    return null;
  }
}
