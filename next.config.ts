import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // three ships untranspiled ESM examples; Next handles it, but this keeps
  // the r3f/drei chunk out of the initial server bundle graph.
  transpilePackages: ["three"],
  // /policebodycam and /policebodycam/cases are self-contained static pages kept
  // in public/policebodycam. public/bc is the same pair without any contact
  // details, for Upwork bids. It is served on its own vercel.app address, where
  // every other path also gives the portfolio, so the main site and its email
  // cannot be reached from there.
  async rewrites() {
    const has = [
      { type: "host" as const, value: "caparison-bodycam[a-z0-9-]*\\.vercel\\.app" },
    ];
    return {
      beforeFiles: [
        { source: "/cases", has, destination: "/bc/cases/index.html" },
        { source: "/", has, destination: "/bc/index.html" },
        {
          source: "/:path((?!bc/|policebodycam/media/).+)",
          has,
          destination: "/bc/index.html",
        },
      ],
      afterFiles: [
        { source: "/policebodycam", destination: "/policebodycam/index.html" },
        { source: "/policebodycam/cases", destination: "/policebodycam/cases/index.html" },
      ],
      fallback: [],
    };
  },
};

export default nextConfig;
