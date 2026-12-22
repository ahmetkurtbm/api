import { route } from "@/lib/route";

export const GET = route("user", async ({ user }) => Response.json(user));
