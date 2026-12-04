import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.STANDALONE_BUILD === "1" ? { output: "standalone" as const } : {}),
  outputFileTracingRoot: path.join(__dirname),
  serverExternalPackages: ["node:sqlite", "pg"],
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,PUT,PATCH,DELETE,OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization, X-AutoApply-Client, X-AutoApply-Workspace" },
        ],
      },
    ];
  },
};

export default nextConfig;
