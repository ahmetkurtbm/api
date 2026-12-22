import { listAnnouncements } from "@/lib/announcements";
import { readPage } from "@/lib/input";
import { route } from "@/lib/route";

export const GET = route("public", async ({ request }) => Response.json(await listAnnouncements(readPage(request))));
