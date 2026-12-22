import { createAnnouncement, newAnnouncement } from "@/lib/announcements";
import { readBody } from "@/lib/input";
import { route } from "@/lib/route";

export const POST = route("admin", async ({ request, user }) => {
  const announcement = await createAnnouncement(user.id, await readBody(request, newAnnouncement));
  return Response.json(announcement, { status: 201 });
});
