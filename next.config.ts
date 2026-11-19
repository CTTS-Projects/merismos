import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The app is often opened at 127.0.0.1; without this, Next.js blocks its own
  // dev scripts for that host and pages render without hydrating.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  devIndicators: false,
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
};

export default nextConfig;
