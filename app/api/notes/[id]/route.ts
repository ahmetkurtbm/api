import { idParam, notFound, readBody } from "@/lib/input";
import { deleteNote, getNote, noteChanges, updateNote } from "@/lib/notes";
import { route } from "@/lib/route";

export const GET = route("user", async ({ params, user }) => {
  const note = await getNote(user.id, idParam(params));
  if (!note) throw notFound();
  return Response.json(note);
});

export const PATCH = route("user", async ({ request, params, user }) => {
  const note = await updateNote(user.id, idParam(params), await readBody(request, noteChanges));
  if (!note) throw notFound();
  return Response.json(note);
});

export const DELETE = route("user", async ({ params, user }) => {
  if (!(await deleteNote(user.id, idParam(params)))) throw notFound();
  return new Response(null, { status: 204 });
});
