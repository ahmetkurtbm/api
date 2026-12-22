import { readBody, readPage } from "@/lib/input";
import { createNote, listNotes, newNote } from "@/lib/notes";
import { route } from "@/lib/route";

export const GET = route("user", async ({ request, user }) => Response.json(await listNotes(user.id, readPage(request))));

export const POST = route("user", async ({ request, user }) => {
  const note = await createNote(user.id, await readBody(request, newNote));
  return Response.json(note, { status: 201 });
});
