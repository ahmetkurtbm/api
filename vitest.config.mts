import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // DATABASE_URL boş: testler geçici PGlite veritabanında çalışır, gerçek veriye dokunmaz.
    env: { DATABASE_URL: "", SIGNING_SECRET: "test-only-signing-secret-not-used-anywhere" },
  },
});
