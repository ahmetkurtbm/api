import { deleteAnnouncement } from "@/lib/announcements";
import { idParam, notFound } from "@/lib/input";
import { route } from "@/lib/route";

export const DELETE = route("admin", async ({ params }) => {
  if (!(await deleteAnnouncement(idParam(params)))) throw notFound();
  return new Response(null, { status: 204 });
});
