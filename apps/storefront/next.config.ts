import type { NextConfig } from "next";

// Photos uploaded from the admin are served by the API at <store>/media/... (no S3 in production).
// The pages use plain <img>, which takes any address; this keeps next/image working with them too.
const storeUrl = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_STOREFRONT_URL ?? process.env.STOREFRONT_URL ?? "");
  } catch {
    return null;
  }
})();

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
      ...(storeUrl
        ? [
            {
              protocol: storeUrl.protocol.replace(":", "") as "http" | "https",
              hostname: storeUrl.hostname,
              ...(storeUrl.port ? { port: storeUrl.port } : {}),
              pathname: "/media/**",
            },
          ]
        : []),
    ],
  },
};
export default config;
