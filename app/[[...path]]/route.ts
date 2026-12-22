import { ApiError } from "@/lib/errors";
import { route } from "@/lib/route";

/** Karşılığı olmayan her adres buraya düşer. */
const unknown = route("public", async () => {
  throw new ApiError(404, "Böyle bir adres yok.");
});

export { unknown as GET, unknown as POST, unknown as PUT, unknown as PATCH, unknown as DELETE };
