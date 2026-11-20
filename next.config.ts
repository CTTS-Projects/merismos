import { hostname, networkInterfaces } from "node:os";
import type { NextConfig } from "next";

/**
 * This computer's addresses on the local network (e.g. 10.53.251.251) and its
 * name (e.g. mac.local), so the app also works when opened from another
 * computer or phone on the same network. Looked up each time the server
 * starts, so a new Wi-Fi address is picked up by restarting `npm run dev`.
 */
function localNetworkHosts(): string[] {
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((entry) => entry !== undefined && entry.family === "IPv4" && !entry.internal)
    .map((entry) => entry!.address);
  const name = hostname().toLowerCase();
  return [...addresses, name, name.endsWith(".local") ? name : `${name}.local`];
}

const nextConfig: NextConfig = {
  // Next.js blocks its own dev scripts for any address it doesn't know, and
  // pages then render without working buttons. Allow 127.0.0.1 and this
  // computer's network addresses.
  allowedDevOrigins: [...new Set(["127.0.0.1", "localhost", ...localNetworkHosts()])],
  devIndicators: false,
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
};

export default nextConfig;
