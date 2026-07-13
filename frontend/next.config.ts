import type { NextConfig } from "next";

// Production builds are exported statically (served by the FastAPI backend).
// In dev mode, /api requests are proxied to the backend on :8000 instead.
const isExport = process.env.NEXT_OUTPUT === "export";

const nextConfig: NextConfig = isExport
  ? { output: "export" }
  : {
      async rewrites() {
        return [
          {
            source: "/api/:path*",
            destination: "http://127.0.0.1:8000/api/:path*",
          },
        ];
      },
    };

export default nextConfig;
