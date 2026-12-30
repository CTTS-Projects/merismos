import { websiteAvatarHost } from "@/lib/website-avatar";
import { readWebsiteAvatar } from "@/lib/website-avatar-image";

const NOT_FOUND = { "Cache-Control": "public, max-age=600" };

export async function GET(request: Request) {
  const host = new URL(request.url).searchParams.get("host");
  if (!host || websiteAvatarHost(host) !== host) return new Response(null, { status: 404 });

  try {
    const query = new URLSearchParams({ domain: host, sz: "64" });
    const signal = AbortSignal.timeout(5000);
    let response = await fetch(`https://www.google.com/s2/favicons?${query}`, { redirect: "manual", signal });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || !/^https:\/\/t\d+\.gstatic\.com\/faviconV2\?/.test(location)) {
        return new Response(null, { status: 404, headers: NOT_FOUND });
      }
      response = await fetch(location, { redirect: "error", signal });
    }
    const image = await readWebsiteAvatar(response);
    if (image) {
      return new Response(image, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        },
      });
    }
  } catch {
    // Missing, slow or unrecognized images all leave the initials visible.
  }
  return new Response(null, { status: 404, headers: NOT_FOUND });
}
