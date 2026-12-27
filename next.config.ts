import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // three ships untranspiled ESM examples; Next handles it, but this keeps
  // the r3f/drei chunk out of the initial server bundle graph.
  transpilePackages: ["three"],
  // /policebodycam and /policebodycam/cases are self-contained static pages kept in public/policebodycam.
  async rewrites() {
    return [
      { source: "/policebodycam", destination: "/policebodycam/index.html" },
      { source: "/policebodycam/cases", destination: "/policebodycam/cases/index.html" },
    ];
  },
};

export default nextConfig;
