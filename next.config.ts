import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Demo modu migration dosyalarını ve PGlite'ı çalışırken okur.
  outputFileTracingIncludes: {
    "/**/*": ["./db/migrations/*.sql", "./node_modules/@electric-sql/pglite/dist/{pglite.wasm,pglite.data,initdb.wasm}"],
  },
};

export default nextConfig;
