import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.STANDALONE_BUILD === "1" ? { output: "standalone" as const } : {}),
  outputFileTracingRoot: path.join(__dirname),
  serverExternalPackages: ["node:sqlite", "pg"],
};

export default nextConfig;
