import type { NextConfig } from "next";
// The shared packages are TypeScript source (the phone helper in @amira/validation).
const config: NextConfig = { transpilePackages: ["@amira/validation"] };
export default config;
