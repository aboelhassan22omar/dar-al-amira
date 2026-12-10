import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: [
    "@amira/types",
    "@amira/content",
    "@amira/analytics",
    "@amira/commerce",
    "@amira/validation",
  ],
  experimental: { optimizePackageImports: ["lucide-react"] },
  images: {
    remotePatterns: [
      { protocol: "http", hostname: "localhost" },
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
};
export default config;
